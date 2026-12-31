package cache

import (
	"context"
	"testing"
	"time"
)

func TestMemoryCacheGetSet(t *testing.T) {
	c := NewMemory(10)
	if err := c.Set(context.Background(), "k", []byte("v"), time.Minute); err != nil {
		t.Fatalf("set: %v", err)
	}
	v, ok := c.Get(context.Background(), "k")
	if !ok || string(v) != "v" {
		t.Fatalf("expected v, got %q ok=%v", v, ok)
	}
}

func TestMemoryCacheMiss(t *testing.T) {
	c := NewMemory(10)
	if _, ok := c.Get(context.Background(), "missing"); ok {
		t.Fatal("expected miss")
	}
}

func TestMemoryCacheExpiry(t *testing.T) {
	c := NewMemory(10)
	// 负 TTL 使条目立即过期，避免依赖 sleep。
	_ = c.Set(context.Background(), "k", []byte("v"), -time.Second)
	if _, ok := c.Get(context.Background(), "k"); ok {
		t.Fatal("expected expired")
	}
}

func TestMemoryCacheLRU(t *testing.T) {
	c := NewMemory(2)
	_ = c.Set(context.Background(), "a", []byte("1"), time.Minute)
	_ = c.Set(context.Background(), "b", []byte("2"), time.Minute)
	_ = c.Set(context.Background(), "c", []byte("3"), time.Minute) // 淘汰最久未用的 a

	if _, ok := c.Get(context.Background(), "a"); ok {
		t.Fatal("expected a to be evicted")
	}
	if _, ok := c.Get(context.Background(), "b"); !ok {
		t.Fatal("expected b to remain")
	}
}

func TestKeyNormalization(t *testing.T) {
	k1 := Key("Attention Mechanism", "zh", "cs")
	k2 := Key("attention mechanism", "zh", "cs")
	if k1 != k2 {
		t.Fatalf("expected same key, got %q vs %q", k1, k2)
	}

	k3 := Key("attention mechanism", "en", "cs")
	if k1 == k3 {
		t.Fatal("expected different key for different target lang")
	}
}
