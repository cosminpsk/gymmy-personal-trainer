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

func TestTemplatesMatchSpec(t *testing.T) {
	c := mustLoad(t)
	want := map[string][]string{
		"foundation": {"foundation-a", "foundation-b"},
		"build":      {"build-a", "build-b"},
		"split":      {"split-lower", "split-push", "split-hinge", "split-pull"},
	}
	for id, order := range want {
		p, ok := c.Phase(id)
		if !ok {
			t.Fatalf("phase %s missing", id)
		}
		if !reflect.DeepEqual(p.Order, order) {
			t.Errorf("phase %s order = %v, want %v", id, p.Order, order)
		}
	}
	for _, tpl := range c.Templates {
		if tpl.Kind == "strength" && tpl.Finisher == "" {
			t.Errorf("strength template %s has no finisher", tpl.ID)
		}
	}
	if len(c.Practice) != 3 {
		t.Errorf("practice templates = %v", c.Practice)
	}
	f, _ := c.Phase("foundation")
	if f.MinSessions != 10 || f.MinDays != 21 || len(f.Benchmarks) != 4 {
		t.Errorf("foundation gate = %+v", f)
	}
	b, _ := c.Phase("build")
	if b.MinSessions != 18 || b.MinDays != 42 || len(b.Benchmarks) != 4 {
		t.Errorf("build gate = %+v", b)
	}
}

func TestVariants(t *testing.T) {
	c := mustLoad(t)
	got := c.Variants("goblet-squat")
	want := []string{"goblet-squat", "goblet-squat-tempo", "goblet-squat-pause"}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("Variants = %v, want %v", got, want)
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
		{"slot exercise missing", func(c *Catalog) { c.Templates[0].Slots[0].Chain = []string{"nope"} }, "unknown exercise"},
		{"benchmark missing", func(c *Catalog) { c.Phases[0].Benchmarks[0].ExerciseID = "nope" }, "benchmark"},
		{"too few steps", func(c *Catalog) { c.Exercises[0].Steps = c.Exercises[0].Steps[:3] }, "steps"},
		{"too few cues", func(c *Catalog) { c.Exercises[0].Cues = c.Exercises[0].Cues[:2] }, "cues"},
		{"no mistakes", func(c *Catalog) { c.Exercises[0].Mistakes = nil }, "mistakes"},
		{"bad video", func(c *Catalog) { c.Exercises[0].Video = "https://example.com/x" }, "video"},
		{"min > max", func(c *Catalog) { c.Templates[0].Slots[0].Scheme.Min = 99 }, "scheme"},
		{"minsets > maxsets", func(c *Catalog) { c.Templates[0].Slots[0].Scheme.MinSets = 99 }, "scheme"},
		{"complex without a time cap", func(c *Catalog) { c.Templates[tpl(c, "ajax-complex")].AmrapMins = 0 }, "amrap_mins"},
		{"time cap on a strength day", func(c *Catalog) { c.Templates[0].AmrapMins = 20 }, "amrap_mins"},
		{"complex list names a practice", func(c *Catalog) { c.Complexes = []string{"practice-swing"} }, "complex template"},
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
		e, _ := c.Exercise(s.Chain[0])
		n := s.Scheme.Min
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
