package api

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/LCJJJ1/searchertool-server/internal/llm"
)

func TestExplain_RequiresText(t *testing.T) {
	r := NewRouter(100, "*")
	req := httptest.NewRequest(http.MethodPost, "/api/v1/explain", strings.NewReader(`{}`))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)

	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected 400, got %d", w.Code)
	}
}

func TestExplain_ReturnsLLMResponse(t *testing.T) {
	// 用本地 httptest 服务模拟 LLM 厂商，验证 explain 走通并回填 term。
	mock := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"{\"term\":\"attention mechanism\",\"definition_zh\":\"注意力机制\"}"}}]}`))
	}))
	defer mock.Close()

	t.Setenv("DEEPSEEK_BASE_URL", mock.URL)
	t.Setenv("DEEPSEEK_API_KEY", "test-key")

	Registry = llm.NewRegistry(30 * time.Second)
	defer func() { Registry = nil }()

	r := NewRouter(100, "*")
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
