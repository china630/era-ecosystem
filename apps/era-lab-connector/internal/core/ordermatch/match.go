package ordermatch

import (
	"fmt"
	"sort"
	"strings"
	"time"

	"era/lab-connector/internal/core/codemap"
	"era/lab-connector/internal/core/patientid"
)

type CandidateOrder struct {
	ID           string
	RefCode      string
	Status       string
	UpdatedAt    time.Time
	CollectedAt  time.Time
	CreatedAt    time.Time
	ServiceCodes []string // panel / diagnosticService.code on order items
	AnalyteCodes []string // optional finer codes when API includes analytes
}

type Decision struct {
	OrderID string
	Reason  string // ok | no_patient_orders | not_collected | no_matching_service | ambiguous_order | bad_id
}

// MatchPatientID picks a lab order for device patient id using codeMap-resolved services/analytes.
// deviceCodes are raw instrument codes (WBC, HGB, …). Pass res=nil for direct code overlap fallback.
func MatchPatientID(rawID string, orders []CandidateOrder, deviceCodes []string, res *codemap.Table) Decision {
	canon, st := patientid.Normalize(rawID)
	if st != patientid.OK {
		return Decision{Reason: "bad_id"}
	}
	want := "P-" + canon

	var forPatient []CandidateOrder
	for _, o := range orders {
		if strings.EqualFold(o.RefCode, want) {
			forPatient = append(forPatient, o)
		}
	}
	if len(forPatient) == 0 {
		return Decision{Reason: "no_patient_orders"}
	}

	var pool []CandidateOrder
	hasOrderedOnly := false
	for _, o := range forPatient {
		switch o.Status {
		case "COLLECTED", "IN_PROGRESS", "RESULT_READY":
			pool = append(pool, o)
		case "ORDERED":
			hasOrderedOnly = true
		}
	}
	if len(pool) == 0 {
		if hasOrderedOnly {
			return Decision{Reason: "not_collected"}
		}
		return Decision{Reason: "no_patient_orders"}
	}

	dev := matchKeys(deviceCodes, res)
	if len(dev) == 0 {
		// Instrument sent no recognizable codes — still try latest collected order.
		return pickSingle(pool, dev)
	}

	var scored []CandidateOrder
	for _, o := range pool {
		if overlap(dev, orderKeys(o)) >= 1 {
			scored = append(scored, o)
		}
	}
	if len(scored) == 0 {
		return Decision{Reason: "no_matching_service"}
	}
	return pickSingle(scored, dev)
}

func pickSingle(scored []CandidateOrder, dev map[string]struct{}) Decision {
	sort.Slice(scored, func(i, j int) bool {
		ti := orderTime(scored[i])
		tj := orderTime(scored[j])
		return ti.After(tj)
	})
	if len(scored) > 1 {
		top := scored[0]
		equals := 1
		for i := 1; i < len(scored); i++ {
			if orderTime(scored[i]).Equal(orderTime(top)) &&
				overlap(dev, orderKeys(scored[i])) == overlap(dev, orderKeys(top)) {
				equals++
			}
		}
		if equals > 1 {
			return Decision{Reason: "ambiguous_order"}
		}
	}
	return Decision{OrderID: scored[0].ID, Reason: "ok"}
}

func orderTime(o CandidateOrder) time.Time {
	if !o.CollectedAt.IsZero() {
		return o.CollectedAt
	}
	if !o.UpdatedAt.IsZero() {
		return o.UpdatedAt
	}
	return o.CreatedAt
}

func matchKeys(deviceCodes []string, res *codemap.Table) map[string]struct{} {
	if res != nil {
		return res.MatchKeys(deviceCodes)
	}
	return setOf(deviceCodes)
}

func orderKeys(o CandidateOrder) map[string]struct{} {
	m := make(map[string]struct{})
	for _, c := range append(append([]string{}, o.ServiceCodes...), o.AnalyteCodes...) {
		c = strings.TrimSpace(c)
		if c != "" {
			m[strings.ToUpper(c)] = struct{}{}
		}
	}
	return m
}

func DisplayP(canon string) string {
	return fmt.Sprintf("P-%s", canon)
}

func setOf(xs []string) map[string]struct{} {
	m := make(map[string]struct{}, len(xs))
	for _, x := range xs {
		m[strings.ToUpper(strings.TrimSpace(x))] = struct{}{}
	}
	return m
}

func overlap(dev map[string]struct{}, order map[string]struct{}) int {
	n := 0
	for a := range order {
		if _, ok := dev[a]; ok {
			n++
		}
	}
	return n
}
