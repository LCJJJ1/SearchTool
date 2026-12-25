package api

import (
	"net/http"

	"github.com/gin-gonic/gin"
)

func writeError(c *gin.Context, status int, msg string) {
	c.JSON(status, gin.H{"error": msg})
}

func abortWithError(c *context, status int, msg string) {
	c.AbortWithStatusJSON(status, gin.H{"error": msg})
}
