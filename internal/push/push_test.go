package push

import (
	"context"
	"crypto/ecdh"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

var sub = Subscription{
	Endpoint: "https://push.example.net/push/JzLQ3raZJfFBR0aqvOMsLrt54w4rJUsV",
	P256dh:   "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
	Auth:     "BTBZMqHH6r4Tts7J_aSIgg",
}

// The worked example in RFC 8291, appendix A.
func TestEncryptMatchesRFC8291(t *testing.T) {
	raw, _ := b64.DecodeString("yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw")
	eph, err := ecdh.P256().NewPrivateKey(raw)
	if err != nil {
		t.Fatal(err)
	}
	salt, _ := b64.DecodeString("DGv6ra1nlYgDCS1FRnbzlw")
	got, err := encrypt(sub, []byte("When I grow up, I want to be a watermelon"), eph, salt)
	if err != nil {
		t.Fatal(err)
	}
	want := "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN"
	if b64.EncodeToString(got) != want {
		t.Errorf("encrypt =\n%s\nwant\n%s", b64.EncodeToString(got), want)
	}
}

func TestKeyRoundTrip(t *testing.T) {
	k, err := NewKey()
	if err != nil {
		t.Fatal(err)
	}
	k2, err := ParseKey(k.String())
	if err != nil || k2.Public() != k.Public() || len(k.Public()) != 87 {
		t.Errorf("round trip: %v, public %q", err, k.Public())
	}
}

func TestSend(t *testing.T) {
	status := 201
	var got *http.Request
	srv := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		got = r
		io.Copy(io.Discard, r.Body)
		w.WriteHeader(status)
	}))
	defer srv.Close()
	k, _ := NewKey()
	s := sub
	s.Endpoint = srv.URL + "/abc"
	if err := Send(context.Background(), srv.Client(), k, s, []byte("hi"), time.Hour); err != nil {
		t.Fatal(err)
	}
	if a := got.Header.Get("Authorization"); !strings.HasPrefix(a, "vapid t=") || !strings.HasSuffix(a, "k="+k.Public()) || got.Header.Get("TTL") != "3600" {
		t.Errorf("headers = %v", got.Header)
	}
	status = 410
	if err := Send(context.Background(), srv.Client(), k, s, []byte("hi"), time.Hour); !errors.Is(err, ErrGone) {
		t.Errorf("410 = %v, want ErrGone", err)
	}
	status = 403
	if err := Send(context.Background(), srv.Client(), k, s, []byte("hi"), time.Hour); err == nil || errors.Is(err, ErrGone) {
		t.Errorf("403 = %v", err)
	}
}

func TestValid(t *testing.T) {
	if err := sub.Valid(); err != nil {
		t.Error(err)
	}
	for _, bad := range []Subscription{
		{Endpoint: "http://x.test/a", P256dh: sub.P256dh, Auth: sub.Auth},
		{Endpoint: sub.Endpoint, P256dh: "AAAA", Auth: sub.Auth},
		{Endpoint: sub.Endpoint, P256dh: sub.P256dh, Auth: "AAAA"},
	} {
		if bad.Valid() == nil {
			t.Errorf("accepted %+v", bad)
		}
	}
}
