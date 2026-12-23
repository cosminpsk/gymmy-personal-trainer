package catalog

import (
	"encoding/json"
	"fmt"
	"reflect"
	"strings"
	"testing"
)

func TestLoad(t *testing.T) {
	c, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	if len(c.Muscles) != 18 {
		t.Errorf("muscles = %d, want 18", len(c.Muscles))
	}
	if len(c.Exercises) < 40 {
		t.Errorf("exercises = %d, want >= 40", len(c.Exercises))
	}
}

// The plan: three blocks of 12 workouts, three full-body days in rotation,
// four moves a day, ending with the Ajax test.
func TestPlanShape(t *testing.T) {
	c := mustLoad(t)
	want := map[string][]string{
		"foundation": {"base-a", "base-b", "base-c"},
		"build":      {"build-legs", "build-hinge", "build-whole"},
		"split":      {"strong-legs", "strong-hinge", "strong-whole"},
	}
	for id, order := range want {
		p, ok := c.Phase(id)
		if !ok || !reflect.DeepEqual(p.Order, order) || p.Sessions != 12 || p.Test != "ajax-complex" {
			t.Errorf("phase %s = %+v, want order %v", id, p, order)
		}
		for _, tid := range order {
			tp, _ := c.Template(tid)
			if tp.Phase != id || len(tp.Slots) != 4 || tp.Blurb == "" {
				t.Errorf("template %s = %+v", tid, tp)
			}
		}
	}
}

// Every rep has to fit in its slot with time left to breathe: three seconds a
// rep, more for slow ones, is the most any target may take.
func TestTargetsFitTheMinute(t *testing.T) {
	c := mustLoad(t)
	pace := map[string]float64{ // seconds per rep where it isn't about 2.5
		"two-hand-swing": 1.7, "one-arm-swing": 1.7, "hand-to-hand-swing": 1.7,
		"goblet-squat-tempo": 5.5, "goblet-squat-pause": 4.5, "kb-deadlift-tempo": 5,
		"clean-and-press": 4, "tgu-to-elbow": 6, "half-get-up": 12, "turkish-get-up": 35, "t-spine-rotation": 4, "halo": 4,
	}
	for _, tp := range c.Templates {
		if tp.Kind == "complex" {
			continue
		}
		for _, s := range tp.Slots {
			for _, l := range s.Chain {
				if s.Unit != "reps" {
					continue
				}
				e, _ := c.Exercise(l.ID)
				p := pace[l.ID]
				if p == 0 {
					p = 2.5
				}
				if e.PerSide {
					p *= 2
				}
				if secs := p * float64(l.Max); secs > 0.92*float64(SlotSecs(s)) {
					t.Errorf("%s: %d %s takes about %.0f s of %d", tp.ID, l.Max, l.ID, secs, SlotSecs(s))
				}
			}
		}
	}
}

func TestSessionName(t *testing.T) {
	c := mustLoad(t)
	for id, want := range map[string]string{"base-a": "Legs & push", "foundation-a": "Foundation A", "gone": "Workout"} {
		if got := c.SessionName(id); got != want {
			t.Errorf("SessionName(%s) = %q, want %q", id, got, want)
		}
	}
}

func TestJSONIsServable(t *testing.T) {
	c := mustLoad(t)
	var v map[string]any
	if err := json.Unmarshal(c.JSON(), &v); err != nil {
		t.Fatal(err)
	}
	if _, ok := v["exercises"]; !ok {
		t.Error("JSON has no exercises key")
	}
}

func TestValidateRejects(t *testing.T) {
	cases := []struct {
		name   string
		mutate func(c *Catalog)
		want   string
	}{
		{"unknown muscle", func(c *Catalog) { c.Exercises[0].Primary = append(c.Exercises[0].Primary, "spleen") }, "unknown muscle"},
		{"dangling harder", func(c *Catalog) { c.Exercises[0].Harder = "nope" }, "harder"},
		{"not mutual", func(c *Catalog) {
			i := idx(c, "goblet-squat")
			c.Exercises[i].Easier = ""
		}, "mutual"},
		{"cycle", func(c *Catalog) {
			a, b := idx(c, "goblet-squat-pause"), idx(c, "box-goblet-squat")
			c.Exercises[a].Harder = "box-goblet-squat"
			c.Exercises[b].Easier = "goblet-squat-pause"
		}, "cycle"},
		{"slot exercise missing", func(c *Catalog) { c.Templates[0].Slots[0].Chain[0].ID = "nope" }, "unknown exercise"},
		{"test missing", func(c *Catalog) { c.Phases[0].Test = "base-a" }, "not a complex"},
		{"too few steps", func(c *Catalog) { c.Exercises[0].Steps = c.Exercises[0].Steps[:3] }, "steps"},
		{"too few cues", func(c *Catalog) { c.Exercises[0].Cues = c.Exercises[0].Cues[:2] }, "cues"},
		{"no mistakes", func(c *Catalog) { c.Exercises[0].Mistakes = nil }, "mistakes"},
		{"bad video", func(c *Catalog) { c.Exercises[0].Video = "https://example.com/x" }, "video"},
		{"min > max", func(c *Catalog) { c.Templates[0].Slots[0].Chain[0].Min = 99 }, "invalid range"},
		{"no rounds", func(c *Catalog) { c.Templates[0].Rounds = 0 }, "rounds"},
		{"hold longer than its slot", func(c *Catalog) { c.Templates[1].Slots[3].Chain[0].Max = 40 }, "longer than its slot"},
		{"complex without a time cap", func(c *Catalog) { c.Templates[tpl(c, "ajax-complex")].AmrapMins = 0 }, "amrap_mins"},
		{"time cap on a strength day", func(c *Catalog) { c.Templates[0].AmrapMins = 20 }, "amrap_mins"},
		{"short is not a practice", func(c *Catalog) { c.Short = "base-a" }, "practice template"},
		{"complex list names a practice", func(c *Catalog) { c.Complexes = []string{"five"} }, "complex template"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			c := mustLoad(t)
			tc.mutate(c)
			err := c.Validate()
			if err == nil || !strings.Contains(err.Error(), tc.want) {
				t.Fatalf("Validate() = %v, want error containing %q", err, tc.want)
			}
		})
	}
}

func mustLoad(t *testing.T) *Catalog {
	t.Helper()
	c, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	return c
}

func idx(c *Catalog, id string) int {
	for i, e := range c.Exercises {
		if e.ID == id {
			return i
		}
	}
	panic("no exercise " + id)
}

func tpl(c *Catalog, id string) int {
	for i, t := range c.Templates {
		if t.ID == id {
			return i
		}
	}
	panic("no template " + id)
}

func TestAjaxComplex(t *testing.T) {
	c := mustLoad(t)
	if !reflect.DeepEqual(c.Complexes, []string{"ajax-complex"}) {
		t.Fatalf("complexes = %v", c.Complexes)
	}
	a, _ := c.Template("ajax-complex")
	if a.Kind != "complex" || a.AmrapMins != 20 {
		t.Errorf("ajax-complex = %+v", a)
	}
	var got []string
	for _, s := range a.Slots {
		e, _ := c.Exercise(s.Chain[0].ID)
		n := s.Chain[0].Min
		if e.PerSide {
			n *= 2
		}
		got = append(got, fmt.Sprintf("%d %s", n, e.ID))
	}
	want := []string{"10 one-arm-clean", "10 goblet-squat", "10 two-hand-swing", "10 american-swing", "5 kb-curl", "5 overhead-triceps-extension", "5 kb-pullover", "5 push-up"}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("reps per round = %v, want %v", got, want)
	}
}
