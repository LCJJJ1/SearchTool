package model

type ExplainRequest struct {
	Text       string `json:"text"`
	Context    string `json:"context,omitempty"`
	Lang       string `json:"lang,omitempty"`
	TargetLang string `json:"target_lang,omitempty"`
	Domain     string `json:"domain,omitempty"`
}

type ExplainData struct {
	Term         string   `json:"term"`
	DefinitionZh string   `json:"definition"`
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
