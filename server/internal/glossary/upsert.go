package glossary

import "gorm.io/gorm/clause"

// clauseOnConflictUpdate 返回一个 upsert 子句：
// 当 term_norm 冲突时，更新其余字段。
func clauseOnConflictUpdate() clause.OnConflict {
	return clause.OnConflict{
		Columns: []clause.Column{{Name: "term_norm"}},
		DoUpdates: clause.AssignmentColumns([]string{
			"term", "definition_zh", "definition_en",
			"domains", "example", "related", "updated_at",
		}),
	}
}
