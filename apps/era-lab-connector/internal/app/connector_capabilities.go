package app

import (
	"encoding/json"

	"era/lab-connector/internal/core/configcache"
)

func (s *ConnectorService) eraCapabilities() []string {
	snap, err := configcache.Load(s.dataRoot)
	if err != nil || len(snap.Raw) == 0 {
		return nil
	}
	var root struct {
		Capabilities []string `json:"capabilities"`
	}
	if json.Unmarshal(snap.Raw, &root) != nil {
		return nil
	}
	return root.Capabilities
}

func (s *ConnectorService) connectorHasRawResults() bool {
	for _, c := range s.eraCapabilities() {
		if c == "raw-results" || c == "buffer.labRawResult" {
			return true
		}
	}
	return false
}

func (s *ConnectorService) connectorHasMatchLabOrderID() bool {
	for _, c := range s.eraCapabilities() {
		if c == "match.labOrderId" || c == "match.labOrderID" {
			return true
		}
	}
	return false
}
