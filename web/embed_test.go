package web

import (
	"bytes"
	"compress/gzip"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"testing/fstest"
)

var (
	indexHTML = "<!doctype html><title>app</title>" + strings.Repeat("<!-- padding -->", 100)
	appJS     = strings.Repeat("console.log('hello world');\n", 100)
)

func testHandler(t *testing.T) http.Handler {
	t.Helper()
	h, err := NewHandler(fstest.MapFS{
		"index.html":             {Data: []byte(indexHTML)},
		"assets/app-abc123.js":   {Data: []byte(appJS)},
		"sw.js":                  {Data: []byte("self.addEventListener('fetch', () => {})")},
		"manifest.webmanifest":   {Data: []byte(`{"name":"x"}`)},
		"pwa-192x192.png":        {Data: []byte("\x89PNG fake")},
		".gitkeep":               {Data: nil},
		"assets/.hidden-file.js": {Data: []byte("secret")},
	})
	if err != nil {
		t.Fatal(err)
	}
	return h
}

func get(h http.Handler, method, path string, hdr map[string]string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, path, nil)
	for k, v := range hdr {
		req.Header.Set(k, v)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func TestServesFilesWithHeaders(t *testing.T) {
	h := testHandler(t)
	tests := []struct {
		path, ctype, cache string
	}{
		{"/", "text/html; charset=utf-8", "no-cache"},
		{"/index.html", "text/html; charset=utf-8", "no-cache"},
		{"/assets/app-abc123.js", "text/javascript; charset=utf-8", "public, max-age=31536000, immutable"},
		{"/sw.js", "text/javascript; charset=utf-8", "no-cache"},
		{"/manifest.webmanifest", "application/manifest+json", "no-cache"},
		{"/pwa-192x192.png", "image/png", "no-cache"},
	}
	for _, tt := range tests {
		t.Run(tt.path, func(t *testing.T) {
			rec := get(h, "GET", tt.path, nil)
			if rec.Code != 200 {
				t.Fatalf("status = %d", rec.Code)
			}
			if got := rec.Header().Get("Content-Type"); got != tt.ctype {
				t.Errorf("Content-Type = %q, want %q", got, tt.ctype)
			}
			if got := rec.Header().Get("Cache-Control"); got != tt.cache {
				t.Errorf("Cache-Control = %q, want %q", got, tt.cache)
			}
			if rec.Header().Get("ETag") == "" {
				t.Error("missing ETag")
			}
			if rec.Header().Get("X-Content-Type-Options") != "nosniff" {
				t.Error("missing nosniff")
			}
		})
	}
}

func TestSPAFallbackAndNotFound(t *testing.T) {
	h := testHandler(t)

	for _, p := range []string{"/summary", "/edit/12", "/deep/link/route"} {
		rec := get(h, "GET", p, nil)
		if rec.Code != 200 || rec.Body.String() != indexHTML {
			t.Errorf("%s: status %d, want index.html fallback", p, rec.Code)
		}
	}

	// Paths with an extension are real files: missing ones must 404 rather
	// than return HTML (which would confuse the browser and the SW).
	for _, p := range []string{"/assets/missing.js", "/favicon.ico", "/.gitkeep", "/assets/.hidden-file.js"} {
		if rec := get(h, "GET", p, nil); rec.Code != 404 {
			t.Errorf("%s: status %d, want 404", p, rec.Code)
		}
	}
}

func TestGzip(t *testing.T) {
	h := testHandler(t)

	rec := get(h, "GET", "/assets/app-abc123.js", map[string]string{"Accept-Encoding": "gzip, br"})
	if rec.Header().Get("Content-Encoding") != "gzip" {
		t.Fatalf("Content-Encoding = %q, want gzip", rec.Header().Get("Content-Encoding"))
	}
	if rec.Header().Get("Vary") != "Accept-Encoding" {
		t.Errorf("Vary = %q", rec.Header().Get("Vary"))
	}
	if rec.Body.Len() >= len(appJS) {
		t.Errorf("gzipped body (%d) not smaller than original (%d)", rec.Body.Len(), len(appJS))
	}
	zr, err := gzip.NewReader(rec.Body)
	if err != nil {
		t.Fatal(err)
	}
	plain, _ := io.ReadAll(zr)
	if string(plain) != appJS {
		t.Error("gzipped body does not decompress to the original")
	}

	// No gzip support -> raw bytes.
	rec = get(h, "GET", "/assets/app-abc123.js", nil)
	if rec.Header().Get("Content-Encoding") != "" || rec.Body.String() != appJS {
		t.Error("expected uncompressed body without Accept-Encoding")
	}

	// Tiny and non-compressible files are never gzipped.
	for _, p := range []string{"/manifest.webmanifest", "/pwa-192x192.png"} {
		rec = get(h, "GET", p, map[string]string{"Accept-Encoding": "gzip"})
		if rec.Header().Get("Content-Encoding") != "" {
			t.Errorf("%s should not be gzipped", p)
		}
	}
}

func TestConditionalAndMethods(t *testing.T) {
	h := testHandler(t)

	etag := get(h, "GET", "/", nil).Header().Get("ETag")
	rec := get(h, "GET", "/", map[string]string{"If-None-Match": etag})
	if rec.Code != http.StatusNotModified || rec.Body.Len() != 0 {
		t.Errorf("If-None-Match: status %d body %d bytes, want 304 empty", rec.Code, rec.Body.Len())
	}
	if rec := get(h, "GET", "/", map[string]string{"If-None-Match": `"stale"`}); rec.Code != 200 {
		t.Errorf("stale ETag: status %d, want 200", rec.Code)
	}

	rec = get(h, "HEAD", "/assets/app-abc123.js", nil)
	if rec.Code != 200 || rec.Body.Len() != 0 || rec.Header().Get("Content-Type") == "" {
		t.Errorf("HEAD: status %d, body %d bytes", rec.Code, rec.Body.Len())
	}

	rec = get(h, "POST", "/", nil)
	if rec.Code != http.StatusMethodNotAllowed || rec.Header().Get("Allow") != "GET, HEAD" {
		t.Errorf("POST: status %d Allow %q", rec.Code, rec.Header().Get("Allow"))
	}
}

func TestETagChangesWithContent(t *testing.T) {
	a, _ := NewHandler(fstest.MapFS{"index.html": {Data: []byte("v1")}})
	b, _ := NewHandler(fstest.MapFS{"index.html": {Data: []byte("v2")}})
	ea := get(a, "GET", "/", nil).Header().Get("ETag")
	eb := get(b, "GET", "/", nil).Header().Get("ETag")
	if ea == eb {
		t.Errorf("ETag did not change with content: %s", ea)
	}
}

func TestMissingFrontendBuild(t *testing.T) {
	h, err := NewHandler(fstest.MapFS{".gitkeep": {}})
	if err != nil {
		t.Fatal(err)
	}
	rec := get(h, "GET", "/", nil)
	if rec.Code != 404 || !bytes.Contains(rec.Body.Bytes(), []byte("make web")) {
		t.Errorf("status %d body %q, want a hint to build the frontend", rec.Code, rec.Body.String())
	}
}

func TestEmbeddedHandlerLoads(t *testing.T) {
	if _, err := Handler(); err != nil {
		t.Fatalf("embedded dist failed to load: %v", err)
	}
}

func TestServesGLBModelGzipped(t *testing.T) {
	model := strings.Repeat("glTF\x02\x00\x00\x00", 200)
	h, err := NewHandler(fstest.MapFS{"models/mannequin.glb": {Data: []byte(model)}})
	if err != nil {
		t.Fatal(err)
	}
	rec := get(h, "GET", "/models/mannequin.glb", map[string]string{"Accept-Encoding": "gzip"})
	if ct := rec.Header().Get("Content-Type"); ct != "model/gltf-binary" {
		t.Errorf("Content-Type = %q, want model/gltf-binary", ct)
	}
	if rec.Header().Get("Content-Encoding") != "gzip" {
		t.Errorf("model should be gzipped, got %q", rec.Header().Get("Content-Encoding"))
	}
}
