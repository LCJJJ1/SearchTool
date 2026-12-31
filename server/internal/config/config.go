package config

import (
	"os"
	"strconv"
	"time"

	"github.com/joho/godotenv"
)

// Config 汇总所有环境变量配置。字段与 server/.env.example 一一对应。
type Config struct {
	// HTTP 服务
	Port            string
	LogLevel        string
	CORSAllowOrigin string

	// DeepSeek
	DeepSeekAPIKey  string
	DeepSeekBaseURL string
	DeepSeekModel   string
	DeepSeekTimeout time.Duration

	// 缓存（Phase 5 使用）
	CacheTTL      time.Duration
	CacheMaxItems int

	// 安全
	AccessToken     string
	RateLimitPerMin int
}

func Load() *Config {
	_ = godotenv.Load(".env")

	return &Config{
		Port:            getEnv("PORT", "8080"),
		LogLevel:        getEnv("LOG_LEVEL", "info"),
		CORSAllowOrigin: getEnv("CORS_ALLOW_ORIGINS", "*"),

		DeepSeekAPIKey:  getEnv("DEEPSEEK_API_KEY", ""),
		DeepSeekBaseURL: getEnv("DEEPSEEK_BASE_URL", "https://api.deepseek.com"),
		DeepSeekModel:   getEnv("DEEPSEEK_MODEL", "deepseek-chat"),
		DeepSeekTimeout: getEnvDuration("DEEPSEEK_TIMEOUT", 20*time.Second),

		CacheTTL:      getEnvDuration("CACHE_TTL", 168*time.Hour),
		CacheMaxItems: getEnvInt("CACHE_MAX_ITEMS", 10000),

		AccessToken:     getEnv("ACCESS_TOKEN", ""),
		RateLimitPerMin: getEnvInt("RATE_LIMIT_PER_MIN", 30),
	}
}

func getEnv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func getEnvInt(key string, fallback int) int {
	if v := os.Getenv(key); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			return n
		}
	}
	return fallback
}

func getEnvDuration(key string, fallback time.Duration) time.Duration {
	if v := os.Getenv(key); v != "" {
		if d, err := time.ParseDuration(v); err == nil {
			return d
		}
	}
	return fallback
}
