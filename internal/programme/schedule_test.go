package programme

import (
	"reflect"
	"testing"
)

var mwf = Schedule{StrengthDays: []int{0, 2, 4}}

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
	w := Week("2026-12-13", Schedule{StrengthDays: []int{0, 2, 4}, PracticeDays: []int{5}}, done("strength", "2026-12-13", "2026-12-06", "2026-12-14"))
	if len(w) != 7 || w[0].Date != "2026-12-07" || w[6].Date != "2026-12-13" || w[6].Weekday != 6 {
		t.Fatalf("week = %+v", w)
	}
	if !reflect.DeepEqual(w[6].Done, []string{"strength"}) {
		t.Errorf("Sunday done = %v", w[6].Done)
	}
	if w[0].Planned != "strength" || w[1].Planned != "" || w[5].Planned != "practice" || len(w[0].Done) != 0 {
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
	// complexes are extra: a week of them doesn't meet the target
	extra := append(append([]SessionResult{}, gap...), done("complex", "2026-11-23", "2026-11-24", "2026-11-26")...)
	if got := StreakWeeks("2026-12-08", mwf, extra); got != 1 {
		t.Errorf("streak with complexes filling the gap = %d, want 1", got)
	}
	if got := StreakWeeks("2026-12-08", Schedule{}, hist); got != 0 {
		t.Errorf("streak with no target = %d", got)
	}
}

func TestStepUpOffer(t *testing.T) {
	threeWeeks := done("strength",
		"2026-11-16", "2026-11-18", "2026-11-20",
		"2026-11-23", "2026-11-25", "2026-11-27",
		"2026-11-30", "2026-12-02", "2026-12-04")
	all := Schedule{StrengthDays: []int{0, 2, 4}, PracticeDays: []int{1, 3, 5, 6}}
	if o := StepUpOffer("foundation", all, "", "2026-12-08", threeWeeks, ""); o != nil {
		t.Errorf("offer at 7 days: %+v", o)
	}
	if o := StepUpOffer("foundation", mwf, "", "2026-12-08", threeWeeks[:8], ""); o != nil {
		t.Errorf("offer without trigger: %+v", o)
	}
	o := StepUpOffer("foundation", mwf, "", "2026-12-08", threeWeeks, "")
	if o == nil || *o != (Offer{From: 3, To: 4, Weekday: 1, Adds: "practice"}) {
		t.Errorf("offer = %+v, want practice on Tue", o)
	}
	if o := StepUpOffer("foundation", mwf, "", "2026-12-08", threeWeeks, "2026-12-07"); o != nil {
		t.Errorf("offer shown although dismissed this week: %+v", o)
	}
	if o := StepUpOffer("build", mwf, "2026-12-03", "2026-12-08", nil, ""); o == nil || o.Adds != "practice" {
		t.Errorf("offer after phase change = %+v", o)
	}
	if o := StepUpOffer("build", mwf, "2026-11-20", "2026-12-08", nil, ""); o != nil {
		t.Errorf("stale phase change still offers: %+v", o)
	}
	// Split: strength day added, never a third consecutive strength day.
	o = StepUpOffer("split", mwf, "2026-12-07", "2026-12-08", nil, "")
	if o == nil || o.Adds != "strength" || o.Weekday != 5 {
		t.Errorf("split offer = %+v, want strength on Sat", o)
	}
	packed := Schedule{StrengthDays: []int{0, 1, 3, 4}, PracticeDays: []int{2}}
	o = StepUpOffer("split", packed, "2026-12-07", "2026-12-08", nil, "")
	if o == nil || o.Adds != "practice" {
		t.Errorf("packed split offer = %+v, want practice", o)
	}
}
