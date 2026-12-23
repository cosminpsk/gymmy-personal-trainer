package programme

import (
	"slices"
	"time"
)

// Schedule holds the training weekdays (0 = Monday … 6 = Sunday).
type Schedule struct{ Days []int }

func (s Schedule) Target() int { return len(s.Days) }

type WeekDay struct {
	Date    string   `json:"date"`
	Weekday int      `json:"weekday"`
	Planned bool     `json:"planned"`
	Done    []string `json:"done"` // kinds of sessions logged that day
}

// MaxDays is the most training days the app suggests: any more would put three
// in a row. The other days stay easy.
const MaxDays = 4

type Offer struct {
	From    int `json:"from"`
	To      int `json:"to"`
	Weekday int `json:"weekday"`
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
		d := WeekDay{Date: AddDays(start, i), Weekday: i, Planned: slices.Contains(sch.Days, i), Done: []string{}}
		for _, s := range sessions {
			if s.Date == d.Date {
				d.Done = append(d.Done, s.Kind)
			}
		}
		out[i] = d
	}
	return out
}

// Full reports whether a session is a full workout: strength or a complex.
func Full(s SessionResult) bool { return s.Kind == "strength" || s.Kind == "complex" }

// trained reports whether a session counts as showing up. Everything does,
// the five-minute one included, except walks, which are tracked on their own.
func trained(s SessionResult) bool { return s.Kind != "walk" }

// TrainToday reports whether today calls for a full workout: on a training
// day, or to catch up on one missed earlier in the week, unless yesterday was
// already a full workout.
func TrainToday(today string, sch Schedule, sessions []SessionResult) bool {
	if slices.Contains(sch.Days, Weekday(today)) {
		return true
	}
	start, yesterday := WeekStart(today), AddDays(today, -1)
	full := map[string]bool{}
	for _, s := range sessions {
		if Full(s) && s.Date >= start && s.Date < today {
			full[s.Date] = true
		}
		if Full(s) && s.Date == yesterday {
			return false
		}
	}
	due := 0
	for _, d := range sch.Days {
		if d < Weekday(today) {
			due++
		}
	}
	return len(full) < due
}

// ActiveDays counts, per week (by its Monday), the days with any training.
func ActiveDays(sessions []SessionResult) map[string]int {
	seen := map[string]bool{}
	m := map[string]int{}
	for _, s := range sessions {
		if trained(s) && !seen[s.Date] {
			seen[s.Date] = true
			m[WeekStart(s.Date)]++
		}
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
	counts := ActiveDays(sessions)
	n := 0
	for w := AddDays(WeekStart(today), -7); counts[w] >= target; w = AddDays(w, -7) {
		n++
	}
	if counts[WeekStart(today)] >= target {
		n++
	}
	return n
}

// StepUpOffer suggests another training day after three complete weeks in a
// row on target. It never makes three training days in a row.
func StepUpOffer(sch Schedule, today string, sessions []SessionResult, dismissedWeek string) *Offer {
	total := sch.Target()
	if total == 0 || total >= MaxDays || dismissedWeek == WeekStart(today) {
		return nil
	}
	counts := ActiveDays(sessions)
	for i := 1; i <= 3; i++ {
		if counts[AddDays(WeekStart(today), -7*i)] < total {
			return nil
		}
	}
	for d := range 7 {
		if !slices.Contains(sch.Days, d) && !threeInARow(append(slices.Clone(sch.Days), d)) {
			return &Offer{From: total, To: total + 1, Weekday: d}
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
