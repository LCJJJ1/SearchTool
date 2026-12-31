package api

import "github.com/gin-gonic/gin"

func NewRouter(rateLimitPerMin int, corsAllowOrigin string) *gin.Engine {
	gin.SetMode(gin.ReleaseMode)

	r := gin.New()
	r.Use(gin.Logger(), gin.Recovery(), CORS(corsAllowOrigin), RateLimit(rateLimitPerMin))

	r.GET("/health", HandlerHealth)

	v1 := r.Group("/api/v1")
	{
		v1.GET("/providers", HandlerProviders)
		v1.POST("/explain", HandlerExplain)
	}
	return r
}
