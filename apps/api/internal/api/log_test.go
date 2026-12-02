package api

import (
	"net/http/httptest"
	"testing"
)

func TestClientIP(t *testing.T) {
	for _, tc := range []struct {
		name    string
		headers map[string]string
		want    string
	}{
		{
			name: "trusted ingress wins",
			headers: map[string]string{
				"X-Real-IP":        "203.0.113.10",
				"CF-Connecting-IP": "192.0.2.1",
				"X-Forwarded-For":  "192.0.2.2, 192.0.2.3",
			},
			want: "203.0.113.10",
		},
		{
			name:    "cloudflare fallback",
			headers: map[string]string{"CF-Connecting-IP": "203.0.113.11"},
			want:    "203.0.113.11",
		},
		{
			name:    "forwarded fallback",
			headers: map[string]string{"X-Forwarded-For": "2001:db8::1, 192.0.2.3"},
			want:    "2001:db8::1",
		},
		{name: "direct connection", want: "192.0.2.20"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			r := httptest.NewRequest("GET", "/log", nil)
			r.RemoteAddr = "192.0.2.20:1234"
			for key, value := range tc.headers {
				r.Header.Set(key, value)
			}
			if got := clientIP(r); got != tc.want {
				t.Fatalf("clientIP = %q, want %q", got, tc.want)
			}
		})
	}
}
