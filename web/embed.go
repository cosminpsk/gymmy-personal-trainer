// Package web embeds the built frontend (web/dist) and serves it with
// pre-computed gzip, ETags, immutable caching for hashed assets and an SPA
// fallback to index.html.
package web

import (
	"bytes"
	"compress/gzip"
	"crypto/sha256"
	"embed"
	"encoding/hex"
	"io/fs"
	"mime"
	"net/http"
	"path"
	"strings"
)

//go:embed all:dist
var dist embed.FS

type asset struct {
	raw, gz []byte
	ctype   string
	etag    string
}

type handler struct {
	files map[string]*asset
}

var compressible = map[string]bool{
	".html": true, ".js": true, ".css": true, ".svg": true, ".json": true,
	".webmanifest": true, ".txt": true, ".ico": true, ".map": true,
	".glb": true, // the 3D mannequin shrinks to about a quarter
}

// Handler serves the embedded web/dist build.
func Handler() (http.Handler, error) {
	sub, err := fs.Sub(dist, "dist")
	if err != nil {
		return nil, err
	}
	return NewHandler(sub)
}

// NewHandler loads every file in sub into memory (the bundle is tiny) and
// gzips compressible ones once at startup.
func NewHandler(sub fs.FS) (http.Handler, error) {
	h := &handler{files: map[string]*asset{}}
	err := fs.WalkDir(sub, ".", func(p string, d fs.DirEntry, err error) error {
		if err != nil || d.IsDir() || strings.HasPrefix(d.Name(), ".") {
			return err
		}
		raw, err := fs.ReadFile(sub, p)
		if err != nil {
			return err
		}
		ext := path.Ext(p)
		a := &asset{raw: raw, ctype: contentType(ext)}
		sum := sha256.Sum256(raw)
		a.etag = `"` + hex.EncodeToString(sum[:8]) + `"`
		if compressible[ext] && len(raw) > 512 {
			var buf bytes.Buffer
			zw, _ := gzip.NewWriterLevel(&buf, gzip.BestCompression)
			zw.Write(raw)
			zw.Close()
			if buf.Len() < len(raw) {
				a.gz = buf.Bytes()
			}
		}
		h.files["/"+p] = a
		return nil
	})
	if err != nil {
		return nil, err
	}
	return h, nil
}

func contentType(ext string) string {
	switch ext {
	case ".webmanifest":
		return "application/manifest+json"
	case ".js":
		return "text/javascript; charset=utf-8"
	case ".glb":
		return "model/gltf-binary"
	case ".webp":
		return "image/webp"
	}
	if t := mime.TypeByExtension(ext); t != "" {
		return t
	}
	return "application/octet-stream"
}

func (h *handler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		w.Header().Set("Allow", "GET, HEAD")
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	p := path.Clean(r.URL.Path)
	if p == "/" {
		p = "/index.html"
	}
	a, ok := h.files[p]
	if !ok {
		if path.Ext(p) != "" && p != "/index.html" { // a missing file, not an SPA route
			http.NotFound(w, r)
			return
		}
		p, a = "/index.html", h.files["/index.html"]
		if a == nil {
			http.Error(w, "frontend not built: run `make web`", http.StatusNotFound)
			return
		}
	}

	hdr := w.Header()
	hdr.Set("Content-Type", a.ctype)
	hdr.Set("ETag", a.etag)
	hdr.Set("X-Content-Type-Options", "nosniff")
	if strings.HasPrefix(p, "/assets/") {
		hdr.Set("Cache-Control", "public, max-age=31536000, immutable")
	} else {
		hdr.Set("Cache-Control", "no-cache") // index.html, sw.js, manifest
	}
	if r.Header.Get("If-None-Match") == a.etag {
		w.WriteHeader(http.StatusNotModified)
		return
	}

	body := a.raw
	if a.gz != nil {
		hdr.Add("Vary", "Accept-Encoding")
		if strings.Contains(r.Header.Get("Accept-Encoding"), "gzip") {
			hdr.Set("Content-Encoding", "gzip")
			body = a.gz
		}
	}
	if r.Method == http.MethodHead {
		return
	}
	w.Write(body)
}
