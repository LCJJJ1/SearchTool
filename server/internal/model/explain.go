package model

type ExplainRequest struct {
	Text       string `json:"text"`
	Context    string `json:"context,omitempty"`
	Lang       string `json:"lang,omitempty"`
	TargetLang string `json:"target_lang,omitempty"`
	Domain     string `json:"domain,omitempty"`
	Provider   string `json:"provider,omitempty"` // 厂商 id（deepseek/openai/...，空则 deepseek）
	Model      string `json:"model,omitempty"`    // 覆盖默认模型
}

type ExplainData struct {
	Term         string   `json:"term"`
	DefinitionZh string   `json:"definition_zh"`
	DefinitionEn string   `json:"definition_en"`
	Domain       []string `json:"domain"`
	Example      string   `json:"example,omitempty"`
	Related      []string `json:"related,omitempty"`
}

type ExplainResponse struct {
	Cache     bool        `json:"cache"`
	Source    string      `json:"source"` // glossary | cache | llm
	Data      ExplainData `json:"data"`
	LatencyMs int64       `json:"latency_ms"`
}
