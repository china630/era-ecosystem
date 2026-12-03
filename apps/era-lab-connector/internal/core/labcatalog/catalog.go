package labcatalog

import (
	_ "embed"
	"encoding/json"
	"strings"
	"sync"
)

//go:embed era_catalog.json
var raw []byte

type Label struct {
	Az string `json:"az"`
	Ru string `json:"ru"`
	En string `json:"en"`
}

func (l Label) Get(lang string) string {
	switch strings.ToLower(lang) {
	case "ru":
		if l.Ru != "" {
			return l.Ru
		}
	case "en":
		if l.En != "" {
			return l.En
		}
	}
	if l.Az != "" {
		return l.Az
	}
	if l.En != "" {
		return l.En
	}
	return l.Ru
}

type Analyte struct {
	Code           string            `json:"code"`
	CatalogCode    string            `json:"catalogCode,omitempty"`
	Label          Label             `json:"label"`
	Unit           string            `json:"unit"`
	RefMin         string            `json:"refMin"`
	RefMax         string            `json:"refMax"`
	BoundKind      string            `json:"boundKind"`
	NormText       map[string]string `json:"normText"`
	Zones          []map[string]any  `json:"zones"`
	CatalogMissing bool              `json:"catalogMissing"`
}

type Panel struct {
	Code  string   `json:"code"`
	Title Label    `json:"title"`
	Tests []string `json:"tests"`
}

type Catalog struct {
	Version        int                `json:"version"`
	Aliases        map[string]string  `json:"aliases"`
	Panels         []Panel            `json:"panels"`
	Analytes       map[string]Analyte `json:"analytes"`
	CatalogMissing []string           `json:"catalogMissing"`
	VitaminDZones  []map[string]any   `json:"vitaminDZones"`
}

var (
	once sync.Once
	cat  *Catalog
	errC error
)

func Load() (*Catalog, error) {
	once.Do(func() {
		var c Catalog
		errC = json.Unmarshal(raw, &c)
		if errC == nil {
			cat = &c
		}
	})
	return cat, errC
}

func MustLoad() *Catalog {
	c, err := Load()
	if err != nil {
		panic(err)
	}
	return c
}

func (c *Catalog) ResolveCode(code string) string {
	code = strings.TrimSpace(code)
	if code == "" {
		return ""
	}
	if a, ok := c.Aliases[code]; ok && a != "" {
		return a
	}
	up := strings.ToUpper(code)
	for k, v := range c.Aliases {
		if strings.EqualFold(k, code) {
			return v
		}
		_ = up
	}
	return code
}

func (c *Catalog) Analyte(code string) (Analyte, bool) {
	if a, ok := c.Analytes[code]; ok {
		return a, true
	}
	alias := c.ResolveCode(code)
	if a, ok := c.Analytes[alias]; ok {
		return a, true
	}
	for k, a := range c.Analytes {
		if strings.EqualFold(k, code) || strings.EqualFold(a.CatalogCode, code) {
			return a, true
		}
	}
	return Analyte{Code: code, Label: Label{Az: code, Ru: code, En: code}, CatalogMissing: true}, false
}

func (c *Catalog) PanelByCode(code string) (Panel, bool) {
	for _, p := range c.Panels {
		if p.Code == code {
			return p, true
		}
	}
	return Panel{}, false
}

func (c *Catalog) PanelForTest(eraCode string) (Panel, bool) {
	code := c.ResolveCode(eraCode)
	for _, p := range c.Panels {
		for _, t := range p.Tests {
			if t == eraCode || t == code || c.ResolveCode(t) == code {
				return p, true
			}
		}
	}
	return Panel{}, false
}

func FormatNameAndCode(name, code string) string {
	name = strings.TrimSpace(name)
	code = strings.TrimSpace(code)
	if name == "" {
		return code
	}
	if code == "" {
		return name
	}
	return name + " (" + code + ")"
}
