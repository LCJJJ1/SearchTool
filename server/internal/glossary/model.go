package glossary

import "time"

// Entry 是术语库对外暴露的领域模型（与存储层 TermModel 解耦）。
type Entry struct {
	Term         string
	DefinitionZh string
	DefinitionEn string
	Domains      []string
	Example      string
	Related      []string
}

// TermModel 是 GORM 映射到 SQLite 表的模型。
// 表名默认是 term_models，用 TableName() 固定成 terms，语义更清晰
type TermModel struct {
	ID           uint   `gorm:"primaryKey"`
	TermNorm     string `gorm:"uniqueIndex;not null"` // 归一化术语，唯一索引，查询用
	Term         string `gorm:"not null"`             // 原始展示形式
	DefinitionZh string `gorm:"column:definition_zh;not null"`
	DefinitionEn string `gorm:"column:definition_en;not null"`
	Domains      string `gorm:"not null"` // 用 | 分隔
	Example      string `gorm:"not null"`
	Related      string `gorm:"not null"` // 用 | 分隔

	// 时间戳由 GORM 自动维护，方便排查数据更新时间。
	CreatedAt time.Time
	UpdatedAt time.Time
}

func (TermModel) TableName() string { return "term" }
