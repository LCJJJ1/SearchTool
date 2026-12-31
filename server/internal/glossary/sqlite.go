package glossary

import (
	"fmt"
	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
	"strings"
)

// SQLiteStore 是 GORM 驱动的术语库实现
type SQLiteStore struct {
	db *gorm.DB
}

// OpenSQLite 打开或者创建SQLite文件，并自动建表
func OpenSQLite(dbPath string) (*SQLiteStore, error) {
	//用GORM代开数据库；静默日志避免每次查询都打印SQL
	db, err := gorm.Open(sqlite.Open(dbPath), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Silent),
	})
	if err != nil {
		return nil, fmt.Errorf("failed to open sqlite db: %w", err)
	}

	//AutoMigrate 会根据 TermModel自动建表/补列，幂等
	if err := db.AutoMigrate(&TermModel{}); err != nil {
		return nil, fmt.Errorf("failed to auto migrate term: %w", err)
	}

	//SQLite写并发限制：单连接避免 database is locked
	sqlDB, err := db.DB()
	if err != nil {
		return nil, fmt.Errorf("failed to get underlying sql db: %w", err)
	}
	sqlDB.SetMaxOpenConns(1)

	return &SQLiteStore{db: db}, nil
}

// normalize 把术语文本归一化（小写 + 合并多余空白）。
// 与缓存层保持一致，保证 "Attention Mechanism" 与 "attention mechanism" 命中同一条。
func normalize(term string) string {
	return strings.ToLower(strings.Join(strings.Fields(term), " "))
}

// Upsert 插入或更新一条术语（按term_norm唯一键冲突时更新）
func (s *SQLiteStore) Upsert(e Entry) error {
	m := TermModel{
		TermNorm:     normalize(e.Term),
		Term:         e.Term,
		DefinitionZh: e.DefinitionZh,
		DefinitionEn: e.DefinitionEn,
		Domains:      strings.Join(e.Domains, "|"),
		Example:      e.Example,
		Related:      strings.Join(e.Related, "|"),
	}

	// GORM 的 clause.OnConflict 实现 upsert。
	// 这里用 Save 也可以，但 Save 会先查再写；用 OnConflict 更高效且语义清晰。
	return s.db.Clauses(clauseOnConflictUpdate()).Create(&m).Error
}

// Lookup 实现 Store 接口：按归一化术语查一条。
func (s *SQLiteStore) Lookup(term string) (*Entry, bool) {
	var m TermModel
	// First 查不到会返回 gorm.ErrRecordNotFound，这里当作正常未命中。
	err := s.db.Where("term_norm = ?", normalize(term)).First(&m).Error
	if err != nil {
		return nil, false
	}

	return &Entry{
		Term:         m.Term,
		DefinitionZh: m.DefinitionZh,
		DefinitionEn: m.DefinitionEn,
		Domains:      splitPipe(m.Domains),
		Example:      m.Example,
		Related:      splitPipe(m.Related),
	}, true
}

func (s *SQLiteStore) Count() int {
	var n int64
	_ = s.db.Model(&TermModel{}).Count(&n).Error
	return int(n)
}

func (s *SQLiteStore) Close() error {
	sqlDB, err := s.db.DB()
	if err != nil {
		return err
	}
	return sqlDB.Close()
}

// splitPipe 拆 "a|b" 为 []string；空串返回空切片避免 JSON null。
func splitPipe(s string) []string {
	if s == "" {
		return []string{}
	}
	return strings.Split(s, "|")
}
