package api

import (
	"encoding/json"
	"fmt"
	"github.com/LCJJJ1/searchertool-server/internal/llm"
	"github.com/LCJJJ1/searchertool-server/internal/prompt"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/LCJJJ1/searchertool-server/internal/model"
)

// Registry 由 main 注入，按请求的 provider/model 动态构建客户端。
var Registry *llm.Registry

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

	if Registry == nil {
		writeError(c, http.StatusInternalServerError, "LLM registry not initialized")
		return
	}

	provider := req.Provider
	if provider == "" {
		provider = "deepseek"
	}
	client, err := Registry.Client(provider, req.Model)
	if err != nil {
		writeError(c, http.StatusBadRequest, err.Error())
		return
	}

	// 是否流式？query: ?stream=1 或 header Accept: text/event-stream
	stream := c.Query("stream") == "1" || strings.Contains(c.GetHeader("Accept"), "text/event-stream")

	msgs := prompt.BuildMessages(req)

	if !stream {
		handleNonStream(c, client, msgs)
		return
	}

	handleStream(c, client, msgs)
}

func handleNonStream(c *gin.Context, client *llm.Client, msgs []prompt.Message) {
	start := time.Now()
	ctx := c.Request.Context()
	content, err := client.Chat(ctx, msgs)
	if err != nil {
		writeError(c, http.StatusBadGateway, "Chat")
		return
	}
	parsed := parseExplanation(content)

	resp := model.ExplainResponse{
		Cache:     false,
		Source:    "llm",
		Data:      parsed,
		LatencyMs: time.Since(start).Milliseconds(),
	}
	c.JSON(200, resp)
}

func handleStream(c *gin.Context, client *llm.Client, msgs []prompt.Message) {
	c.Writer.Header().Set("Content-Type", "text/event-stream")
	c.Writer.Header().Set("Cache-Control", "no-cache")
	c.Writer.Header().Set("Connection", "keep-alive")
	c.Writer.Header().Set("X-Accel-Buffering", "no")

	//先发一个meta事件
	fmt.Fprintf(c.Writer, "event: meta\ndata: {\"source\":\"llm\",\"cache\":false}\n\n")
	c.Writer.Flush()

	ctx := c.Request.Context()
	err := client.ChatStream(ctx, msgs, func(delta string) error {
		b, _ := json.Marshal(map[string]string{"content": delta})
		_, werr := fmt.Fprintf(c.Writer, "event: delta\ndata: %s\n\n", b)
		c.Writer.Flush()
		return werr
	})
	if err != nil {
		b, _ := json.Marshal(map[string]string{"error": err.Error()})
		fmt.Fprintf(c.Writer, "event: error\ndata: %s\n\n", b)
		c.Writer.Flush()
		return
	}
	fmt.Fprintf(c.Writer, "event: done\ndata: {}\n\n")
	c.Writer.Flush()
}

// 解析LLm返回的JSON（可能包了···json代码块），兜底失败则整体当文本
func parseExplanation(content string) model.ExplainData {
	raw := strings.TrimSpace(content)
	//去markdown代码块包裹
	raw = strings.TrimPrefix(raw, "```json")
	raw = strings.TrimPrefix(raw, "```")
	raw = strings.TrimSuffix(raw, "```")
	raw = strings.TrimSpace(raw)

	var d model.ExplainData
	if err := json.Unmarshal([]byte(raw), &d); err == nil {
		return d
	}
	// 兜底：把整段当成中文释义
	return model.ExplainData{
		Term:         "",
		DefinitionZh: content,
		DefinitionEn: "",
		Domain:       []string{},
	}
}
