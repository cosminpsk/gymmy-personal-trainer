package programme

import (
	"slices"
	"time"
)

// Schedule holds the weekdays (0 = Monday … 6 = Sunday) for each kind of day.
type Schedule struct {
	StrengthDays []int `json:"strength_days"`
	PracticeDays []int `json:"practice_days"`
}

func (s Schedule) Target() int { return len(s.StrengthDays) + len(s.PracticeDays) }

type WeekDay struct {
	Date    string   `json:"date"`
	Weekday int      `json:"weekday"`
	Planned string   `json:"planned"` // strength | practice | ""
	Done    []string `json:"done"`    // kinds of sessions logged that day
}

type Offer struct {
	From    int    `json:"from"`
	To      int    `json:"to"`
	Weekday int    `json:"weekday"`
	Adds    string `json:"adds"` // practice | strength
}

// Weekday returns 0 for Monday … 6 for Sunday.
func Weekday(date string) int { return (int(parseDate(date).Weekday()) + 6) % 7 }

func AddDays(date string, n int) string {
	return parseDate(date).AddDate(0, 0, n).Format(time.DateOnly)
}

// WeekStart returns the Monday of date's week.
func WeekStart(date string) string { return AddDays(date, -Weekday(date)) }

// Week lists Monday–Sunday of the week containing today.
func Week(today string, sch Schedule, sessions []SessionResult) []WeekDay {
	start := WeekStart(today)
	out := make([]WeekDay, 7)
	for i := range out {
		d := WeekDay{Date: AddDays(start, i), Weekday: i, Done: []string{}}
		switch {
		case slices.Contains(sch.StrengthDays, i):
			d.Planned = "strength"
		case slices.Contains(sch.PracticeDays, i):
			d.Planned = "practice"
		}
		for _, s := range sessions {
			if s.Date == d.Date {
				d.Done = append(d.Done, s.Kind)
			}
		}
		out[i] = d
	}
	return out
}

// perWeek counts the programme's sessions per week. Complexes are extra and
// don't count toward the weekly target.
func perWeek(sessions []SessionResult) map[string]int {
	m := map[string]int{}
	for _, s := range sessions {
		if s.Kind == "complex" {
			continue
		}
		m[WeekStart(s.Date)]++
	}
	return m
}

// StreakWeeks counts consecutive complete weeks that hit the target, plus the
// current week if it already has.
func StreakWeeks(today string, sch Schedule, sessions []SessionResult) int {
	target := sch.Target()
	if target == 0 {
		return 0
	}
	counts := perWeek(sessions)
	n := 0
	for w := AddDays(WeekStart(today), -7); counts[w] >= target; w = AddDays(w, -7) {
		n++
	}
	if counts[WeekStart(today)] >= target {
		n++
	}
	return n
}

// StepUpOffer suggests adding a training day after a phase change in the last
// 7 days (lastChange: date of the latest advance/repeat/early event) or after
// three complete weeks in a row on target.
func StepUpOffer(phase string, sch Schedule, lastChange, today string, sessions []SessionResult, dismissedWeek string) *Offer {
	total := sch.Target()
	if total >= 7 || dismissedWeek == WeekStart(today) {
		return nil
	}
	recentChange := lastChange != "" && DaysBetween(lastChange, today) >= 0 && DaysBetween(lastChange, today) <= 7
	consistent := total > 0
	counts := perWeek(sessions)
	for i := 1; i <= 3; i++ {
		if counts[AddDays(WeekStart(today), -7*i)] < total {
			consistent = false
		}
	}
	if !recentChange && !consistent {
		return nil
	}
	used := func(d int) bool { return slices.Contains(sch.StrengthDays, d) || slices.Contains(sch.PracticeDays, d) }
	if phase == "split" {
		for d := range 7 {
			if !used(d) && !threeInARow(append(slices.Clone(sch.StrengthDays), d)) {
				return &Offer{From: total, To: total + 1, Weekday: d, Adds: "strength"}
			}
		}
	}
	for d := range 7 {
		if !used(d) {
			return &Offer{From: total, To: total + 1, Weekday: d, Adds: "practice"}
		}
	}
	return nil
}

// threeInARow reports whether days (weekly, wrapping Sunday→Monday) contain
// three consecutive days.
func threeInARow(days []int) bool {
	for d := range 7 {
		if slices.Contains(days, d) && slices.Contains(days, (d+1)%7) && slices.Contains(days, (d+2)%7) {
			return true
		}
	}
	return false
}
