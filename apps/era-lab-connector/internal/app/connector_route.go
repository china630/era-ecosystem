package app

// boardRouteReason is a match hint. The result still goes to the server buffer
// and the patient board. It is not an operator hold.
func boardRouteReason(reason string) bool {
	switch reason {
	case "ok", "not_collected", "no_matching_service", "no_patient_orders", "ambiguous_order":
		return true
	default:
		return false
	}
}

// operatorUnmatchedReason is something the operator must fix in the connector
// before the result can be placed on a patient.
func operatorUnmatchedReason(reason string) bool {
	switch reason {
	case "no_id", "bad_id", "bad_format", "no_codes", "rejected_code", "unknown_test", "crc_bad":
		return true
	default:
		return false
	}
}

// movedToBoardReasons are historical unmatched rows that now belong on the board.
func movedToBoardReasons() []string {
	return []string{"not_collected", "no_matching_service", "no_patient_orders", "ambiguous_order"}
}
