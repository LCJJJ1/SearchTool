package cache

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"strings"
	"time"
)

// Cache 是缓存抽象，内存实现（memory.go）与未来的 Redis 实现都遵循该接口。
type Cache interface {
	Get(ctx context.Context, key string) ([]byte, bool)
	Set(ctx context.Context, key string, value []byte, ttl time.Duration) error
}

// Key 生成缓存键：sha256(归一化文本 + 目标语言 + 学科)。
// 归一化（小写 + 合并空白）让 "Attention Mechanism" 与 "attention mechanism" 命中同一缓存。
func Key(text, targetLang, domain string) string {
	norm := strings.ToLower(strings.Join(strings.Fields(text), " "))
	sum := sha256.Sum256([]byte(norm + "|" + targetLang + "|" + domain))
	return "explain:" + hex.EncodeToString(sum[:])
}
