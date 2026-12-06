package capture

import (
	"context"
	"fmt"
	"reflect"
	"time"
)

type ApplyResult struct {
	Started   []string          `json:"started"`
	Stopped   []string          `json:"stopped"`
	Restarted []string          `json:"restarted"`
	Unchanged []string          `json:"unchanged"`
	Errors    map[string]string `json:"errors"`
}

type StatusSummary struct {
	State     string `json:"state"` // running|paused|degraded|stopped
	Listening int    `json:"listening"`
	Total     int    `json:"total"`
	Paused    bool   `json:"paused"`
	LastError string `json:"lastError"`
}

type listenerRuntime struct {
	cfg    ListenerConfig
	cancel context.CancelFunc
	done   chan struct{}
}

func (e *Engine) ensureRuntimes() {
	if e.runtimes == nil {
		e.runtimes = map[string]*listenerRuntime{}
	}
}

// Start boots all listeners with per-listener cancel.
func (e *Engine) Start(parent context.Context) error {
	e.mu.Lock()
	defer e.mu.Unlock()
	e.ensureRuntimes()
	if e.parentCtx == nil {
		e.parentCtx = parent
	}
	e.paused = false
	for _, l := range e.cfg.Listeners {
		if !ListenerEnabled(l) {
			if st, ok := e.statuses[l.Name]; ok {
				st.Status = "disabled"
			}
			continue
		}
		if _, ok := e.runtimes[l.Name]; ok {
			continue
		}
		e.startListenerLocked(l)
	}
	return nil
}

func (e *Engine) startListenerLocked(l ListenerConfig) {
	e.ensureRuntimes()
	ctx, cancel := context.WithCancel(e.parentCtx)
	done := make(chan struct{})
	e.runtimes[l.Name] = &listenerRuntime{cfg: l, cancel: cancel, done: done}
	if _, ok := e.statuses[l.Name]; !ok {
		e.statuses[l.Name] = &DeviceStatus{
			Name: l.Name, Device: l.Device, Transport: l.Transport, Driver: l.Driver,
			Addr: l.Addr, Status: "starting",
		}
	} else {
		st := e.statuses[l.Name]
		st.Device, st.Transport, st.Driver, st.Addr = l.Device, l.Transport, l.Driver, l.Addr
		st.Status = "starting"
		st.LastError = ""
	}
	go func(lc ListenerConfig) {
		defer close(done)
		e.runListener(ctx, lc)
	}(l)
	if e.onDeviceEvent != nil {
		go e.onDeviceEvent(l.Name, "listener_start", l.Addr)
	}
}

func (e *Engine) stopListenerLocked(name string) {
	rt, ok := e.runtimes[name]
	if !ok {
		return
	}
	rt.cancel()
	select {
	case <-rt.done:
	case <-time.After(3 * time.Second):
	}
	delete(e.runtimes, name)
	if st, ok := e.statuses[name]; ok {
		if e.paused {
			st.Status = "paused"
		} else {
			st.Status = "stopped"
		}
	}
	if e.onDeviceEvent != nil {
		go e.onDeviceEvent(name, "listener_stop", "")
	}
}

func (e *Engine) Stop() {
	e.mu.Lock()
	defer e.mu.Unlock()
	e.ensureRuntimes()
	for name := range e.runtimes {
		e.stopListenerLocked(name)
	}
	e.paused = false
	if e.cancel != nil {
		e.cancel()
		e.cancel = nil
	}
}

func (e *Engine) Pause() {
	e.mu.Lock()
	defer e.mu.Unlock()
	e.ensureRuntimes()
	e.paused = true
	for name := range e.runtimes {
		e.stopListenerLocked(name)
	}
	for _, st := range e.statuses {
		st.Status = "paused"
	}
}

func (e *Engine) Resume() error {
	e.mu.Lock()
	defer e.mu.Unlock()
	e.ensureRuntimes()
	e.paused = false
	if e.parentCtx == nil {
		e.parentCtx = context.Background()
	}
	var first error
	for _, l := range e.cfg.Listeners {
		if !ListenerEnabled(l) {
			continue
		}
		e.startListenerLocked(l)
		// brief bind retry handled inside runTCP setErr
		_ = first
	}
	return nil
}

func (e *Engine) IsPaused() bool {
	e.mu.RLock()
	defer e.mu.RUnlock()
	return e.paused
}

func (e *Engine) ApplyConfig(newCfg Config) ApplyResult {
	newCfg = EnsurePilotListeners(newCfg)
	res := ApplyResult{Errors: map[string]string{}}
	e.mu.Lock()
	defer e.mu.Unlock()
	e.ensureRuntimes()
	if e.parentCtx == nil {
		e.parentCtx = context.Background()
	}
	oldBy := map[string]ListenerConfig{}
	for _, l := range e.cfg.Listeners {
		oldBy[l.Name] = l
	}
	newBy := map[string]ListenerConfig{}
	for _, l := range newCfg.Listeners {
		newBy[l.Name] = ApplyDeviceDefaults(l)
	}
	// stop removed
	for name := range oldBy {
		if _, ok := newBy[name]; !ok {
			e.stopListenerLocked(name)
			delete(e.statuses, name)
			res.Stopped = append(res.Stopped, name)
		}
	}
	for name, nl := range newBy {
		ol, existed := oldBy[name]
		if !existed {
			e.cfg = mergeCfg(e.cfg, newCfg)
			if !e.paused {
				e.startListenerLocked(nl)
			} else if st, ok := e.statuses[name]; ok {
				st.Status = "paused"
			} else {
				e.statuses[name] = &DeviceStatus{Name: name, Device: nl.Device, Transport: nl.Transport, Driver: nl.Driver, Addr: nl.Addr, Status: "paused"}
			}
			res.Started = append(res.Started, name)
			continue
		}
		if listenerEqual(ol, nl) {
			res.Unchanged = append(res.Unchanged, name)
			continue
		}
		e.stopListenerLocked(name)
		time.Sleep(50 * time.Millisecond)
		if !e.paused {
			// retry bind briefly
			var lastErr error
			for i := 0; i < 10; i++ {
				e.startListenerLocked(nl)
				time.Sleep(200 * time.Millisecond)
				if st := e.statuses[name]; st != nil && st.Status != "error" {
					lastErr = nil
					break
				}
				if st := e.statuses[name]; st != nil {
					lastErr = fmt.Errorf("%s", st.LastError)
				}
				e.stopListenerLocked(name)
			}
			if lastErr != nil {
				res.Errors[name] = lastErr.Error()
			}
		}
		res.Restarted = append(res.Restarted, name)
	}
	e.cfg = newCfg
	// refresh status metadata
	for _, l := range e.cfg.Listeners {
		if st, ok := e.statuses[l.Name]; ok {
			st.Device, st.Transport, st.Driver, st.Addr = l.Device, l.Transport, l.Driver, l.Addr
		}
	}
	return res
}

func mergeCfg(old, neu Config) Config { return neu }

func listenerEqual(a, b ListenerConfig) bool {
	return reflect.DeepEqual(ApplyDeviceDefaults(a), ApplyDeviceDefaults(b))
}

func (e *Engine) StatusSummary() StatusSummary {
	devs := e.ListDevices()
	s := StatusSummary{Total: len(devs), Paused: e.IsPaused()}
	errN := 0
	for _, d := range devs {
		switch d.Status {
		case "listening", "connected":
			s.Listening++
		case "error":
			errN++
			if s.LastError == "" {
				s.LastError = d.LastError
			}
		}
	}
	switch {
	case s.Paused:
		s.State = "paused"
	case s.Total == 0:
		s.State = "stopped"
	case errN > 0 && s.Listening > 0:
		s.State = "degraded"
	case errN > 0:
		s.State = "degraded"
	case s.Listening > 0:
		s.State = "running"
	default:
		s.State = "stopped"
	}
	return s
}
