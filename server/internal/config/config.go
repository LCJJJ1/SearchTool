package config

import (
	"os"
	"strconv"

	"github.com/joho/godotenv"
)

type Config struct {
	Port            string
	DeepSeekBaseKey string
	DeepSeekBaseURL string
	DeepSeekModel   string
	AccessToken     string
	RateLimitPerMin int
}

func Load() *Config {
	_ = godotenv.Load(".env")

	return &Config{
		Port:            getEnv("PORT", "8080"),
		DeepSeekBaseKey: getEnv("DEEP_SEEK_BASE_KEY", ""),
		DeepSeekBaseURL: getEnv("DEEPSEEK_BASE_URL", "https://api.deepseek.com"),
		DeepSeekModel:   getEnv("DEEPSEEK_MODEL", "deepseek-chat"),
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
