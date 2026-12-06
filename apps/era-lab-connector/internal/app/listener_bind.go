package app

import (
	"strings"

	"era/lab-connector/internal/core/capture"
)

type eraBindDevice struct {
	ID       string
	Name     string
	Vendor   string
	Model    string
	Protocol string
}

func normBind(s string) string {
	return strings.ToLower(strings.TrimSpace(s))
}

func uniqueDevice(rows []eraBindDevice) (eraBindDevice, bool) {
	if len(rows) != 1 {
		return eraBindDevice{}, false
	}
	return rows[0], true
}

// autoBindListeners fills EraDeviceID when the server device list matches a listener
// by name, vendor+model, or a unique protocol. Ambiguous listeners stay unbound.
func autoBindListeners(listeners []capture.ListenerConfig, devices []eraBindDevice) (out []capture.ListenerConfig, changed bool) {
	out = append([]capture.ListenerConfig(nil), listeners...)
	for i := range out {
		if strings.TrimSpace(out[i].EraDeviceID) != "" {
			continue
		}
		if id, ok := matchListenerDevice(out[i], devices); ok {
			out[i].EraDeviceID = id
			changed = true
		}
	}
	return out, changed
}

func matchListenerDevice(l capture.ListenerConfig, devices []eraBindDevice) (string, bool) {
	names := []string{normBind(l.Name), normBind(l.Device)}
	var byName []eraBindDevice
	for _, d := range devices {
		n := normBind(d.Name)
		if n == "" {
			continue
		}
		for _, want := range names {
			if want != "" && want == n {
				byName = append(byName, d)
				break
			}
		}
	}
	if hit, ok := uniqueDevice(byName); ok {
		return hit.ID, true
	}
	if len(byName) > 1 {
		return "", false
	}

	vendor, model, _ := deviceVendorModel(l.Device)
	wantVendor := normBind(vendor)
	wantModel := normBind(model)
	if wantVendor != "" && wantModel != "" && wantVendor != wantModel {
		var byVM []eraBindDevice
		for _, d := range devices {
			if normBind(d.Vendor) == wantVendor && normBind(d.Model) == wantModel {
				byVM = append(byVM, d)
			}
		}
		if hit, ok := uniqueDevice(byVM); ok {
			return hit.ID, true
		}
	}

	protocol := normBind(listenerProtocol(l))
	if protocol == "" {
		return "", false
	}
	var byProto []eraBindDevice
	for _, d := range devices {
		if normBind(d.Protocol) == protocol {
			byProto = append(byProto, d)
		}
	}
	if hit, ok := uniqueDevice(byProto); ok {
		return hit.ID, true
	}
	return "", false
}
