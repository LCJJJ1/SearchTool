package api

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestExplain_RequiresText(t *testing.T) {
	r := NewRouter(100)
	req := httptest.NewRequest(http.MethodPost, "/api/v1/explain", strings.NewReader(`{}`))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected 400, got %d", w.Code)
	}
}

func TestExplain_ReturnsPlaceholder(t *testing.T) {
	r := NewRouter(100)
	req := httptest.NewRequest(http.MethodPost, "/api/v1/explain", strings.NewReader(`{"text":"attention mechanism"}`))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", w.Code)
	}
	if !strings.Contains(w.Body.String(), "attention mechanism") {
		t.Fatalf("expected body to contain term, got %s", w.Body.String())
	}
}
