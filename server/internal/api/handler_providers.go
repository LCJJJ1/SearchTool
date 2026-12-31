package api

import "github.com/gin-gonic/gin"

// HandlerProviders 返回可选 LLM 厂商列表（不含 Key）。
func HandlerProviders(c *gin.Context) {
	if Registry == nil {
		writeError(c, 500, "LLM registry not initialized")
		return
	}
	c.JSON(200, gin.H{"providers": Registry.List()})
}
