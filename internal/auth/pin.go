package auth

import (
	"crypto/rand"
	"crypto/subtle"
	"encoding/base64"
	"errors"
	"fmt"
	"strings"

	"golang.org/x/crypto/argon2"
)

// Parametrar för argon2id enligt OWASP:s rekommendation (19 MiB, 2 varv, 1 tråd).
const (
	argonMemory  = 19 * 1024
	argonTime    = 2
	argonThreads = 1
	argonKeyLen  = 32
	argonSaltLen = 16
)

// ValidPIN säger om pin är exakt fyra siffror.
func ValidPIN(pin string) bool {
	if len(pin) != 4 {
		return false
	}
	for i := 0; i < 4; i++ {
		if pin[i] < '0' || pin[i] > '9' {
			return false
		}
	}
	return true
}

// HashPIN hashar en PIN med argon2id och returnerar den i PHC-format:
// $argon2id$v=19$m=19456,t=2,p=1$<salt>$<hash>
func HashPIN(pin string) string {
	salt := make([]byte, argonSaltLen)
	_, _ = rand.Read(salt)
	key := argon2.IDKey([]byte(pin), salt, argonTime, argonMemory, argonThreads, argonKeyLen)
	return fmt.Sprintf("$argon2id$v=%d$m=%d,t=%d,p=%d$%s$%s",
		argon2.Version, argonMemory, argonTime, argonThreads,
		base64.RawStdEncoding.EncodeToString(salt),
		base64.RawStdEncoding.EncodeToString(key))
}

// dummyHash används när deltagaren inte finns, så att svarstiden blir densamma.
var dummyHash = HashPIN("0000")

// VerifyPIN kontrollerar pin mot en hash från HashPIN. En tom hash jämförs mot
// en dummy så att det tar lika lång tid som en riktig kontroll, och ger alltid false.
func VerifyPIN(pin, encoded string) bool {
	known := encoded != ""
	if !known {
		encoded = dummyHash
	}
	ok, err := verify(pin, encoded)
	return known && err == nil && ok
}

func verify(pin, encoded string) (bool, error) {
	parts := strings.Split(encoded, "$")
	if len(parts) != 6 || parts[1] != "argon2id" {
		return false, errors.New("okänt hashformat")
	}
	var version int
	if _, err := fmt.Sscanf(parts[2], "v=%d", &version); err != nil || version != argon2.Version {
		return false, errors.New("fel argon2-version")
	}
	var mem uint32
	var t uint32
	var p uint8
	if _, err := fmt.Sscanf(parts[3], "m=%d,t=%d,p=%d", &mem, &t, &p); err != nil {
		return false, err
	}
	if mem > 256*1024 || t > 10 || p == 0 || p > 8 {
		return false, errors.New("orimliga parametrar")
	}
	salt, err := base64.RawStdEncoding.DecodeString(parts[4])
	if err != nil {
		return false, err
	}
	want, err := base64.RawStdEncoding.DecodeString(parts[5])
	if err != nil || len(want) == 0 {
		return false, errors.New("trasig hash")
	}
	got := argon2.IDKey([]byte(pin), salt, t, mem, p, uint32(len(want)))
	return subtle.ConstantTimeCompare(got, want) == 1, nil
}
