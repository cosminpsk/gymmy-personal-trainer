package programme

import (
	"reflect"
	"testing"
)

var mwf = Schedule{Days: []int{0, 2, 4}}

func done(kind string, dates ...string) []SessionResult {
	var out []SessionResult
	for _, d := range dates {
		out = append(out, SessionResult{Date: d, Kind: kind})
	}
	return out
}

func TestWeekBoundaries(t *testing.T) {
	if got := WeekStart("2026-12-13"); got != "2026-12-07" {
		t.Errorf("WeekStart(Sun 12-13) = %s, want 2026-12-07", got)
	}
	if got := WeekStart("2026-12-07"); got != "2026-12-07" {
		t.Errorf("WeekStart(Mon) = %s", got)
	}
	w := Week("2026-12-13", mwf, done("strength", "2026-12-13", "2026-12-06", "2026-12-14"))
	if len(w) != 7 || w[0].Date != "2026-12-07" || w[6].Date != "2026-12-13" || w[6].Weekday != 6 {
		t.Fatalf("week = %+v", w)
	}
	if !reflect.DeepEqual(w[6].Done, []string{"strength"}) {
		t.Errorf("Sunday done = %v", w[6].Done)
	}
	if !w[0].Planned || w[1].Planned || len(w[0].Done) != 0 {
		t.Errorf("planned = %+v", w)
	}
}

func TestStreakWeeks(t *testing.T) {
	// three met weeks (Nov 16, 23, 30), current week (Dec 7) with only one session
	hist := done("strength",
		"2026-11-16", "2026-11-18", "2026-11-20",
		"2026-11-23", "2026-11-25", "2026-11-27",
		"2026-11-30", "2026-12-02", "2026-12-04",
		"2026-12-07")
	if got := StreakWeeks("2026-12-08", mwf, hist); got != 3 {
		t.Errorf("streak = %d, want 3", got)
	}
	// current week met too → 4
	hist2 := append(hist, done("practice", "2026-12-08", "2026-12-09")...)
	if got := StreakWeeks("2026-12-09", mwf, hist2); got != 4 {
		t.Errorf("streak = %d, want 4", got)
	}
	// a gap resets: week of Nov 23 only had 2
	gap := append(append([]SessionResult{}, hist[:5]...), hist[6:]...)
	if got := StreakWeeks("2026-12-08", mwf, gap); got != 1 {
		t.Errorf("streak with gap = %d, want 1", got)
	}
	// everything but a walk counts, once a day
	filled := append(append([]SessionResult{}, gap...), done("complex", "2026-11-24")...)
	if got := StreakWeeks("2026-12-08", mwf, filled); got != 3 {
		t.Errorf("streak with a complex filling the gap = %d, want 3", got)
	}
	extra := append(append([]SessionResult{}, gap...), append(done("walk", "2026-11-24"), done("practice", "2026-11-23")...)...)
	if got := StreakWeeks("2026-12-08", mwf, extra); got != 1 {
		t.Errorf("streak with a walk and a second session = %d, want 1", got)
	}
	if got := StreakWeeks("2026-12-08", Schedule{}, hist); got != 0 {
		t.Errorf("streak with no target = %d", got)
	}
}

func TestTrainToday(t *testing.T) {
	cases := []struct {
		name, today string
		hist        []SessionResult
		want        bool
	}{
		{"training day", "2026-12-07", nil, true},
		{"training day after a workout yesterday", "2026-12-09", done("complex", "2026-12-08"), true},
		{"day after a workout", "2026-12-08", done("strength", "2026-12-07"), false},
		{"catch up on a missed Monday", "2026-12-08", nil, true},
		{"five minutes doesn't replace the workout", "2026-12-08", done("practice", "2026-12-07"), true},
		{"on track on Saturday", "2026-12-12", done("strength", "2026-12-07", "2026-12-08", "2026-12-10"), false},
		{"behind on Saturday", "2026-12-12", done("strength", "2026-12-07", "2026-12-09"), true},
		{"behind, but trained yesterday", "2026-12-12", done("strength", "2026-12-11"), false},
		{"last week's misses are forgotten", "2026-12-15", done("strength", "2026-12-14"), false},
	}
	for _, tc := range cases {
		if got := TrainToday(tc.today, mwf, tc.hist); got != tc.want {
			t.Errorf("%s: %v, want %v", tc.name, got, tc.want)
		}
	}
}

func TestStepUpOffer(t *testing.T) {
	threeWeeks := done("strength",
		"2026-11-16", "2026-11-18", "2026-11-20",
		"2026-11-23", "2026-11-25", "2026-11-27",
		"2026-11-30", "2026-12-02", "2026-12-04")
	if o := StepUpOffer(mwf, "2026-12-08", threeWeeks, ""); o == nil || *o != (Offer{From: 3, To: 4, Weekday: 5}) {
		t.Errorf("offer = %+v, want Saturday (Tuesday would make three in a row)", o)
	}
	if o := StepUpOffer(mwf, "2026-12-08", threeWeeks[:8], ""); o != nil {
		t.Errorf("offer after a short week: %+v", o)
	}
	if o := StepUpOffer(mwf, "2026-12-08", threeWeeks, "2026-12-07"); o != nil {
		t.Errorf("offer although dismissed this week: %+v", o)
	}
	four := append(threeWeeks, done("strength", "2026-11-21", "2026-11-28", "2026-12-05")...)
	if o := StepUpOffer(Schedule{Days: []int{0, 2, 4, 5}}, "2026-12-08", four, ""); o != nil {
		t.Errorf("offer beyond four days: %+v", o)
	}
}
