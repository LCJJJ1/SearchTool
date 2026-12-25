package main

import (
	"github.com/LCJJJ1/searchertool-server/internal/api"
	"github.com/LCJJJ1/searchertool-server/internal/config"
	"log/slog"
	"net/http"
	"time"
)

func main() {
	cfg := config.Load()

	slog.Info("starting server",
		"port", cfg.Port,
		"model", cfg.DeepSeekModel,
	)

	srv := &http.Server{
		Addr:              ":" + cfg.Port,
		Handler:           api.NewRouter(cfg.RateLimitPerMin),
		ReadHeaderTimeout: 5 * time.Second,
	}

	if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
		slog.Error("server closed", "err", err)
	}
}
