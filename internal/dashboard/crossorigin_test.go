package dashboard

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/shhac/crew-code-review/internal/config"
	"github.com/shhac/crew-code-review/internal/store"
)

// writeRoutes is every route that answers POST or DELETE, with a body each
// accepts from the queued PR's author.
var writeRoutes = []struct{ method, path, body string }{
	{http.MethodPost, "/api/queue", `{"url":"o/r/pull/1","steering":"focus on the rollback path"}`},
	{http.MethodDelete, "/api/queue", `{"repo":"o/r","number":1}`},
	{http.MethodPost, "/api/queue/reorder", `{"order":[{"repo":"o/r","number":1}]}`},
	{http.MethodPost, "/api/queue/promote", `{"repo":"o/r","number":1}`},
	{http.MethodPost, "/api/queue/preflight", `{"url":"o/r/pull/1"}`},
	{http.MethodPost, "/api/steering", octoPR},
	{http.MethodPost, "/api/steering/hold", `{"repo":"o/r","number":1}`},
	{http.MethodDelete, "/api/steering/hold", `{"repo":"o/r","number":1}`},
	{http.MethodPost, "/api/score/simulate", `{}`},
}

// browserRequest is a write as it reaches the daemon through `tailscale
// serve`: a loopback peer, the tailnet name as Host, and the identity of
// whoever's browser sent it, which is attached whichever page that was.
func browserRequest(method, path, body string, headers map[string]string) *http.Request {
	r := httptest.NewRequest(method, "http://reviews.example.com"+path, strings.NewReader(body))
	r.RemoteAddr = "127.0.0.1:5555"
	r.Header.Set(tailscaleLoginHeader, "octo@example.com")
	// What a page on another site can send without asking first.
	r.Header.Set("Content-Type", "text/plain")
	for k, v := range headers {
		r.Header.Set(k, v)
	}
	return r
}

func TestCrossSiteWritesAreRefused(t *testing.T) {
	for name, headers := range map[string]map[string]string{
		"cross-site":                     {"Sec-Fetch-Site": "cross-site", "Origin": "https://elsewhere.example.org"},
		"same-site, another host":        {"Sec-Fetch-Site": "same-site", "Origin": "https://other.example.com"},
		"foreign origin, older browser":  {"Origin": "https://elsewhere.example.org"},
		"opaque origin (sandboxed page)": {"Origin": "null"},
	} {
		for _, rt := range writeRoutes {
			t.Run(name+" "+rt.method+" "+rt.path, func(t *testing.T) {
				// Every method on this store panics, so reaching it fails.
				s := testServer(withTrustedProxy(), withManualCandidate(
					func(context.Context, string, int) (store.Candidate, error) {
						t.Error("a refused request must not reach GitHub")
						return store.Candidate{}, nil
					}))
				s.store = struct{ dashboardStore }{}

				w := httptest.NewRecorder()
				s.Handler().ServeHTTP(w, browserRequest(rt.method, rt.path, rt.body, headers))
				if w.Code != http.StatusForbidden || !strings.Contains(w.Body.String(), `"error"`) {
					t.Errorf("= %d %s, want a JSON 403", w.Code, w.Body.String())
				}
			})
		}
	}
}

func TestOwnWritesAreAllowed(t *testing.T) {
	for name, headers := range map[string]map[string]string{
		"the dashboard's own page": {"Sec-Fetch-Site": "same-origin", "Origin": "https://reviews.example.com"},
		// The proxy ends TLS, so the daemon sees an https Origin on a plain
		// http request. Only the names have to agree.
		"the same, from an older browser": {"Origin": "https://reviews.example.com"},
		"curl":                            nil,
	} {
		for _, rt := range writeRoutes {
			t.Run(name+" "+rt.method+" "+rt.path, func(t *testing.T) {
				fs := queuedPR()
				s := testServer(withStore(fs), withTrustedProxy(),
					withConfig(config.Config{Repos: []string{"o/r"}}))
				w := httptest.NewRecorder()
				s.Handler().ServeHTTP(w, browserRequest(rt.method, rt.path, rt.body, headers))
				if w.Code != http.StatusOK {
					t.Errorf("= %d %s, want 200", w.Code, w.Body.String())
				}
			})
		}
	}
}

// A link to the dashboard from somewhere else is an ordinary way in.
func TestCrossSiteReadsAreAllowed(t *testing.T) {
	r := browserRequest(http.MethodGet, "/api/healthz", "", map[string]string{"Sec-Fetch-Site": "cross-site"})
	w := httptest.NewRecorder()
	testServer().Handler().ServeHTTP(w, r)
	if w.Code != http.StatusOK {
		t.Errorf("GET from another site = %d, want 200", w.Code)
	}
}
