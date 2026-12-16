package auth

import (
	"sync"
	"time"
)

// Limiter räknar händelser per nyckel inom ett glidande fönster, t.ex. misslyckade
// inloggningar per spel och IP. Den lever i minnet; appen körs som en enda instans.
type Limiter struct {
	max    int
	window time.Duration
	now    func() time.Time

	mu     sync.Mutex
	hits   map[string][]time.Time
	lastGC time.Time
}

// NewLimiter tillåter max händelser per nyckel inom window.
func NewLimiter(max int, window time.Duration) *Limiter {
	return &Limiter{max: max, window: window, now: time.Now, hits: map[string][]time.Time{}}
}

// SetClock byter klocka (för tester).
func (l *Limiter) SetClock(now func() time.Time) { l.now = now }

// Blocked säger om nyckeln har nått gränsen.
func (l *Limiter) Blocked(key string) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	return len(l.prune(key)) >= l.max
}

// Add räknar en händelse för nyckeln.
func (l *Limiter) Add(key string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	l.hits[key] = append(l.prune(key), l.now())
	l.gc()
}

// Allow räknar en händelse och säger om den fick plats inom gränsen.
func (l *Limiter) Allow(key string) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	h := l.prune(key)
	if len(h) >= l.max {
		return false
	}
	l.hits[key] = append(h, l.now())
	l.gc()
	return true
}

// Reset glömmer nyckeln, t.ex. efter en lyckad inloggning.
func (l *Limiter) Reset(key string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	delete(l.hits, key)
}

func (l *Limiter) prune(key string) []time.Time {
	h := l.hits[key]
	cutoff := l.now().Add(-l.window)
	i := 0
	for i < len(h) && !h[i].After(cutoff) {
		i++
	}
	h = h[i:]
	if len(h) == 0 {
		delete(l.hits, key)
		return nil
	}
	l.hits[key] = h
	return h
}

// gc rensar gamla nycklar då och då så att minnet inte växer.
func (l *Limiter) gc() {
	now := l.now()
	if now.Sub(l.lastGC) < l.window {
		return
	}
	l.lastGC = now
	for k := range l.hits {
		l.prune(k)
	}
}
