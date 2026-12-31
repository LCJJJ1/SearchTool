package llm

import (
	"fmt"
	"os"
	"strings"
	"time"
)

// Provider 描述一个可选的 LLM 厂商（前端下拉展示用，不暴露 Key）。
type Provider struct {
	ID           string   `json:"id"`
	Name         string   `json:"name"`
	DefaultModel string   `json:"default_model"`
	Models       []string `json:"models"`
	NeedsKey     bool     `json:"needs_key"`
	Configured   bool     `json:"configured"` // 是否已配置（Key 已填或该厂商无需 Key）
}

// providerSpec 厂商的环境变量映射与默认地址。
type providerSpec struct {
	baseURL  string // 默认 BaseURL
	envKey   string // API Key 环境变量名（空 = 无需 Key，如 Ollama）
	envBase  string // 覆盖 BaseURL 的环境变量名
	envModel string // 覆盖默认模型的环境变量名
}

var providerSpecs = map[string]providerSpec{
	"deepseek": {"https://api.deepseek.com", "DEEPSEEK_API_KEY", "DEEPSEEK_BASE_URL", "DEEPSEEK_MODEL"},
	"openai":   {"https://api.openai.com/v1", "OPENAI_API_KEY", "OPENAI_BASE_URL", "OPENAI_MODEL"},
	"moonshot": {"https://api.moonshot.cn/v1", "MOONSHOT_API_KEY", "MOONSHOT_BASE_URL", "MOONSHOT_MODEL"},
	"qwen":     {"https://dashscope.aliyuncs.com/compatible-mode/v1", "QWEN_API_KEY", "QWEN_BASE_URL", "QWEN_MODEL"},
	"zhipu":    {"https://open.bigmodel.cn/api/paas/v4", "ZHIPU_API_KEY", "ZHIPU_BASE_URL", "ZHIPU_MODEL"},
	"ollama":   {"http://localhost:11434/v1", "", "OLLAMA_BASE_URL", "OLLAMA_MODEL"},
}

type providerMeta struct {
	id           string
	name         string
	defaultModel string
	models       []string
}

var providerCatalog = []providerMeta{
	{"deepseek", "DeepSeek", "deepseek-chat", []string{"deepseek-chat", "deepseek-reasoner"}},
	{"openai", "OpenAI", "gpt-4o-mini", []string{"gpt-4o-mini", "gpt-4o", "gpt-4.1", "o3-mini"}},
	{"moonshot", "Moonshot (Kimi)", "moonshot-v1-8k", []string{"moonshot-v1-8k", "moonshot-v1-32k", "moonshot-v1-128k"}},
	{"qwen", "通义千问 (Qwen)", "qwen-plus", []string{"qwen-plus", "qwen-turbo", "qwen-max"}},
	{"zhipu", "智谱 GLM", "glm-4-flash", []string{"glm-4-flash", "glm-4-plus", "glm-4-air"}},
	{"ollama", "Ollama (本地)", "llama3.1", []string{"llama3.1", "qwen2.5", "deepseek-r1"}},
}

// Registry 按需从环境变量构建不同厂商的客户端。
type Registry struct {
	timeout time.Duration
}

func NewRegistry(timeout time.Duration) *Registry {
	return &Registry{timeout: timeout}
}

func envOr(key, fallback string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return fallback
}

func defaultModelOf(id string) string {
	for _, p := range providerCatalog {
		if p.id == id {
			return p.defaultModel
		}
	}
	return ""
}

// Client 根据 providerID + model 从环境变量构建客户端。
func (r *Registry) Client(providerID, model string) (*Client, error) {
	spec, ok := providerSpecs[providerID]
	if !ok {
		return nil, fmt.Errorf("unknown provider: %s", providerID)
	}

	baseURL := envOr(spec.envBase, spec.baseURL)

	apiKey := ""
	if spec.envKey != "" {
		apiKey = strings.TrimSpace(os.Getenv(spec.envKey))
		if apiKey == "" {
			return nil, fmt.Errorf("provider %s not configured (missing %s)", providerID, spec.envKey)
		}
	}

	if model == "" {
		model = envOr(spec.envModel, defaultModelOf(providerID))
	}

	return NewClient(baseURL, apiKey, model, r.timeout), nil
}

// List 返回所有厂商及其配置状态。
func (r *Registry) List() []Provider {
	out := make([]Provider, 0, len(providerCatalog))
	for _, p := range providerCatalog {
		spec := providerSpecs[p.id]
		configured := spec.envKey == "" || strings.TrimSpace(os.Getenv(spec.envKey)) != ""
		out = append(out, Provider{
			ID:           p.id,
			Name:         p.name,
			DefaultModel: p.defaultModel,
			Models:       p.models,
			NeedsKey:     spec.envKey != "",
			Configured:   configured,
		})
	}
	return out
}
