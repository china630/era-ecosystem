package capture

import (
	"fmt"
	"log/slog"
	"os"
	"strings"

	"gopkg.in/yaml.v3"
)

type ListenerConfig struct {
	Name           string   `yaml:"name" json:"name"`
	Enabled        *bool    `yaml:"enabled,omitempty" json:"enabled,omitempty"`
	Device         string   `yaml:"device" json:"device"`
	Transport      string   `yaml:"transport" json:"transport"`
	Addr           string   `yaml:"addr" json:"addr"`
	Allow          []string `yaml:"allow" json:"allow"`
	Framer         string   `yaml:"framer" json:"framer"`
	Ack            string   `yaml:"ack" json:"ack"`
	AckFraming     string   `yaml:"ackFraming" json:"ackFraming"`
	Encoding       string   `yaml:"encoding" json:"encoding"`
	IdleMs         int      `yaml:"idleMs" json:"idleMs"`
	MaxFrameBytes  int      `yaml:"maxFrameBytes" json:"maxFrameBytes"`
	ConnIdleSec    int      `yaml:"connIdleSec" json:"connIdleSec"`
	Driver         string   `yaml:"driver" json:"driver"`
	EraDeviceID    string   `yaml:"eraDeviceId,omitempty" json:"eraDeviceId,omitempty"`
	LocalSendMode  string   `yaml:"localSendMode,omitempty" json:"localSendMode,omitempty"`
	ServerSendMode string   `yaml:"serverSendMode,omitempty" json:"serverSendMode,omitempty"`
	// LocalOverride: service-PIN temporary edit; cleared on next server config apply.
	LocalOverride bool `yaml:"localOverride,omitempty" json:"localOverride,omitempty"`
}

type Config struct {
	Listeners []ListenerConfig `yaml:"listeners" json:"listeners"`
}

func Mythic18TCP() ListenerConfig {
	l := ListenerConfig{
		Name: "mythic-18-tcp", Device: "mythic", Transport: "tcp-server",
		Addr: "0.0.0.0:8002", Allow: []string{"10.10.50.203", "127.0.0.1"},
		Driver: "mythic-c2",
	}
	return ApplyDeviceDefaults(l)
}

func DefaultConfig() Config {
	disableUDP := false
	cfg := Config{Listeners: []ListenerConfig{
		{Name: "mindray-hl7", Device: "mindray", Transport: "tcp-server",
			Addr: "0.0.0.0:7118", Allow: []string{"10.10.50.201", "127.0.0.1"}, Driver: "hl7-generic"},
		{Name: "finecare-tcp", Device: "finecare", Transport: "tcp-server",
			Addr: "0.0.0.0:8001", Allow: []string{"10.10.50.202", "127.0.0.1"}, Driver: "hl7-generic"},
		{Name: "finecare-udp-8001", Device: "finecare", Transport: "udp-server",
			Addr: "0.0.0.0:8001", Allow: []string{"10.10.50.202", "127.0.0.1"}, Driver: "raw-capture", Enabled: &disableUDP},
		{Name: "finecare-udp-20035", Device: "finecare", Transport: "udp-server",
			Addr: "0.0.0.0:20035", Allow: []string{"10.10.50.202", "127.0.0.1"}, Driver: "raw-capture", Enabled: &disableUDP},
		{Name: "mythic-18-tcp", Device: "mythic", Transport: "tcp-server",
			Addr: "0.0.0.0:8002", Allow: []string{"10.10.50.203", "127.0.0.1"}, Driver: "mythic-c2"},
	}}
	return EnsurePilotListeners(cfg)
}

// ApplyDeviceDefaults fills empty optional fields from device/transport rules (§3.2).
func ApplyDeviceDefaults(l ListenerConfig) ListenerConfig {
	dev := strings.ToLower(l.Device)
	tr := strings.ToLower(l.Transport)
	if l.MaxFrameBytes <= 0 {
		l.MaxFrameBytes = 262144
	}
	if l.ConnIdleSec <= 0 {
		l.ConnIdleSec = 60
	}
	if l.IdleMs <= 0 {
		if (dev == "finecare" && tr == "tcp-server") || l.Framer == "bare-hl7" {
			l.IdleMs = 1500
		} else {
			l.IdleMs = 5000
		}
	}
	if l.Framer == "" {
		switch {
		case dev == "mindray" && tr == "tcp-server":
			l.Framer = "mllp"
		case dev == "finecare" && tr == "tcp-server":
			l.Framer = "autodetect"
		case dev == "mythic" && tr == "tcp-server":
			l.Framer = "mythic-c2"
		case tr == "udp-server":
			l.Framer = "raw"
		default:
			l.Framer = "autodetect"
		}
	}
	// Pilot: Mythic capture uses dedicated C2 framer even if older yaml said autodetect.
	if dev == "mythic" && tr == "tcp-server" && (l.Framer == "autodetect" || l.Framer == "raw") {
		l.Framer = "mythic-c2"
	}
	// ack: "" means apply device default; "AA" legacy = hl7; "none" disables
	ack := l.Ack
	if ack == "" {
		switch {
		case dev == "mindray" && tr == "tcp-server":
			ack = "hl7"
		case dev == "finecare" && tr == "tcp-server":
			ack = "hl7"
		case dev == "mythic" && tr == "tcp-server":
			ack = "mythic"
		default:
			ack = "none"
		}
	}
	if strings.EqualFold(ack, "AA") {
		ack = "hl7"
	}
	l.Ack = ack
	if l.AckFraming == "" && l.Ack == "hl7" {
		if dev == "finecare" {
			l.AckFraming = "none"
		} else {
			l.AckFraming = "mllp"
		}
	}
	if l.Encoding == "" {
		if dev == "mindray" {
			l.Encoding = "latin1"
		} else {
			l.Encoding = "utf-8"
		}
	}
	if l.Driver == "" {
		switch {
		case l.Framer == "mythic-c2" || dev == "mythic":
			l.Driver = "mythic-c2"
		case l.Framer == "mllp" || l.Framer == "bare-hl7" || (dev == "finecare" && tr == "tcp-server"):
			l.Driver = "hl7-generic"
		default:
			l.Driver = "raw-capture"
		}
	}
	return l
}

func ListenerEnabled(l ListenerConfig) bool {
	if l.Enabled != nil {
		return *l.Enabled
	}
	return !strings.EqualFold(l.Transport, "udp-server")
}

// MigrateUDPListeners disables Finecare UDP listeners that never received traffic.
func MigrateUDPListeners(cfg Config, packetMetas []PacketMeta) (Config, bool) {
	hadTraffic := map[string]bool{}
	for _, m := range packetMetas {
		if m.Listener != "" {
			hadTraffic[m.Listener] = true
		}
	}
	changed := false
	for i := range cfg.Listeners {
		l := &cfg.Listeners[i]
		if !strings.EqualFold(l.Transport, "udp-server") {
			continue
		}
		if l.Enabled != nil {
			continue
		}
		dis := hadTraffic[l.Name]
		l.Enabled = &dis
		if !dis {
			changed = true
		}
	}
	return cfg, changed
}

func LoadConfig(path string) (Config, error) {
	b, err := os.ReadFile(path)
	if err != nil {
		return Config{}, err
	}
	var c Config
	if err := yaml.Unmarshal(b, &c); err != nil {
		return Config{}, err
	}
	if len(c.Listeners) == 0 {
		return Config{}, fmt.Errorf("capture.yaml: no listeners")
	}
	c = EnsurePilotListeners(c)
	for i := range c.Listeners {
		l := &c.Listeners[i]
		if l.Enabled == nil && strings.EqualFold(l.Transport, "udp-server") {
			off := false
			l.Enabled = &off
		}
	}
	return c, nil
}

func EnsurePilotListeners(c Config) Config {
	hasMythic := false
	for i, l := range c.Listeners {
		c.Listeners[i] = ApplyDeviceDefaults(l)
		if l.Name == "mythic-18-tcp" || (l.Device == "mythic" && strings.HasSuffix(l.Addr, ":8002")) {
			hasMythic = true
		}
	}
	if !hasMythic {
		c.Listeners = append(c.Listeners, Mythic18TCP())
	}
	for _, l := range c.Listeners {
		slog.Info("listener",
			"name", l.Name, "device", l.Device, "transport", l.Transport, "addr", l.Addr,
			"framer", l.Framer, "ack", l.Ack, "ackFraming", l.AckFraming,
			"encoding", l.Encoding, "idleMs", l.IdleMs, "maxFrameBytes", l.MaxFrameBytes,
			"connIdleSec", l.ConnIdleSec, "driver", l.Driver)
	}
	return c
}
