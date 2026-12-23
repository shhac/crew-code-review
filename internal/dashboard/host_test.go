package dashboard

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestOwnHostsOnly(t *testing.T) {
	names := []string{"reviews.example.com", "Listen.Example.com:8330", ""}
	for host, want := range map[string]int{
		// Nobody can point these at somebody else's machine.
		"127.0.0.1:8330":              http.StatusOK,
		"[::1]:8330":                  http.StatusOK,
		"192.168.1.20:8330":           http.StatusOK,
		"localhost:8330":              http.StatusOK,
		"ccr.localhost:8330":          http.StatusOK,
		"workstation:8330":            http.StatusOK,
		"workstation.tail1234.ts.net": http.StatusOK,
		"":                            http.StatusOK, // not a browser: they always send one

		// Names it was told are its own, however they are written.
		"reviews.example.com":      http.StatusOK,
		"reviews.example.com:8443": http.StatusOK,
		"Reviews.Example.com.":     http.StatusOK,
		"listen.example.com":       http.StatusOK,

		"evil.example":                     http.StatusForbidden,
		"evil.example:8330":                http.StatusForbidden,
		"evil.example.":                    http.StatusForbidden,
		"sub.reviews.example.com":          http.StatusForbidden,
		"reviews.example.com.evil.example": http.StatusForbidden,
		"127.0.0.1.evil.example":           http.StatusForbidden,
		"localhost.evil.example":           http.StatusForbidden,
		"workstation.ts.net.evil.example":  http.StatusForbidden,
		"notts.net":                        http.StatusForbidden,
	} {
		t.Run(host, func(t *testing.T) {
			ok := http.HandlerFunc(func(http.ResponseWriter, *http.Request) {})
			r := httptest.NewRequest(http.MethodGet, "/", nil)
			r.Host = host
			w := httptest.NewRecorder()
			ownHostsOnly(names, ok).ServeHTTP(w, r)
			if w.Code != want {
				t.Errorf("Host %q = %d, want %d", host, w.Code, want)
			}
		})
	}
}

// A rebound page is same-origin as far as the browser is concerned, connects
// from this machine, and may set any header it likes: everything else that
// guards the dashboard takes it for the operator at their own desk.
func TestReboundPageReachesNothing(t *testing.T) {
	s := testServer(withTrustedProxy())
	// Every method on this store panics, so reaching it fails.
	s.store = struct{ dashboardStore }{}
	routes := append([]struct{ method, path, body string }{
		{http.MethodGet, "/", ""},
		{http.MethodGet, "/api/queue", ""},
		{http.MethodGet, "/api/logs", ""},
		{http.MethodGet, "/api/healthz", ""},
	}, writeRoutes...)
	for _, rt := range routes {
		t.Run(rt.method+" "+rt.path, func(t *testing.T) {
			r := browserRequest(rt.method, rt.path, rt.body, map[string]string{
				"Sec-Fetch-Site": "same-origin", "Origin": "http://evil.example:8330",
			})
			r.Host = "evil.example:8330"
			w := httptest.NewRecorder()
			s.Handler().ServeHTTP(w, r)
			if w.Code != http.StatusForbidden || !strings.Contains(w.Body.String(), "public_url") {
				t.Errorf("= %d %s, want a 403 that says what to set", w.Code, w.Body.String())
			}
		})
	}
}
