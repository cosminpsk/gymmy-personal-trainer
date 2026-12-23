package api

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"time"

	"gymmy/internal/programme"
	"gymmy/internal/push"
	"gymmy/internal/store"
)

const (
	vapidKey    = "vapid"    // settings row: the server's push key
	remindedKey = "reminded" // settings row: the last date a reminder went out
	// remindWindow is how late a reminder may still go out (the Pi was off).
	remindWindow = time.Hour
)

// pushKey loads the server's push key, making one the first time.
func (s *Server) pushKey(ctx context.Context) (push.Key, error) {
	s.keyMu.Lock()
	defer s.keyMu.Unlock()
	raw, err := s.store.Value(ctx, vapidKey)
	if err != nil {
		return push.Key{}, err
	}
	if raw != "" {
		return push.ParseKey(raw)
	}
	k, err := push.NewKey()
	if err != nil {
		return k, err
	}
	return k, s.store.SetValue(ctx, vapidKey, k.String())
}

func (s *Server) getPushKey(w http.ResponseWriter, r *http.Request) {
	k, err := s.pushKey(r.Context())
	if err != nil {
		s.internal(w, err)
		return
	}
	writeJSON(w, 200, map[string]string{"key": k.Public()})
}

func (s *Server) postPushSub(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Endpoint string `json:"endpoint"`
		Keys     struct {
			P256dh string `json:"p256dh"`
			Auth   string `json:"auth"`
		} `json:"keys"`
	}
	if !readJSON(w, r, &in) {
		return
	}
	if err := (push.Subscription{Endpoint: in.Endpoint, P256dh: in.Keys.P256dh, Auth: in.Keys.Auth}).Valid(); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	if err := s.store.AddPushSub(r.Context(), store.PushSub{Endpoint: in.Endpoint, P256dh: in.Keys.P256dh, Auth: in.Keys.Auth}); err != nil {
		s.internal(w, err)
		return
	}
	w.WriteHeader(204)
}

type notification struct {
	Title string `json:"title"`
	Body  string `json:"body"`
}

// notify sends n to every subscribed device and returns how many took it.
// Devices that have dropped their subscription are forgotten.
func (s *Server) notify(ctx context.Context, n notification) (int, error) {
	k, err := s.pushKey(ctx)
	if err != nil {
		return 0, err
	}
	subs, err := s.store.PushSubs(ctx)
	if err != nil {
		return 0, err
	}
	msg, _ := json.Marshal(n)
	sent := 0
	var errs []error
	for _, p := range subs {
		err := push.Send(ctx, s.pushClient, k, push.Subscription{Endpoint: p.Endpoint, P256dh: p.P256dh, Auth: p.Auth}, msg, 2*time.Hour)
		if errors.Is(err, push.ErrGone) {
			err = s.store.DeletePushSub(ctx, p.Endpoint)
		} else if err == nil {
			sent++
		}
		errs = append(errs, err)
	}
	return sent, errors.Join(errs...)
}

func (s *Server) postPushTest(w http.ResponseWriter, r *http.Request) {
	n, err := s.notify(r.Context(), notification{Title: "Gymmy", Body: "Reminders work. See you on the next training day."})
	if err != nil {
		s.log.Warn("test notification", "err", err)
	}
	if n == 0 {
		writeErr(w, 502, "The notification didn't go out. Turn the reminder off and on again.")
		return
	}
	writeJSON(w, 200, map[string]int{"sent": n})
}

// Remind sends the day's reminder if it's due: once, at the chosen time, on a
// day that calls for a workout, and only if nothing has been logged yet.
func (s *Server) Remind(ctx context.Context) error {
	st, err := s.store.GetSettings(ctx)
	if err != nil || st.RemindAt == "" || !st.Onboarded {
		return err
	}
	now, today := s.now(), s.today()
	at, err := time.ParseInLocation(time.DateOnly+" 15:04", today+" "+st.RemindAt, now.Location())
	if err != nil {
		return err
	}
	if late := now.Sub(at); late < 0 || late > remindWindow {
		return nil
	}
	last, err := s.store.Value(ctx, remindedKey)
	if err != nil || last == today {
		return err
	}
	if err := s.store.SetValue(ctx, remindedKey, today); err != nil {
		return err
	}
	sn, err := s.loadCtx(ctx)
	if err != nil {
		return err
	}
	if !programme.TrainToday(today, sn.settings.Schedule(), sn.results) {
		return nil
	}
	for _, x := range sn.sessions {
		if x.Date == today && x.Kind != "walk" {
			return nil
		}
	}
	plan := s.nextWorkout(sn)
	_, err = s.notify(ctx, notification{
		Title: fmt.Sprintf("%s, %d minutes", plan.Name, plan.EstMinutes),
		Body:  "The bell's waiting. Short on time? The five-minute one counts too.",
	})
	return err
}

// RunReminders checks for a due reminder every half minute until ctx ends.
func (s *Server) RunReminders(ctx context.Context) {
	t := time.NewTicker(30 * time.Second)
	defer t.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-t.C:
			if err := s.Remind(ctx); err != nil && ctx.Err() == nil {
				s.log.Warn("reminder", "err", err)
			}
		}
	}
}
