package api

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
)

const maxBody = 16 << 10 // 16 KiB räcker för alla anrop

// writeJSON skriver v som JSON med given status.
func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

// writeError skriver ett fel med svensk text som kan visas för användaren.
func writeError(w http.ResponseWriter, status int, message string) {
	writeJSON(w, status, ErrorDTO{Message: message})
}

// decodeJSON läser en JSON-kropp med storleksgräns och okända fält som fel.
func decodeJSON(w http.ResponseWriter, r *http.Request, v any) error {
	r.Body = http.MaxBytesReader(w, r.Body, maxBody)
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	if err := dec.Decode(v); err != nil {
		return err
	}
	if err := dec.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		return errors.New("bara ett JSON-objekt tillåtet")
	}
	return nil
}

func notImplemented(w http.ResponseWriter, _ *http.Request) {
	writeError(w, http.StatusNotImplemented, "Det här är inte byggt än.")
}
