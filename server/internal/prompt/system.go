package prompt

import (
	_ "embed"
	"strings"
)

//go:embed templates/academic_zh.txt
var academicZhTemplate string

// SystemPrompt 返回默认 system prompt（可后续扩展按 target_lang 选不同模板）
func SystemPrompt(targeting string) string {
	// 目前只有中文，简单按语言切换
	if strings.HasPrefix(targeting, "zh") || targeting == "" {
		return strings.TrimSpace(academicZhTemplate)
	}
	return strings.TrimSpace(academicZhTemplate)
}
