package capture

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"era/lab-connector/internal/core/store"
)

type OperatorNotes struct {
	SampleID    string `json:"sampleId"`
	PatientID   string `json:"patientId"`
	TestName    string `json:"testName"`
	ScreenValue string `json:"screenValue"`
	Comment     string `json:"comment"`
}

type PacketMeta struct {
	ID             string        `json:"id"`
	Listener       string        `json:"listener"`
	Device         string        `json:"device"`
	Transport      string        `json:"transport"`
	RemoteIP       string        `json:"remoteIp"`
	RemotePort     int           `json:"remotePort,omitempty"`
	Size           int           `json:"size"`
	Protocol       string        `json:"protocol"`
	ReceivedAt     string        `json:"receivedAt"`
	Notes          OperatorNotes `json:"notes"`
	Complete       bool          `json:"complete"`
	FrameEnd       string        `json:"frameEnd,omitempty"`
	Wrapped        bool          `json:"wrapped,omitempty"`
	Encoding       string        `json:"encoding,omitempty"`
	ConnID         string        `json:"connId,omitempty"`
	Reads          int           `json:"reads,omitempty"`
	PeerClosed     bool          `json:"peerClosed,omitempty"`
	AckSent        bool          `json:"ackSent,omitempty"`
	AckKind        string        `json:"ackKind,omitempty"`
	AckFraming     string        `json:"ackFraming,omitempty"`
	AckBytes       int           `json:"ackBytes,omitempty"`
	AckError       string        `json:"ackError,omitempty"`
	Dup            bool          `json:"dup,omitempty"`
	DupOf          string        `json:"dupOf,omitempty"`
	DupKey         string        `json:"dupKey,omitempty"`
	CRC            string        `json:"crc,omitempty"`
	CRCDetail      string        `json:"crcDetail,omitempty"`
	DeviceTime     string        `json:"deviceTime,omitempty"`
	ClockOffsetSec *int64        `json:"clockOffsetSec,omitempty"`
	ClockSuspect   bool          `json:"clockSuspect,omitempty"`
	Truncated      bool          `json:"truncated,omitempty"`
	PatientRaw     string        `json:"patientRaw,omitempty"`
	PatientIDCanon string        `json:"patientId,omitempty"`
	IDStatus       string        `json:"idStatus,omitempty"`
	IDReason       string        `json:"idReason,omitempty"`
	SampleRef      string        `json:"sampleRef,omitempty"`
	// Kind: result|connect|startup|ready|cali|unknown (Mythic frames; empty for other devices).
	Kind     string `json:"kind,omitempty"`
	Reviewed bool   `json:"reviewed,omitempty"`
}

// IsControl reports a device service frame (connect/startup/unknown service kinds).
func (m PacketMeta) IsControl() bool {
	return m.IDReason == ReasonControl || m.Kind == "connect" || m.Kind == "startup"
}

type PacketStore struct {
	mu     sync.RWMutex
	dir    string
	cipher *store.Cipher
	order  []string
	metas  map[string]PacketMeta
}

func NewPacketStore(dir string, cipher *store.Cipher) (*PacketStore, error) {
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return nil, err
	}
	ps := &PacketStore{dir: dir, cipher: cipher, metas: map[string]PacketMeta{}}
	_ = ps.loadIndex()
	return ps, nil
}

func (ps *PacketStore) loadIndex() error {
	entries, err := os.ReadDir(ps.dir)
	if err != nil {
		return err
	}
	for _, e := range entries {
		name := e.Name()
		if !strings.HasSuffix(name, ".meta.json") {
			continue
		}
		b, err := os.ReadFile(filepath.Join(ps.dir, name))
		if err != nil {
			continue
		}
		var m PacketMeta
		if json.Unmarshal(b, &m) != nil || m.ID == "" {
			continue
		}
		ps.metas[m.ID] = m
		ps.order = append(ps.order, m.ID)
	}
	return nil
}

func (ps *PacketStore) AllMetas() []PacketMeta {
	ps.mu.RLock()
	defer ps.mu.RUnlock()
	out := make([]PacketMeta, 0, len(ps.metas))
	for _, m := range ps.metas {
		out = append(out, m)
	}
	return out
}

func (ps *PacketStore) Save(meta PacketMeta, raw []byte) error {
	ps.mu.Lock()
	defer ps.mu.Unlock()
	if meta.ReceivedAt == "" {
		meta.ReceivedAt = time.Now().UTC().Format(time.RFC3339Nano)
	}
	meta.Size = len(raw)
	blob, err := ps.cipher.Encrypt(raw)
	if err != nil {
		return err
	}
	if err := os.WriteFile(filepath.Join(ps.dir, meta.ID+".bin.enc"), blob, 0o600); err != nil {
		return err
	}
	mb, err := json.MarshalIndent(meta, "", "  ")
	if err != nil {
		return err
	}
	if err := os.WriteFile(filepath.Join(ps.dir, meta.ID+".meta.json"), mb, 0o600); err != nil {
		return err
	}
	if _, ok := ps.metas[meta.ID]; !ok {
		ps.order = append(ps.order, meta.ID)
	}
	ps.metas[meta.ID] = meta
	return nil
}

func (ps *PacketStore) SaveAck(id string, ack []byte) error {
	ps.mu.Lock()
	defer ps.mu.Unlock()
	blob, err := ps.cipher.Encrypt(ack)
	if err != nil {
		return err
	}
	return os.WriteFile(filepath.Join(ps.dir, id+".ack.bin.enc"), blob, 0o600)
}

func (ps *PacketStore) ReadAck(id string) ([]byte, error) {
	ps.mu.RLock()
	defer ps.mu.RUnlock()
	blob, err := os.ReadFile(filepath.Join(ps.dir, id+".ack.bin.enc"))
	if err != nil {
		return nil, err
	}
	return ps.cipher.Decrypt(blob)
}

func (ps *PacketStore) List() []PacketMeta {
	ps.mu.RLock()
	defer ps.mu.RUnlock()
	out := make([]PacketMeta, 0, len(ps.order))
	for i := len(ps.order) - 1; i >= 0; i-- {
		if m, ok := ps.metas[ps.order[i]]; ok {
			out = append(out, m)
		}
	}
	return out
}

func (ps *PacketStore) GetMeta(id string) (PacketMeta, bool) {
	ps.mu.RLock()
	defer ps.mu.RUnlock()
	m, ok := ps.metas[id]
	return m, ok
}

func (ps *PacketStore) UpdateMeta(meta PacketMeta) error {
	ps.mu.Lock()
	defer ps.mu.Unlock()
	mb, err := json.MarshalIndent(meta, "", "  ")
	if err != nil {
		return err
	}
	if err := os.WriteFile(filepath.Join(ps.dir, meta.ID+".meta.json"), mb, 0o600); err != nil {
		return err
	}
	ps.metas[meta.ID] = meta
	return nil
}

func (ps *PacketStore) ReadRaw(id string) ([]byte, error) {
	ps.mu.RLock()
	defer ps.mu.RUnlock()
	blob, err := os.ReadFile(filepath.Join(ps.dir, id+".bin.enc"))
	if err != nil {
		return nil, err
	}
	return ps.cipher.Decrypt(blob)
}

func (ps *PacketStore) SaveNotes(id string, notes OperatorNotes) error {
	ps.mu.Lock()
	defer ps.mu.Unlock()
	m, ok := ps.metas[id]
	if !ok {
		return os.ErrNotExist
	}
	m.Notes = notes
	mb, err := json.MarshalIndent(m, "", "  ")
	if err != nil {
		return err
	}
	if err := os.WriteFile(filepath.Join(ps.dir, id+".meta.json"), mb, 0o600); err != nil {
		return err
	}
	ps.metas[id] = m
	return nil
}
