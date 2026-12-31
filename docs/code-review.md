# SearcherTool 代码检查与修复报告

> 检查日期：2026-12-29
> 检查范围：`server/`（Go 后端）与 `extension/`（WXT 前端）全部业务源码（不含 `node_modules`、`.wxt` 生成物）
> 验证方式：`go build ./...`、`go vet ./...`、`go test ./...`、`gofmt -l`

---

## 一、修复总览

| 分类 | 数量 | 说明 |
|------|------|------|
| 编译错误（阻断构建） | 3 | 重复 package、缺失 embed 导入、缺失 `Entry` 类型 |
| 逻辑错误 | 8 | 条件反转、字段/常量拼写、覆盖赋值等 |
| 测试错误 | 1 | 遗留占位测试与已接入 LLM 的实现不一致 |
| 前端错误 | 4 | 多余导入、未定义变量、字段名拼写/不一致 |
| **合计已修复** | **16** | 修复后 `build/vet/test` 全部通过 |

---

## 二、Go 后端错误清单

### A. 编译错误（阻断构建）

#### 1. `server/internal/glossary/upsert.go` — 重复 `package` 声明
- **问题**：文件开头出现两次 `package glossary`，中间夹一条普通注释 `// internal/glossary/upsert.go`，触发
  `syntax error: non-declaration statement outside function body` 和 `imports must appear before other declarations`。
- **修复**：删除重复的 `package` 声明与多余注释，仅保留一次声明。

#### 2. `server/internal/prompt/system.go` — 缺少 `embed` 导入
- **问题**：使用 `//go:embed templates/academic_zh.txt` 却未导入 `embed`，触发 `go:embed requires import "embed"`。
- **修复**：增加 `import _ "embed"`。

#### 3. `server/internal/glossary` — 缺失 `Entry` 类型定义
- **问题**：`upsert.go` 的 `Upsert(e Entry)` 与 `sqlite.go` 的 `Lookup` 返回 `*Entry`，但全包没有定义 `Entry`，
  修复语法错误后即报 `undefined: Entry`。
- **修复**：在 `server/internal/glossary/model.go` 中补充领域模型 `Entry`（含 `Term / DefinitionZh / DefinitionEn / Domains / Example / Related`）。

### B. 逻辑错误

#### 4. `server/internal/glossary/sqlite.go` — `OpenSQLite` 连接数限制条件反转
- **问题**：
  ```go
  if sqlDB, err := db.DB(); err != nil {
      sqlDB.SetMaxOpenConns(1)
  }
  ```
  条件写反：仅在 `db.DB()` 出错时才调用 `SetMaxOpenConns(1)`，此时 `sqlDB` 为 `nil` 会 panic；
  而正常成功路径反而没有限制连接数，无法达到“避免 database is locked”的目的。
- **修复**：改为成功时限制连接数，出错则返回错误：
  ```go
  sqlDB, err := db.DB()
  if err != nil {
      return nil, fmt.Errorf("failed to get underlying sql db: %w", err)
  }
  sqlDB.SetMaxOpenConns(1)
  ```

#### 5. `server/internal/api/handler_explain.go` — SSE `Content-Type` 拼写错误
- **问题**：`c.Writer.Header().Set("Content-Type", "text/event=stream")`，等号应为连字符。
- **修复**：改为 `text/event-stream`。

#### 6. `server/internal/api/handler_explain.go` — `parseExplanation` 逻辑反转
- **问题**：成功解析 JSON 时返回“整段当中文释义”的兜底结果（丢掉 `Term` 等字段）；解析失败时反而返回零值。
- **修复**：成功时 `return d`，失败时才走兜底分支。

#### 7. `server/internal/llm/stream.go` — `Authorization` 头缺空格
- **问题**：`req.Header.Set("Authorization", "Bearer"+c.APIKey)` 缺少空格，生成 `Bearersk-xxx`。
- **修复**：改为 `"Bearer "+c.APIKey`（与 `deepseek.go` 保持一致）。

#### 8. `server/internal/llm/stream.go` — SSE 响应字段名错误
- **问题**：解析结构体标签写成 `json:"deltas"`，DeepSeek 流式协议字段实为 `delta`，导致 `Content` 永远为空。
- **修复**：改为 `json:"delta"`。

#### 9. `server/internal/prompt/build.go` — 上下文覆盖术语
- **问题**：`userContent = "\n上下文" + ctx` 用赋值覆盖了此前的 `"术语：" + req.Text`，术语本身丢失。
- **修复**：改为追加 `userContent += "\n上下文: " + ctx`。

#### 10. `server/internal/config/config.go` — 环境变量名不一致
- **问题**：读取 `DEEP_SEEK_BASE_KEY`，而 `.env.example`、README、冒烟脚本、报错信息均使用 `DEEPSEEK_API_KEY`，
  导致 Key 永远读不到、接口恒返回 500。
- **修复**：改为 `getEnv("DEEPSEEK_API_KEY", "")`。

#### 11. `server/internal/model/explain.go` — 字段 JSON tag 不一致
- **问题**：`DefinitionZh` 的 tag 为 `definition`，与前端 `definition_zh` 及提示词模板输出的 `definition_zh` 不一致，
  LLM 返回的 `definition_zh` 无法反序列化到该字段。
- **修复**：改为 `json:"definition_zh"`。

### C. 测试错误

#### 12. `server/internal/api/handler_explain_test.go` — 遗留占位测试
- **问题**：`TestExplain_ReturnsPlaceholder` 是 Phase 2 占位实现的遗留测试，当前 handler 已接入 LLM、
  在 `LLM == nil` 时返回 500，测试未注入 LLM 客户端，导致 `go test` 失败。
- **修复**：改为 `TestExplain_ReturnsLLMResponse`，用 `httptest.Server` 模拟 DeepSeek 响应并注入 `api.LLM`。

---

## 三、前端（extension/）错误清单

#### 13. `extension/entrypoints/background/index.ts` — 多余导入
- **问题**：`import {a} from "rolldown/dist/shared/constructors-Bd8K1zT4";` 为误引入的构建内部模块（哈希文件名、变量未使用）。
- **修复**：删除该导入。

#### 14. `extension/entrypoints/background/index.ts` — `sender` 未定义
- **问题**：`onMessage.addListener(async (msg: Message) => ...)` 回调中使用了 `sender.tab?.id`，但未声明 `sender` 参数。
- **修复**：补充第二参数 `sender: { tab?: { id?: number } }`。

#### 15. `extension/entrypoints/background/index.ts` — `requestId` 拼写错误
- **问题**：错误回传写成 `requestedId`，与 `Message` 协议的 `requestId` 不一致，前端无法匹配请求。
- **修复**：改为 `requestId`。

#### 16. `extension/shared/settings.ts` 与 `options/main.tsx` — 字段名不一致
- **问题**：`Settings` 定义为 `targeting`，而 `options/main.tsx` 使用 `settings.targetLang` / `onChange('targetLang', ...)`。
- **修复**：统一为 `targetLang`。

---

## 四、修复后验证结果

```
$ go build ./...   → BUILD OK
$ go vet ./...     → VET OK
$ go test ./...    → ok  github.com/LCJJJ1/searchertool-server/internal/api
$ gofmt -l .       → （无输出，格式正确）
```

---

## 五、遗留建议（未阻断、未改动，仅提示）

| 位置 | 说明 |
|------|------|
| `api/middleware.go` `RateLimit` | `time.Minute/time.Duration(perMin)`，若 `perMin == 0` 会除零 panic（当前默认 30，有兜底，风险低）。 |
| `api/handler_explain.go` `handleNonStream` | 出错时 `writeError(c, 502, "Chat")`，错误信息过于笼统，建议带上真实 `err`。 |
| `config/config.go` | 字段命名 `DeepSeekBaseKey` / `DeepSeekBaseURL` 不统一（BaseKey vs BaseURL），可顺手改为 `DeepSeekAPIKey`。 |
| `api/handler_explain.go` `parseExplanation` | 兜底路径不会回填 `Term`（函数未接收原始术语），可考虑传入 `req.Text` 以回填。 |

> 注：前端仅做了静态审查（未运行 `wxt build`），如需验证可执行 `cd extension && npm run build`。
