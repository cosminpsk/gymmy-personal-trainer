// Package push sends Web Push notifications: the message is encrypted for the
// browser (RFC 8291, aes128gcm) and the request is signed with the server's
// own key (VAPID, RFC 8292), so the push service can't read it.
package push

import (
	"bytes"
	"context"
	"crypto/aes"
	"crypto/cipher"
	"crypto/ecdh"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/hkdf"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"time"
)

var b64 = base64.RawURLEncoding

// ErrGone means the browser has dropped the subscription: forget it.
var ErrGone = errors.New("push subscription is gone")

// contact is the VAPID "sub" claim, a way to reach whoever runs the server.
// It goes to the push service, so it's generic on purpose.
const contact = "mailto:admin@example.com"

const recordSize = 4096

// Key is the server's VAPID key pair.
type Key struct{ priv *ecdsa.PrivateKey }

func NewKey() (Key, error) {
	k, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	return Key{k}, err
}

// ParseKey reads a key written by String.
func ParseKey(s string) (Key, error) {
	raw, err := b64.DecodeString(s)
	if err != nil {
		return Key{}, err
	}
	k, err := ecdsa.ParseRawPrivateKey(elliptic.P256(), raw)
	return Key{k}, err
}

// String is the private key, for storage.
func (k Key) String() string {
	raw, err := k.priv.Bytes()
	if err != nil {
		return ""
	}
	return b64.EncodeToString(raw)
}

// Public is the applicationServerKey the browser subscribes with.
func (k Key) Public() string {
	raw, err := k.priv.PublicKey.Bytes()
	if err != nil {
		return ""
	}
	return b64.EncodeToString(raw)
}

// authorization builds the VAPID header for an endpoint's origin.
func (k Key) authorization(endpoint string, now time.Time) (string, error) {
	u, err := url.Parse(endpoint)
	if err != nil {
		return "", err
	}
	claims, _ := json.Marshal(map[string]any{"aud": u.Scheme + "://" + u.Host, "exp": now.Add(12 * time.Hour).Unix(), "sub": contact})
	unsigned := b64.EncodeToString([]byte(`{"typ":"JWT","alg":"ES256"}`)) + "." + b64.EncodeToString(claims)
	sum := sha256.Sum256([]byte(unsigned))
	r, s, err := ecdsa.Sign(rand.Reader, k.priv, sum[:])
	if err != nil {
		return "", err
	}
	sig := make([]byte, 64)
	r.FillBytes(sig[:32])
	s.FillBytes(sig[32:])
	return "vapid t=" + unsigned + "." + b64.EncodeToString(sig) + ", k=" + k.Public(), nil
}

// Subscription is where a browser receives messages. P256dh and Auth are base64url.
type Subscription struct{ Endpoint, P256dh, Auth string }

// Valid checks the subscription is usable.
func (s Subscription) Valid() error {
	if u, err := url.Parse(s.Endpoint); err != nil || u.Scheme != "https" || u.Host == "" {
		return errors.New("endpoint must be an https URL")
	}
	_, _, err := s.keys()
	return err
}

func (s Subscription) keys() (*ecdh.PublicKey, []byte, error) {
	raw, err := b64.DecodeString(s.P256dh)
	if err != nil {
		return nil, nil, fmt.Errorf("p256dh: %w", err)
	}
	pub, err := ecdh.P256().NewPublicKey(raw)
	if err != nil {
		return nil, nil, fmt.Errorf("p256dh: %w", err)
	}
	auth, err := b64.DecodeString(s.Auth)
	if err != nil || len(auth) != 16 {
		return nil, nil, errors.New("auth must be 16 bytes, base64url")
	}
	return pub, auth, nil
}

// Send delivers msg. The push service drops it if it can't within ttl.
func Send(ctx context.Context, client *http.Client, k Key, sub Subscription, msg []byte, ttl time.Duration) error {
	eph, err := ecdh.P256().GenerateKey(rand.Reader)
	if err != nil {
		return err
	}
	salt := make([]byte, 16)
	rand.Read(salt)
	body, err := encrypt(sub, msg, eph, salt)
	if err != nil {
		return err
	}
	auth, err := k.authorization(sub.Endpoint, time.Now())
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, sub.Endpoint, bytes.NewReader(body))
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", auth)
	req.Header.Set("Content-Encoding", "aes128gcm")
	req.Header.Set("Content-Type", "application/octet-stream")
	req.Header.Set("TTL", fmt.Sprint(int(ttl.Seconds())))
	req.Header.Set("Urgency", "high")
	res, err := client.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	detail, _ := io.ReadAll(io.LimitReader(res.Body, 300))
	switch {
	case res.StatusCode == http.StatusNotFound || res.StatusCode == http.StatusGone:
		return ErrGone
	case res.StatusCode >= 300:
		return fmt.Errorf("push service: %s %s", res.Status, detail)
	}
	return nil
}

func encrypt(sub Subscription, msg []byte, eph *ecdh.PrivateKey, salt []byte) ([]byte, error) {
	if len(msg) > recordSize-200 {
		return nil, errors.New("message too long")
	}
	ua, auth, err := sub.keys()
	if err != nil {
		return nil, err
	}
	shared, err := eph.ECDH(ua)
	if err != nil {
		return nil, err
	}
	as := eph.PublicKey().Bytes()
	ikm, err := hkdf.Key(sha256.New, shared, auth, "WebPush: info\x00"+string(ua.Bytes())+string(as), 32)
	if err != nil {
		return nil, err
	}
	cek, err := hkdf.Key(sha256.New, ikm, salt, "Content-Encoding: aes128gcm\x00", 16)
	if err != nil {
		return nil, err
	}
	nonce, err := hkdf.Key(sha256.New, ikm, salt, "Content-Encoding: nonce\x00", 12)
	if err != nil {
		return nil, err
	}
	block, err := aes.NewCipher(cek)
	if err != nil {
		return nil, err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return nil, err
	}
	out := append([]byte{}, salt...)
	out = binary.BigEndian.AppendUint32(out, recordSize)
	out = append(out, byte(len(as)))
	out = append(out, as...)
	return gcm.Seal(out, nonce, append(bytes.Clone(msg), 2), nil), nil // 2: the last record
}
