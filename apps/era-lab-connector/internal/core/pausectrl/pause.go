package pausectrl

// Gate coordinates pause confirmation before calling Pause.
// Cancel must not invoke Pause.
type Gate struct {
	pending bool
}

func NewGate() *Gate { return &Gate{} }

// RequestConfirm marks that UI must show the confirm dialog.
func (g *Gate) RequestConfirm() {
	g.pending = true
}

// Pending reports whether a confirm dialog should be shown.
func (g *Gate) Pending() bool { return g.pending }

// Resolve clears pending. If confirmed, pauseFn is called; on cancel it is not.
func (g *Gate) Resolve(confirmed bool, pauseFn func()) {
	g.pending = false
	if confirmed && pauseFn != nil {
		pauseFn()
	}
}
