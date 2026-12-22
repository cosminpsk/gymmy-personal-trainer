// Package catalog holds the exercise library and programme data (phases,
// templates, finishers), embedded as JSON and validated at load.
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

type Scheme struct {
	MinSets  int    `json:"min_sets"`
	MaxSets  int    `json:"max_sets"`
	Min      int    `json:"min"`
	Max      int    `json:"max"`
	Step     int    `json:"step"`
	Unit     string `json:"unit"` // reps | secs
	RestSecs int    `json:"rest_secs"`
}

type Slot struct {
	ID     string   `json:"id"`
	Chain  []string `json:"chain"`
	Scheme Scheme   `json:"scheme"`
	Unlock string   `json:"unlock"` // "" | "swing"
}

type Template struct {
	ID         string `json:"id"`
	Name       string `json:"name"`
	Phase      string `json:"phase"`
	Kind       string `json:"kind"` // strength | practice | complex
	EstMinutes int    `json:"est_minutes"`
	// AmrapMins is a complex's time cap: as many rounds of the slots, in order,
	// as fit in this many minutes. Each slot's scheme gives the reps per round.
	AmrapMins int    `json:"amrap_mins,omitempty"`
	Slots     []Slot `json:"slots"`
	Finisher  string `json:"finisher"`
}

type FinisherLevel struct {
	Rounds   int `json:"rounds"`
	WorkSecs int `json:"work_secs"`
	RestSecs int `json:"rest_secs"`
}

type Finisher struct {
	ID          string          `json:"id"`
	Name        string          `json:"name"`
	Format      string          `json:"format"` // intervals | circuit
	ExerciseIDs []string        `json:"exercise_ids"`
	Notes       []string        `json:"notes"` // per exercise in a circuit, e.g. "10 reps"
	Unlock      string          `json:"unlock"`
	Levels      []FinisherLevel `json:"levels"`
}

type Benchmark struct {
	ExerciseID string `json:"exercise_id"`
	Sets       int    `json:"sets"`
	Min        int    `json:"min"`
	Label      string `json:"label"`
}

type Phase struct {
	ID          string      `json:"id"`
	Name        string      `json:"name"`
	Order       []string    `json:"order"`
	MinSessions int         `json:"min_sessions"`
	MinDays     int         `json:"min_days"`
	Benchmarks  []Benchmark `json:"benchmarks"`
}

type WarmupItem struct {
	ExerciseID   string `json:"exercise_id"`
	Prescription string `json:"prescription"`
}

type Catalog struct {
	Muscles   []Muscle     `json:"muscles"`
	Exercises []Exercise   `json:"exercises"`
	Templates []Template   `json:"templates"`
	Finishers []Finisher   `json:"finishers"`
	Phases    []Phase      `json:"phases"`
	Warmup    []WarmupItem `json:"warmup"`
	Practice  []string     `json:"practice"`
	Complexes []string     `json:"complexes"` // offered every day, outside the programme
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

func (c *Catalog) Finisher(id string) (Finisher, bool) {
	for _, f := range c.Finishers {
		if f.ID == id {
			return f, true
		}
	}
	return Finisher{}, false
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

// Variants returns id followed by every exercise reachable through Harder links.
func (c *Catalog) Variants(id string) []string {
	var out []string
	seen := map[string]bool{}
	for id != "" && !seen[id] {
		seen[id] = true
		out = append(out, id)
		e, ok := c.Exercise(id)
		if !ok {
			break
		}
		id = e.Harder
	}
	return out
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

	checkScheme := func(where string, s Scheme) {
		if s.Min < 0 || s.Min > s.Max || s.MinSets < 1 || s.MinSets > s.MaxSets || (s.Unit != "reps" && s.Unit != "secs") {
			bad("%s: invalid scheme %+v", where, s)
		}
	}
	finishers := map[string]bool{}
	for _, f := range c.Finishers {
		finishers[f.ID] = true
		if len(f.Levels) == 0 {
			bad("finisher %s: no levels", f.ID)
		}
		for _, id := range f.ExerciseIDs {
			if _, ok := ex[id]; !ok {
				bad("finisher %s: unknown exercise %q", f.ID, id)
			}
		}
	}
	templates := map[string]Template{}
	for _, t := range c.Templates {
		templates[t.ID] = t
		if t.Kind != "strength" && t.Kind != "practice" && t.Kind != "complex" {
			bad("template %s: kind %q", t.ID, t.Kind)
		}
		if (t.Kind == "complex") != (t.AmrapMins > 0) {
			bad("template %s: amrap_mins %d with kind %q", t.ID, t.AmrapMins, t.Kind)
		}
		if t.Kind == "complex" && t.Finisher != "" {
			bad("template %s: a complex has no finisher", t.ID)
		}
		if t.Finisher != "" && !finishers[t.Finisher] {
			bad("template %s: unknown finisher %q", t.ID, t.Finisher)
		}
		for _, s := range t.Slots {
			if len(s.Chain) == 0 {
				bad("template %s slot %s: empty chain", t.ID, s.ID)
			}
			for _, id := range s.Chain {
				if _, ok := ex[id]; !ok {
					bad("template %s slot %s: unknown exercise %q", t.ID, s.ID, id)
				}
			}
			checkScheme(fmt.Sprintf("template %s slot %s", t.ID, s.ID), s.Scheme)
		}
	}
	for _, p := range c.Phases {
		for _, id := range p.Order {
			if t, ok := templates[id]; !ok || t.Kind != "strength" {
				bad("phase %s: order has unknown strength template %q", p.ID, id)
			}
		}
		for _, b := range p.Benchmarks {
			if _, ok := ex[b.ExerciseID]; !ok {
				bad("phase %s: benchmark exercise %q not found", p.ID, b.ExerciseID)
			}
		}
	}
	for _, id := range c.Practice {
		if t, ok := templates[id]; !ok || t.Kind != "practice" {
			bad("practice template %q not found", id)
		}
	}
	for _, id := range c.Complexes {
		if t, ok := templates[id]; !ok || t.Kind != "complex" {
			bad("complex template %q not found", id)
		}
	}
	for _, w := range c.Warmup {
		if _, ok := ex[w.ExerciseID]; !ok {
			bad("warmup: unknown exercise %q", w.ExerciseID)
		}
	}
	return errors.Join(errs...)
}
