// Which addresses the dashboard answers to. Nothing here logs in, so what
// keeps other websites out is the browser's own rule that a page may only read
// from, and freely write to, the site it came from. DNS rebinding walks round
// that rule: a page on evil.example has its name repointed at 127.0.0.1, and
// from then on the browser takes the daemon for evil.example itself. To
// sameOriginWrites such a request is the dashboard's own, and to identify it
// is a loopback peer free to name anybody it likes in the identity header.
//
// The one thing it cannot change is the name the browser asked for.

package dashboard

import (
	"fmt"
	"net"
	"net/http"
	"net/netip"
	"slices"
	"strings"
)

// ownHostsOnly refuses a request for a name that is not this dashboard's.
// Reads as well as writes: a rebound page could otherwise read the queue, the
// logs and the prompt.
func ownHostsOnly(names []string, h http.Handler) http.Handler {
	own := make([]string, 0, len(names))
	for _, n := range names {
		if n = hostName(n); n != "" {
			own = append(own, n)
		}
	}
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if host := hostName(r.Host); rebindable(host) && !slices.Contains(own, host) {
			httpError(w, http.StatusForbidden, fmt.Sprintf(
				"refused: %q is not a name this dashboard knows itself by; if it is, set dashboard.public_url (or serve --public-url) to it", host))
			return
		}
		h.ServeHTTP(w, r)
	})
}

// rebindable reports whether a stranger could own this name and point it here.
// Only a name in public DNS can be, which leaves out an IP address, a name of
// one label, localhost, and a tailnet's names: Tailscale answers for those,
// and only ever with the address of the machine or of its own relays.
func rebindable(host string) bool {
	if _, err := netip.ParseAddr(host); err == nil {
		return false
	}
	if !strings.Contains(host, ".") {
		return false
	}
	return !strings.HasSuffix(host, ".localhost") && !strings.HasSuffix(host, ".ts.net")
}

// hostName is the bare name in a Host header or a listen address: no port, no
// brackets round an IPv6 address, no root dot, in lower case.
func hostName(hostport string) string {
	host, _, err := net.SplitHostPort(hostport)
	if err != nil {
		host = hostport
	}
	return strings.ToLower(strings.TrimSuffix(strings.Trim(host, "[]"), "."))
}
