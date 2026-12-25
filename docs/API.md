# SearcherTool API 契约

> 前后端唯一权威契约。改动接口先改本文档，再改两端代码。
> 当前对应阶段：**Phase 2（后端骨架）**。`/api/v1/explain` 返回占位数据，尚未接入 DeepSeek。

- Base URL（开发期）：`http://localhost:8080`
- 数据格式：`application/json; charset=utf-8`
- 鉴权：当前未启用（`ACCESS_TOKEN` 预留在配置中）

---

## 1. 接口一览

| 方法 | 路径 | 说明 | 状态 |
|------|------|------|------|
| `GET`  | `/health`        | 健康检查 | ✅ 已实现 |
| `POST` | `/api/v1/explain` | 术语解释（核心接口） | 🚧 占位实现 |
| `GET`  | `/api/v1/stats`  | 缓存/命中率统计 | ⬜ 未实现（Phase 5） |

> 注意：`docs/PLAN.md` 中健康检查写作 `/healthz`，**实际代码注册的是 `/health`**，以本文档为准。

---

## 2. GET /health

**响应 `200`**

```json
{ "status": "ok" }
```

---

## 3. POST /api/v1/explain

### 3.1 请求体

| 字段 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `text` | string | ✅ | 划选文本；服务端会 `TrimSpace`，为空返回 400 |
| `context` | string | — | 所在段落上下文（Phase 3 接入提示词，截断 ≤2000 字符） |
| `lang` | string | — | 源语言，`auto` 表示自动检测 |
| `target_lang` | string | — | 解释语言，默认 `zh` |
| `domain` | string | — | 学科提示：`cs` / `bio` / `med` / ... |

```json
{
  "text": "attention mechanism",
  "context": "In this paper, we propose a novel attention mechanism ...",
  "lang": "en",
  "target_lang": "zh",
  "domain": "cs"
}
```

### 3.2 成功响应 `200`

| 字段 | 类型 | 说明 |
|------|------|------|
| `cache` | boolean | 是否命中缓存 |
| `source` | string | `glossary` \| `cache` \| `llm` |
| `data.term` | string | 术语原文（回填请求的 `text`） |
| `data.definition` | string | 中文释义 ⚠️ 见 3.4 |
| `data.definition_en` | string | 英文解释 |
| `data.domain` | string[] | 学科领域标签 |
| `data.example` | string | 例句（可选） |
| `data.related` | string[] | 相关概念（可选） |
| `latency_ms` | number | 服务端处理耗时（毫秒） |

```json
{
  "cache": false,
  "source": "llm",
  "data": {
    "term": "attention mechanism",
    "definition": "【占位】attention mechanism 的中文释义",
    "definition_en": "[placeholder] English definition for attention mechanism",
    "domain": ["计算机科学", "机器学习"],
    "example": "This is a placeholder example.",
    "related": ["related-1", "related-2"]
  },
  "latency_ms": 0
}
```

> 上例是 **Phase 2 占位响应**，Phase 3 接入 DeepSeek 后字段结构不变、内容换成真实解释。

### 3.3 错误响应

| HTTP | 响应体 | 触发条件 |
|------|--------|----------|
| `400` | `{"error":"invalid JSON"}` | 请求体不是合法 JSON / Content-Type 错误 |
| `400` | `{"error":"text is required"}` | `text` 为空或纯空白 |
| `429` | `{"error":"too many requests"}` | 触发全局限流（`RATE_LIMIT_PER_MIN`，默认 30 次/分钟，进程内共享） |

### 3.4 ⚠️ 已知字段名不一致（待修）

| 位置 | 中文释义字段 |
|------|--------------|
| 后端 `server/internal/model/explain.go` | `definition` |
| 前端 `extension/shared/types.ts` | `definition_zh` |
| `docs/PLAN.md` §5.4 | `definition_zh` |

接入真实 LLM（Phase 3）前需统一，**建议统一为 `definition_zh`**，改后端 struct tag 即可。

---

## 4. 目标态：SSE 流式响应（Phase 3 起）

`POST /api/v1/explain` 带 `"stream": true` 时，服务端返回 `text/event-stream`：

```
event: meta
data: {"source":"llm","cache":false}

event: delta
data: {"content":"注意力机制是一种"}

event: done
data: {"usage":{"prompt_tokens":120,"completion_tokens":80}}
```

- `meta`：先告知数据来源，便于前端立刻渲染来源标签
- `delta`：增量文本，逐段追加
- `done`：结束事件，携带 token 用量

非流式（默认）直接返回 3.2 的完整 JSON；命中术语库/缓存时**一律走非流式**。

---

## 5. 扩展内部消息协议（content ↔ background）

定义在 `extension/shared/types.ts`，由 `chrome.runtime.sendMessage` 传递：

| 消息 `type` | 方向 | 字段 | 说明 |
|-------------|------|------|------|
| `EXPLAIN` | content → background | `requestId`, `payload: ExplainRequest` | 发起解释请求 |
| `EXPLAIN_RESULT` | background → content | `requestId`, `payload: ExplainResponse` | 成功结果 |
| `EXPLAIN_ERROR` | background → content | `requestId`, `error` | 失败原因 |

> 当前 Phase 1 的 background 直接返回 **mock 数据**（固定 300ms 延迟），尚未请求 Go 后端。
> Phase 4 联调时，background 改为 `fetch(WXT_API_BASE_URL + '/api/v1/explain')` 并把结果/错误按上表回传。

---

## 6. 服务端环境变量（`server/.env`）

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `PORT` | `8080` | HTTP 监听端口 |
| `DEEP_SEEK_BASE_KEY` | 空 | DeepSeek API Key（⚠️ 见下方说明） |
| `DEEPSEEK_BASE_URL` | `https://api.deepseek.com` | DeepSeek 兼容地址 |
| `DEEPSEEK_MODEL` | `deepseek-chat` | 默认模型 |
| `ACCESS_TOKEN` | 空 | 预留：插件访问令牌，空表示不校验（尚未实现校验逻辑） |
| `RATE_LIMIT_PER_MIN` | `30` | 全局限流（次/分钟） |

⚠️ **变量名注意**：`internal/config/config.go` 当前读取的是 `DEEP_SEEK_BASE_KEY`，而 `server/.env.example` 与冒烟脚本用的是 `DEEPSEEK_API_KEY`。接入 DeepSeek 前必须二选一统一，否则 Key 读不到。

---

## 7. 变更记录

| 日期 | 变更 |
|------|------|
| 2026-12-25 | 初版：对齐 Phase 2 实现（`/health`、`/api/v1/explain` 占位、限流、错误格式），记录字段名与变量名两处待修项 |
