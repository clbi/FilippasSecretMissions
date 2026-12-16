// Package auth innehåller identitet utan konton (ADR 0002): slumpade tokens,
// spelkoder, PIN-hashning med argon2id, hastighetsbegränsning och Origin-kontroll.
package auth

import (
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
)

// CodeAlphabet är tecknen i en spelkod: A–Z och 2–9 utan förväxlingsbara I, O, 0 och 1.
const CodeAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

// CodeLength är antalet tecken i en spelkod.
const CodeLength = 6

// NewToken returnerar en slumpad 256-bitars token, base64url-kodad utan utfyllnad.
func NewToken() string {
	b := make([]byte, 32)
	_, _ = rand.Read(b) // crypto/rand.Read misslyckas aldrig
	return base64.RawURLEncoding.EncodeToString(b)
}

// HashToken returnerar SHA-256 av token. Bara hashen sparas i databasen.
func HashToken(token string) []byte {
	h := sha256.Sum256([]byte(token))
	return h[:]
}

// TokenMatches jämför token mot en sparad hash i konstant tid.
func TokenMatches(token string, hash []byte) bool {
	return subtle.ConstantTimeCompare(HashToken(token), hash) == 1
}

// NewGameCode returnerar en slumpad spelkod, t.ex. "RYMD7K".
func NewGameCode() string {
	// 32 tecken i alfabetet: de fem lägsta bitarna i varje byte ger jämn fördelning.
	b := make([]byte, CodeLength)
	_, _ = rand.Read(b)
	for i := range b {
		b[i] = CodeAlphabet[b[i]&31]
	}
	return string(b)
}

// ValidGameCode säger om s har formen av en spelkod.
func ValidGameCode(s string) bool {
	if len(s) != CodeLength {
		return false
	}
	for i := 0; i < len(s); i++ {
		if !isCodeChar(s[i]) {
			return false
		}
	}
	return true
}

func isCodeChar(c byte) bool {
	for i := 0; i < len(CodeAlphabet); i++ {
		if CodeAlphabet[i] == c {
			return true
		}
	}
	return false
}
