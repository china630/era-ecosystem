package eraapi

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
)

// SignBodyHMAC returns "sha256=<hex>" over raw body only (no timestamp).
// Matches era-clinic lis-crypto.verifyHmacSignature.
func SignBodyHMAC(token string, body []byte) string {
	mac := hmac.New(sha256.New, []byte(token))
	mac.Write(body)
	return "sha256=" + hex.EncodeToString(mac.Sum(nil))
}

// EmptyJSONBody is what the server signs for GET / body-less requests.
var EmptyJSONBody = []byte("{}")
