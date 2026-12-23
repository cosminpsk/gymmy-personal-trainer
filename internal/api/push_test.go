package api_test

import (
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"testing"
)

// pushService stands in for the browser vendor's push service.
func pushService(t *testing.T, hs *harness, status *int) (sent *int, subscription M) {
	t.Helper()
	sent = new(int)
	srv := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		io.Copy(io.Discard, r.Body)
		*sent++
		w.WriteHeader(*status)
	}))
	t.Cleanup(srv.Close)
	hs.srv.SetPushClient(srv.Client())
	return sent, M{"endpoint": srv.URL + "/device", "keys": M{
		"p256dh": "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4", "auth": "BTBZMqHH6r4Tts7J_aSIgg"}}
}

func TestReminder(t *testing.T) {
	hs := newHarness(t, "2026-12-07 07:00") // Monday
	hs.setup()
	status := 201
	sent, device := pushService(t, hs, &status)
	hs.must(204, "POST", "/api/push/subscribe", device)
	hs.must(200, "PUT", "/api/settings", M{"remind_at": "07:30"})
	at := func(now string, want int, why string) {
		t.Helper()
		*sent = 0
		hs.setNow(now)
		if err := hs.srv.Remind(context.Background()); err != nil {
			t.Fatal(err)
		}
		if *sent != want {
			t.Errorf("%s: sent %d, want %d", why, *sent, want)
		}
	}
	at("2026-12-07 07:29", 0, "too early")
	at("2026-12-07 07:30", 1, "due")
	at("2026-12-07 07:31", 0, "only once a day")
	postSimple(hs, "a", "2026-12-07", setOf("goblet-squat", "reps", false, 12, 8))
	at("2026-12-08 07:30", 0, "the day after a workout")
	at("2026-12-09 09:00", 0, "too late to be useful")
	postSimple(hs, "b", "2026-12-11", setOf("goblet-squat", "reps", false, 12, 8))
	at("2026-12-11 07:40", 0, "already trained today")
	hs.must(200, "PUT", "/api/settings", M{"remind_at": ""})
	at("2026-12-14 07:30", 0, "turned off")
}

func TestPushSubscriptions(t *testing.T) {
	hs := newHarness(t, "2026-12-07 07:00")
	hs.setup()
	status := 201
	sent, device := pushService(t, hs, &status)
	key := hs.must(200, "GET", "/api/push/key", nil)["key"]
	if again := hs.must(200, "GET", "/api/push/key", nil)["key"]; key != again || len(str(key)) != 87 {
		t.Errorf("key changed: %v, %v", key, again)
	}
	hs.must(400, "POST", "/api/push/subscribe", M{"endpoint": "http://insecure.test", "keys": device["keys"]})
	hs.must(502, "POST", "/api/push/test", nil) // no devices yet
	hs.must(204, "POST", "/api/push/subscribe", device)
	hs.must(204, "POST", "/api/push/subscribe", device) // the same device again
	if out := hs.must(200, "POST", "/api/push/test", nil); num(out["sent"]) != 1 || *sent != 1 {
		t.Errorf("sent = %v", out)
	}
	status = 410 // the browser unsubscribed
	hs.must(502, "POST", "/api/push/test", nil)
	*sent = 0
	hs.must(502, "POST", "/api/push/test", nil)
	if *sent != 0 {
		t.Error("kept a dropped subscription")
	}
}
