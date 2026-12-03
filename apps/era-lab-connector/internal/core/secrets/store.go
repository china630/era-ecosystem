package secrets

import (
	"encoding/json"
	"os"
	"path/filepath"
	"time"

	"era/lab-connector/internal/core/crypto"
)

const entropyLabel = "EraLabConnector/v1"

type Session struct {
	JWT         string    `json:"jwt"`
	UserID      string    `json:"userId"`
	Login       string    `json:"login"`
	Name        string    `json:"fullName"`
	Role        string    `json:"role"`
	OrgID       string    `json:"organizationId"`
	OrgName     string    `json:"organizationName,omitempty"`
	OrgNo       string    `json:"orgNo"`
	Permissions []string  `json:"permissions,omitempty"`
	Exp         time.Time `json:"exp"`
}

type Connector struct {
	ConnectorID  string `json:"connectorId"`
	Token        string `json:"token"`
	OrgID        string `json:"organizationId"`
	LabName      string `json:"labName"`
	Status       string `json:"status,omitempty"`
	StatusReason string `json:"statusReason,omitempty"`
	Hostname     string `json:"hostname,omitempty"`
}

type Store struct {
	Dir string
}

func NewStore(dataRoot string) *Store {
	return &Store{Dir: filepath.Join(dataRoot, "secrets")}
}

func (s *Store) sessionPath() string   { return filepath.Join(s.Dir, "session.bin") }
func (s *Store) connectorPath() string { return filepath.Join(s.Dir, "connector.bin") }

func seal(v any) ([]byte, error) {
	plain, err := json.Marshal(v)
	if err != nil {
		return nil, err
	}
	// Prefix entropy label then DPAPI (Windows) / passthrough (stub).
	payload := append([]byte(entropyLabel+"\n"), plain...)
	return crypto.ProtectCurrentUser(payload)
}

func unseal(blob []byte, dest any) error {
	plain, err := crypto.UnprotectCurrentUser(blob)
	if err != nil {
		return err
	}
	const prefix = entropyLabel + "\n"
	if len(plain) >= len(prefix) && string(plain[:len(prefix)]) == prefix {
		plain = plain[len(prefix):]
	}
	return json.Unmarshal(plain, dest)
}

func (s *Store) SaveSession(sess Session) error {
	if err := os.MkdirAll(s.Dir, 0o700); err != nil {
		return err
	}
	b, err := seal(sess)
	if err != nil {
		return err
	}
	return os.WriteFile(s.sessionPath(), b, 0o600)
}

func (s *Store) LoadSession() (Session, error) {
	var out Session
	b, err := os.ReadFile(s.sessionPath())
	if err != nil {
		return out, err
	}
	err = unseal(b, &out)
	return out, err
}

func (s *Store) ClearSession() error {
	_ = os.Remove(s.sessionPath())
	return nil
}

func (s *Store) SaveConnector(c Connector) error {
	if err := os.MkdirAll(s.Dir, 0o700); err != nil {
		return err
	}
	b, err := seal(c)
	if err != nil {
		return err
	}
	return os.WriteFile(s.connectorPath(), b, 0o600)
}

func (s *Store) LoadConnector() (Connector, error) {
	var out Connector
	b, err := os.ReadFile(s.connectorPath())
	if err != nil {
		return out, err
	}
	err = unseal(b, &out)
	return out, err
}

func (s *Store) ClearConnector() error {
	_ = os.Remove(s.connectorPath())
	return nil
}
