package hl7generic

// Driver wraps the shared HL7/MLLP pipeline used by Mindray, Human 5D, Atellica HL7, etc.
// Dialect-specific behaviour lives in profile data (kind map, encoding, graphics: ignore).
type Driver struct{}

func (d *Driver) Name() string { return "hl7-generic" }
