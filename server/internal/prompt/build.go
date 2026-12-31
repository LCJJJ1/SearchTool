package prompt

import "github.com/LCJJJ1/searchertool-server/internal/model"

type Message struct {
	Role    string `json:"role"`
	Content string `json:"content"`
}

// BuildMessages 把用户请求拼装成 OpenAI 兼容的 messages
func BuildMessages(req model.ExplainRequest) []Message {
	systemContent := SystemPrompt(req.TargetLang)

	userContent := "术语：" + req.Text
	if req.Context != "" {
		//上下文截断到 2000 字符（PLAN §5.6.3）
		ctx := req.Context
		if len(ctx) > 2000 {
			ctx = ctx[:2000]
		}
		userContent += "\n上下文: " + ctx
	}
	if req.Domain != "" {
		userContent += "\n学科提示: " + req.Domain
	}
	if req.TargetLang != "" {
		userContent += "\n目标语言: " + req.TargetLang
	}
	return []Message{
		{Role: "system", Content: systemContent},
		{Role: "user", Content: userContent},
	}
}
