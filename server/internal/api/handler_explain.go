package api

import (
	"net/http" // ← 必须有，解决 "未解析的引用 http"
	"strings"

	"github.com/gin-gonic/gin"

	"github.com/LCJJJ1/searchertool-server/internal/model"
)

func HandlerExplain(c *gin.Context) {
	var req model.ExplainRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		writeError(c, http.StatusBadRequest, "invalid JSON")
		return
	}

	req.Text = strings.TrimSpace(req.Text)
	if req.Text == "" {
		writeError(c, http.StatusBadRequest, "text is required")
		return
	}

	resp := model.ExplainResponse{
		Cache:  false,
		Source: "llm",
		Data: model.ExplainData{
			Term:         req.Text,
			DefinitionZh: "【占位】" + req.Text + " 的中文释义",
			DefinitionEn: "[placeholder] English definition for " + req.Text,
			Domain:       []string{"计算机科学", "机器学习"},
			Example:      "This is a placeholder example.",
			Related:      []string{"related-1", "related-2"},
		},
		LatencyMs: 0,
	}
	c.JSON(http.StatusOK, resp)
}
