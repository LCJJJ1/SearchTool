package main

import (
	"log/slog"
	"net/http"
	"os"
	"time"

	"github.com/LCJJJ1/searchertool-server/internal/api"
	"github.com/LCJJJ1/searchertool-server/internal/config"
	"github.com/LCJJJ1/searchertool-server/internal/llm"
)

func main() {
	cfg := config.Load()

	slog.SetDefault(slog.New(slog.NewTextHandler(os.Stdout, &slog.HandlerOptions{
		Level: parseLogLevel(cfg.LogLevel),
	})))

	api.Registry = llm.NewRegistry(cfg.DeepSeekTimeout)

	slog.Info("starting server",
		"port", cfg.Port,
		"default_model", cfg.DeepSeekModel,
		"deepseek_key_configured", cfg.DeepSeekAPIKey != "",
	)

	srv := &http.Server{
		Addr:              ":" + cfg.Port,
		Handler:           api.NewRouter(cfg.RateLimitPerMin, cfg.CORSAllowOrigin),
		ReadHeaderTimeout: 5 * time.Second,
	}

	if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
		slog.Error("server failed", "err", err)
	}
}

func parseLogLevel(s string) slog.Level {
	switch s {
	case "debug":
		return slog.LevelDebug
	case "warn":
		return slog.LevelWarn
	case "error":
		return slog.LevelError
	default:
		return slog.LevelInfo
	}
}
