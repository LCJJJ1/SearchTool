package cache

import (
	"container/list"
	"context"
	"sync"
	"time"
)

// memoryCache 是单机内存 LRU 缓存，带 TTL 过期，并发安全。
type memoryCache struct {
	mu    sync.Mutex
	max   int
	items map[string]*list.Element
	lru   *list.List
}

type entry struct {
	key       string
	value     []byte
	expiresAt time.Time
}

// NewMemory 创建内存缓存；maxItems 为最大条目数，超出按 LRU 淘汰。
func NewMemory(maxItems int) Cache {
	return &memoryCache{
		max:   maxItems,
		items: make(map[string]*list.Element),
		lru:   list.New(),
	}
}

func (m *memoryCache) Get(_ context.Context, key string) ([]byte, bool) {
	m.mu.Lock()
	defer m.mu.Unlock()

	el, ok := m.items[key]
	if !ok {
		return nil, false
	}
	e := el.Value.(*entry)
	if time.Now().After(e.expiresAt) {
		m.removeElement(el)
		return nil, false
	}
	m.lru.MoveToFront(el)
	return e.value, true
}

func (m *memoryCache) Set(_ context.Context, key string, value []byte, ttl time.Duration) error {
	m.mu.Lock()
	defer m.mu.Unlock()

	now := time.Now()
	if el, ok := m.items[key]; ok {
		e := el.Value.(*entry)
		e.value = value
		e.expiresAt = now.Add(ttl)
		m.lru.MoveToFront(el)
		return nil
	}

	el := m.lru.PushFront(&entry{key: key, value: value, expiresAt: now.Add(ttl)})
	m.items[key] = el

	if m.lru.Len() > m.max {
		m.removeElement(m.lru.Back())
	}
	return nil
}

func (m *memoryCache) removeElement(el *list.Element) {
	m.lru.Remove(el)
	delete(m.items, el.Value.(*entry).key)
}
