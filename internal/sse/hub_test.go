package sse

import (
	"bufio"
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
)

func TestPublishOnlyToGame(t *testing.T) {
	h := NewHub()
	g1, g2 := uuid.New(), uuid.New()
	c1, cancel1, err := h.Subscribe(g1)
	if err != nil {
		t.Fatal(err)
	}
	c2, cancel2, _ := h.Subscribe(g2)
	h.Publish(g1, "phase", map[string]string{"phase": "active"})
	select {
	case ev := <-c1:
		if ev.Name != "phase" || string(ev.Data) != `{"phase":"active"}` {
			t.Fatalf("fel händelse %+v", ev)
		}
	default:
		t.Fatal("ingen händelse")
	}
	select {
	case ev := <-c2:
		t.Fatalf("fel spel fick %+v", ev)
	default:
	}
	cancel1()
	cancel1() // två gånger ska gå bra
	cancel2()
	if h.Count(g1) != 0 || h.total != 0 || len(h.games) != 0 {
		t.Fatal("städade inte")
	}
}

func TestPublishNeverBlocks(t *testing.T) {
	h := NewHub()
	g := uuid.New()
	_, cancel, _ := h.Subscribe(g)
	defer cancel()
	done := make(chan struct{})
	go func() {
		for i := 0; i < bufferSize*4; i++ {
			h.Publish(g, "stats", i)
		}
		close(done)
	}()
	select {
	case <-done:
	case <-time.After(2 * time.Second):
		t.Fatal("Publish blockerade")
	}
}

func TestLimits(t *testing.T) {
	h := NewHub()
	h.MaxPerGame = 2
	h.MaxTotal = 3
	g1, g2 := uuid.New(), uuid.New()
	for i := 0; i < 2; i++ {
		if _, _, err := h.Subscribe(g1); err != nil {
			t.Fatal(err)
		}
	}
	if _, _, err := h.Subscribe(g1); err != ErrTooMany {
		t.Fatal("gränsen per spel fungerar inte")
	}
	if _, _, err := h.Subscribe(g2); err != nil {
		t.Fatal(err)
	}
	if _, _, err := h.Subscribe(g2); err != ErrTooMany {
		t.Fatal("totalgränsen fungerar inte")
	}
}

func TestServe(t *testing.T) {
	h := NewHub()
	g := uuid.New()
	initial, _ := NewEvent("phase", map[string]string{"phase": "lobby"})
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_ = h.Serve(w, r, g, initial)
	}))
	defer srv.Close()

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	req, _ := http.NewRequestWithContext(ctx, "GET", srv.URL, nil)
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	if ct := resp.Header.Get("Content-Type"); !strings.HasPrefix(ct, "text/event-stream") {
		t.Fatalf("Content-Type %q", ct)
	}
	sc := bufio.NewScanner(resp.Body)
	readEvent := func() (string, string) {
		var name, data string
		for sc.Scan() {
			line := sc.Text()
			switch {
			case strings.HasPrefix(line, "event: "):
				name = strings.TrimPrefix(line, "event: ")
			case strings.HasPrefix(line, "data: "):
				data = strings.TrimPrefix(line, "data: ")
			case line == "" && name != "":
				return name, data
			}
		}
		return "", ""
	}
	if n, d := readEvent(); n != "phase" || d != `{"phase":"lobby"}` {
		t.Fatalf("första händelsen %q %q", n, d)
	}
	for h.Count(g) == 0 {
		time.Sleep(time.Millisecond)
	}
	h.Publish(g, "players", map[string]int{"count": 3})
	if n, d := readEvent(); n != "players" || d != `{"count":3}` {
		t.Fatalf("andra händelsen %q %q", n, d)
	}
	cancel()
	deadline := time.Now().Add(2 * time.Second)
	for h.Count(g) != 0 {
		if time.Now().After(deadline) {
			t.Fatal("klienten städades inte bort")
		}
		time.Sleep(5 * time.Millisecond)
	}
}
