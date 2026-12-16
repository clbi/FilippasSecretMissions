// Package sse är realtidshubben: en Hub tar emot händelser per spel och skickar
// dem som Server-Sent Events till alla anslutna klienter i spelet.
//
// Hubben skickar bara det den får. Den som publicerar ansvarar för att data
// aldrig innehåller hemligheter (ADR 0003).
package sse

import (
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"sync"
	"time"

	"github.com/google/uuid"
)

// Event är en färdigserialiserad händelse.
type Event struct {
	Name string
	Data []byte
}

// Gränser för att en enskild klient eller ett spel inte ska kunna äta upp servern.
const (
	DefaultMaxPerGame = 64
	DefaultMaxTotal   = 2000
	bufferSize        = 16
)

// ErrTooMany returneras när ett spel eller hela servern har för många anslutningar.
var ErrTooMany = errors.New("för många anslutningar")

type client struct {
	ch chan Event
}

// Hub implementerar api.Broker.
type Hub struct {
	MaxPerGame int
	MaxTotal   int
	// Heartbeat är hur ofta en kommentar skickas så att proxyer håller anslutningen öppen.
	Heartbeat time.Duration

	mu    sync.Mutex
	games map[uuid.UUID]map[*client]struct{}
	total int
}

// NewHub skapar en tom hubb.
func NewHub() *Hub {
	return &Hub{
		MaxPerGame: DefaultMaxPerGame,
		MaxTotal:   DefaultMaxTotal,
		Heartbeat:  25 * time.Second,
		games:      map[uuid.UUID]map[*client]struct{}{},
	}
}

// Publish skickar en händelse till alla klienter i spelet. Den blockerar aldrig:
// en klient som inte hinner med tappar händelsen (klienten hämtar läget igen
// via REST när den kopplar upp sig på nytt).
func (h *Hub) Publish(gameID uuid.UUID, event string, data any) {
	b, err := json.Marshal(data)
	if err != nil {
		slog.Error("sse: kunde inte serialisera", "event", event, "err", err)
		return
	}
	ev := Event{Name: event, Data: b}
	h.mu.Lock()
	defer h.mu.Unlock()
	for c := range h.games[gameID] {
		select {
		case c.ch <- ev:
		default:
		}
	}
}

// Subscribe registrerar en klient för spelet. Anropa cancel när klienten går.
func (h *Hub) Subscribe(gameID uuid.UUID) (<-chan Event, func(), error) {
	h.mu.Lock()
	defer h.mu.Unlock()
	subs := h.games[gameID]
	if h.total >= h.MaxTotal || len(subs) >= h.MaxPerGame {
		return nil, nil, ErrTooMany
	}
	if subs == nil {
		subs = map[*client]struct{}{}
		h.games[gameID] = subs
	}
	c := &client{ch: make(chan Event, bufferSize)}
	subs[c] = struct{}{}
	h.total++
	var once sync.Once
	cancel := func() {
		once.Do(func() {
			h.mu.Lock()
			defer h.mu.Unlock()
			delete(subs, c)
			h.total--
			if len(subs) == 0 {
				delete(h.games, gameID)
			}
		})
	}
	return c.ch, cancel, nil
}

// Count returnerar antalet anslutna klienter i ett spel.
func (h *Hub) Count(gameID uuid.UUID) int {
	h.mu.Lock()
	defer h.mu.Unlock()
	return len(h.games[gameID])
}

// Serve strömmar händelser för spelet till w tills klienten kopplar ner.
// initial skickas först (t.ex. aktuell fas), så att klienten alltid har ett läge.
func (h *Hub) Serve(w http.ResponseWriter, r *http.Request, gameID uuid.UUID, initial ...Event) error {
	ch, cancel, err := h.Subscribe(gameID)
	if err != nil {
		return err
	}
	defer cancel()

	rc := http.NewResponseController(w)
	hd := w.Header()
	hd.Set("Content-Type", "text/event-stream; charset=utf-8")
	hd.Set("Cache-Control", "no-store")
	hd.Set("Connection", "keep-alive")
	hd.Set("X-Accel-Buffering", "no")
	w.WriteHeader(http.StatusOK)
	// Be klienten vänta 3 s innan den kopplar upp sig igen.
	if _, err := fmt.Fprint(w, "retry: 3000\n\n"); err != nil {
		return nil
	}
	for _, ev := range initial {
		if writeEvent(w, ev) != nil {
			return nil
		}
	}
	if rc.Flush() != nil {
		return nil
	}

	beat := time.NewTicker(h.Heartbeat)
	defer beat.Stop()
	for {
		select {
		case <-r.Context().Done():
			return nil
		case ev := <-ch:
			if writeEvent(w, ev) != nil || rc.Flush() != nil {
				return nil
			}
		case <-beat.C:
			if _, err := fmt.Fprint(w, ": ping\n\n"); err != nil || rc.Flush() != nil {
				return nil
			}
		}
	}
}

// NewEvent serialiserar data till en händelse.
func NewEvent(name string, data any) (Event, error) {
	b, err := json.Marshal(data)
	return Event{Name: name, Data: b}, err
}

func writeEvent(w http.ResponseWriter, ev Event) error {
	// json.Marshal ger aldrig radbrytningar, så data får plats på en rad.
	_, err := fmt.Fprintf(w, "event: %s\ndata: %s\n\n", ev.Name, ev.Data)
	return err
}
