package astmgeneric

import "errors"

// ErrNotImplemented marks wave-1 ASTM driver work (prompt C15).
var ErrNotImplemented = errors.New("astm-generic: not implemented yet; see era-lab-connector-spec.md §7 and §21")

// Driver is the ASTM family entry point (E1381 + E1394). Dialects are data in profiles.
type Driver struct{}

func (d *Driver) Name() string { return "astm-generic" }
