// Package catalog holds the exercise library and programme data (phases,
// templates), embedded as JSON and validated at load.
package catalog

import (
	_ "embed"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
)

//go:embed catalog.json
var raw []byte

type Muscle struct {
	ID   string `json:"id"`
	Name string `json:"name"`
	View string `json:"view"` // front | back | both
}

type Exercise struct {
	ID        string   `json:"id"`
	Name      string   `json:"name"`
	Pattern   string   `json:"pattern"`
	Primary   []string `json:"primary"`
	Secondary []string `json:"secondary"`
	Load      string   `json:"load"` // kb | bodyweight
	PerSide   bool     `json:"per_side"`
	Steps     []string `json:"steps"`
	Cues      []string `json:"cues"`
	Mistakes  []string `json:"mistakes"`
	Easier    string   `json:"easier"`
	Harder    string   `json:"harder"`
	Video     string   `json:"video"`
}

// Link is one exercise on a slot's ladder, with the range of reps (or seconds
// a side, for timed moves) to climb through before moving to the next one.
type Link struct {
	ID   string `json:"id"`
	Min  int    `json:"min"`
	Max  int    `json:"max"`
	Step int    `json:"step,omitempty"` // default 1 rep or 5 seconds
}

// Slot is one move of a session. Its chain runs from the easiest exercise to
// the hardest; the plan picks the first one not yet mastered.
type Slot struct {
	ID    string `json:"id"`
	Chain []Link `json:"chain"`
	Unit  string `json:"unit"`           // reps | secs
	Secs  int    `json:"secs,omitempty"` // length of the slot on the clock (default 60)
}

// Link returns the chain entry for an exercise.
func (s Slot) Link(exerciseID string) (Link, bool) {
	for _, l := range s.Chain {
		if l.ID == exerciseID {
			return l, true
		}
	}
	return Link{}, false
}

// Template is one session. Strength and practice sessions run on the clock:
// every slot starts on its own minute, for a number of rounds.
type Template struct {
	ID            string `json:"id"`
	Name          string `json:"name"`
	Phase         string `json:"phase"`
	Kind          string `json:"kind"` // strength | practice | complex | walk
	Blurb         string `json:"blurb"`
	Rounds        int    `json:"rounds,omitempty"`
	RoundRestSecs int    `json:"round_rest_secs,omitempty"` // breather between rounds
	// AmrapMins is a complex's time cap: as many rounds of the slots, in order,
	// as fit in this many minutes. Each slot's link gives the reps per round.
	AmrapMins int    `json:"amrap_mins,omitempty"`
	Slots     []Slot `json:"slots"`
}

// Phase is one block of the plan: a number of workouts rotating through Order,
// the last of them the Test complex.
type Phase struct {
	ID       string   `json:"id"`
	Name     string   `json:"name"`
	Blurb    string   `json:"blurb"`
	Order    []string `json:"order"`
	Sessions int      `json:"sessions"`
	Test     string   `json:"test"`
}

// TimedItem is a warm-up or cool-down move done for time. One-sided moves
// split the time between the sides.
type TimedItem struct {
	ExerciseID string `json:"exercise_id"`
	Secs       int    `json:"secs"`
}

type Catalog struct {
	Muscles   []Muscle    `json:"muscles"`
	Exercises []Exercise  `json:"exercises"`
	Templates []Template  `json:"templates"`
	Phases    []Phase     `json:"phases"`
	Warmup    []TimedItem `json:"warmup"`
	Cooldown  []TimedItem `json:"cooldown"`
	Short     string      `json:"short"`     // the five-minute fallback
	Easy      string      `json:"easy"`      // for the days between workouts
	Complexes []string    `json:"complexes"` // offered every day, outside the plan
	// PastTemplates names sessions logged with earlier plans, for the history.
	PastTemplates map[string]string `json:"past_templates"`
}

// Load parses the embedded catalog and validates it.
func Load() (*Catalog, error) {
	var c Catalog
	if err := json.Unmarshal(raw, &c); err != nil {
		return nil, fmt.Errorf("catalog.json: %w", err)
	}
	if err := c.Validate(); err != nil {
		return nil, err
	}
	return &c, nil
}

// JSON returns the embedded catalog bytes, served as-is to the frontend.
func (c *Catalog) JSON() []byte { return raw }

func (c *Catalog) Exercise(id string) (Exercise, bool) {
	for _, e := range c.Exercises {
		if e.ID == id {
			return e, true
		}
	}
	return Exercise{}, false
}

func (c *Catalog) Template(id string) (Template, bool) {
	for _, t := range c.Templates {
		if t.ID == id {
			return t, true
		}
	}
	return Template{}, false
}

// SessionName is the display name for a logged session's template, including
// templates of earlier plans.
func (c *Catalog) SessionName(templateID string) string {
	if t, ok := c.Template(templateID); ok {
		return t.Name
	}
	if n, ok := c.PastTemplates[templateID]; ok {
		return n
	}
	return "Workout"
}

func (c *Catalog) Phase(id string) (Phase, bool) {
	for _, p := range c.Phases {
		if p.ID == id {
			return p, true
		}
	}
	return Phase{}, false
}

// NextPhase returns the phase after id, or "" for the last one.
func (c *Catalog) NextPhase(id string) string {
	for i, p := range c.Phases {
		if p.ID == id && i+1 < len(c.Phases) {
			return c.Phases[i+1].ID
		}
	}
	return ""
}

const videoPrefix = "https://www.youtube.com/results?search_query="

// Validate checks references and content rules; it returns every problem found.
func (c *Catalog) Validate() error {
	var errs []error
	bad := func(format string, a ...any) { errs = append(errs, fmt.Errorf(format, a...)) }

	muscles := map[string]bool{}
	for _, m := range c.Muscles {
		muscles[m.ID] = true
	}
	ex := map[string]Exercise{}
	for _, e := range c.Exercises {
		if _, dup := ex[e.ID]; dup {
			bad("exercise %s: duplicate id", e.ID)
		}
		ex[e.ID] = e
	}
	for _, e := range c.Exercises {
		if len(e.Primary) == 0 {
			bad("exercise %s: no primary muscles", e.ID)
		}
		for _, m := range append(append([]string{}, e.Primary...), e.Secondary...) {
			if !muscles[m] {
				bad("exercise %s: unknown muscle %q", e.ID, m)
			}
		}
		if e.Load != "kb" && e.Load != "bodyweight" {
			bad("exercise %s: load %q", e.ID, e.Load)
		}
		if len(e.Steps) < 4 {
			bad("exercise %s: needs >= 4 steps", e.ID)
		}
		if len(e.Cues) < 3 {
			bad("exercise %s: needs >= 3 cues", e.ID)
		}
		if len(e.Mistakes) == 0 {
			bad("exercise %s: needs mistakes", e.ID)
		}
		if !strings.HasPrefix(e.Video, videoPrefix) || len(e.Video) == len(videoPrefix) {
			bad("exercise %s: video must be a YouTube search URL", e.ID)
		}
		if e.Harder != "" {
			h, ok := ex[e.Harder]
			if !ok {
				bad("exercise %s: harder %q not found", e.ID, e.Harder)
			} else if h.Easier != e.ID {
				bad("exercise %s: harder %s is not mutual", e.ID, e.Harder)
			}
		}
		if e.Easier != "" {
			s, ok := ex[e.Easier]
			if !ok {
				bad("exercise %s: easier %q not found", e.ID, e.Easier)
			} else if s.Harder != e.ID {
				bad("exercise %s: easier %s is not mutual", e.ID, e.Easier)
			}
		}
	}
	for _, e := range c.Exercises {
		seen := map[string]bool{}
		for id := e.ID; id != ""; id = ex[id].Harder {
			if seen[id] {
				bad("exercise %s: harder chain has a cycle", e.ID)
				break
			}
			seen[id] = true
		}
	}

	templates := map[string]Template{}
	for _, t := range c.Templates {
		if _, dup := templates[t.ID]; dup {
			bad("template %s: duplicate id", t.ID)
		}
		templates[t.ID] = t
		switch t.Kind {
		case "strength", "practice":
			if t.Rounds < 1 {
				bad("template %s: rounds %d", t.ID, t.Rounds)
			}
		case "complex", "walk":
		default:
			bad("template %s: kind %q", t.ID, t.Kind)
		}
		if (t.Kind == "complex") != (t.AmrapMins > 0) {
			bad("template %s: amrap_mins %d with kind %q", t.ID, t.AmrapMins, t.Kind)
		}
		if (t.Kind == "walk") != (len(t.Slots) == 0) {
			bad("template %s: %d slots with kind %q", t.ID, len(t.Slots), t.Kind)
		}
		for _, s := range t.Slots {
			where := fmt.Sprintf("template %s slot %s", t.ID, s.ID)
			if len(s.Chain) == 0 {
				bad("%s: empty chain", where)
			}
			if s.Unit != "reps" && s.Unit != "secs" {
				bad("%s: unit %q", where, s.Unit)
			}
			for _, l := range s.Chain {
				e, ok := ex[l.ID]
				if !ok {
					bad("%s: unknown exercise %q", where, l.ID)
				}
				if l.Min < 1 || l.Min > l.Max {
					bad("%s: %s has an invalid range %d-%d", where, l.ID, l.Min, l.Max)
				}
				sides := 1
				if e.PerSide {
					sides = 2
				}
				if s.Unit == "secs" && l.Max*sides > SlotSecs(s) {
					bad("%s: %s holds longer than its slot", where, l.ID)
				}
			}
		}
	}
	isKind := func(id, kind string) bool { t, ok := templates[id]; return ok && t.Kind == kind }
	for _, p := range c.Phases {
		for _, id := range p.Order {
			if !isKind(id, "strength") {
				bad("phase %s: order has unknown strength template %q", p.ID, id)
			}
		}
		if len(p.Order) == 0 || p.Sessions < 2 {
			bad("phase %s: %d sessions of %d templates", p.ID, p.Sessions, len(p.Order))
		}
		if !isKind(p.Test, "complex") {
			bad("phase %s: test %q is not a complex", p.ID, p.Test)
		}
	}
	for _, id := range []string{c.Short, c.Easy} {
		if !isKind(id, "practice") {
			bad("practice template %q not found", id)
		}
	}
	for _, id := range c.Complexes {
		if !isKind(id, "complex") {
			bad("complex template %q not found", id)
		}
	}
	for _, w := range append(append([]TimedItem{}, c.Warmup...), c.Cooldown...) {
		if _, ok := ex[w.ExerciseID]; !ok || w.Secs < 10 {
			bad("warm-up or cool-down: %q for %d s", w.ExerciseID, w.Secs)
		}
	}
	return errors.Join(errs...)
}

// SlotSecs is how long a slot lasts on the clock.
func SlotSecs(s Slot) int {
	if s.Secs > 0 {
		return s.Secs
	}
	return 60
}
