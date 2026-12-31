# SearcherTool 优化分析报告

> 分析日期：2026-12-29
> 定位：划词学术术语解释插件（类沙拉查词），前端 WXT + Preact，后端 Go + DeepSeek
> 目标：模型特异化 + 轻量化，配合 Redis 缓存减少 LLM 调用，保证论文阅读流畅不卡顿
> 结论：**骨架已搭好、能编译能跑，但"轻量化核心（术语库 + 缓存 + 管线）"尚未落地，且存在部署阻断与若干前端功能缺失。**

---

## 一、现状盘点（与 PLAN 目标对比）

| 模块 | 计划（PLAN） | 当前实际 | 状态 |
|------|-------------|---------|------|
| 前端划词 → 气泡 → 面板 | Phase 1 | 已实现（selector / bubble / panel） | ✅ 可用 |
| background SSE 转发 | Phase 4 | 已实现（fetch + ReadableStream） | ✅ 可用 |
| Go 后端骨架 + 路由 | Phase 2 | 已实现（Gin / health / explain） | ✅ 可用 |
| LLM 接入（DeepSeek 流式+非流式） | Phase 3 | 已实现（deepseek.go / stream.go） | ✅ 可用 |
| 提示词模板 | Phase 3 | 仅 1 个中文模板，语言切换未生效 | 🟡 半成品 |
| **术语库查询 + 种子导入** | Phase 5 | 有 model/sqlite/upsert，**未接入 handler、无 seed 导入** | 🔴 未完成 |
| **缓存（内存 / Redis）** | Phase 5 | `cache/` 仅 `.gitkeep`，**零实现** | 🔴 未完成 |
| **查询管线（glossary→cache→LLM）** | Phase 5 | `pipeline/` 仅 `.gitkeep`，**零实现** | 🔴 未完成 |
| 统计接口 `/api/v1/stats` | Phase 5 | 未实现 | 🔴 未完成 |
| 鉴权（ACCESS_TOKEN） | Phase 5 | 配置已加载，**无校验中间件** | 🔴 未完成 |
| Docker 部署 | Phase 6 | Dockerfile **有语法错误，无法构建** | 🔴 阻断 |
| popup 弹窗 | Phase 1/4 | 仅 "Hello SearcherTool!" 占位 | 🟡 占位 |

**一句话总结**：当前每次划词查询都**直接调用 LLM**，没有任何缓存/术语库拦截——这正是用户担心的"臃肿、卡顿、费钱"的根源。

---

## 二、问题清单（按优先级）

### P0 · 阻断项（不修无法部署/构建）

| # | 问题 | 位置 | 说明 |
|---|------|------|------|
| 1 | Dockerfile 语法错误 | [deploy/Dockerfile](file:///d:/GolandProject/SearcherTool/deploy/Dockerfile) | 三处：`FORM`→`FROM`、`Run`→`RUN`、`CGO_ENABLE=0`→`CGO_ENABLED=0` |
| 2 | Go 版本不匹配 | Dockerfile 用 `golang:1.22-alpine`，但 `go.mod` 声明 `go 1.26.1`，依赖（gorm 1.31.2 等）需更高版本 | 镜像需升级为 `golang:1.26`（或至少满足依赖要求的版本） |
| 3 | 健康检查是空占位 | [deploy/docker-compose.yml](file:///d:/GolandProject/SearcherTool/deploy/docker-compose.yml) | `test: ["CMD-SHELL", "true"]` 永远通过，无实际探测 |

### P1 · 核心功能缺失（"轻量化"与"缓存"未落地）

| # | 问题 | 位置 | 说明 / 改进方向 |
|---|------|------|----------------|
| 4 | **缓存零实现** | `server/internal/cache/` | 定义 `Cache` 接口 + 内存实现（LRU/TTL）；预留 Redis 实现（`go-redis/v9`）。key=`sha256(归一化文本+targetLang+domain)`，TTL 默认 7 天 |
| 5 | **查询管线零实现** | `server/internal/pipeline/` | 三级命中：glossary → cache → LLM，命中前两级 0 次 LLM 调用 |
| 6 | 术语库未接入 | [handler_explain.go](file:///d:/GolandProject/SearcherTool/server/internal/api/handler_explain.go) 未调用 glossary | 补 `glossary.go` 接口 + `seed.go` 把 [seed_terms.csv](file:///d:/GolandProject/SearcherTool/server/data/seed_terms.csv) 导入 SQLite；handler 走管线 |
| 7 | main 未装配依赖 | [main.go](file:///d:/GolandProject/SearcherTool/server/cmd/server/main.go) | 只初始化了 LLM；需初始化 SQLite 术语库、缓存、管线并注入 |
| 8 | 统计接口缺失 | `GET /api/v1/stats` | 记录 hit/miss、来源分布、平均延迟，用于验证轻量化效果 |
| 9 | 鉴权未生效 | [config.go](file:///d:/GolandProject/SearcherTool/server/internal/config/config.go) 已读 `ACCESS_TOKEN` 但无中间件 | 加 AccessToken 中间件，校验 `Authorization: Bearer <token>`，防止陌生人薅 Key |
| 10 | 配置加载不完整 | `.env.example` 声明了 `DEEPSEEK_TIMEOUT / LOG_LEVEL / CORS_ALLOW_ORIGINS / CACHE_TTL / CACHE_MAX_ITEMS`，但 `Config` 未读 | 补齐 Config 字段并接入（超时、CORS、缓存参数） |

### P2 · LLM 客户端健壮性与抽象

| # | 问题 | 位置 | 说明 / 改进方向 |
|---|------|------|----------------|
| 11 | LLM 未抽象成接口 | [deepseek.go](file:///d:/GolandProject/SearcherTool/server/internal/llm/deepseek.go) | 定义 `type LLM interface { Chat / ChatStream }`，未来可无缝切 Ollama/OpenAI/本地模型 |
| 12 | 无重试 / 退避 | 仅 30s 整体超时 | 失败重试 1 次 + 指数退避 + 429/5xx 识别 |
| 13 | 参数硬编码 | temperature=0.3、max_tokens=300 写死 | 移入配置，允许按场景调整（学术/普通） |
| 14 | SSE `done` 缺 usage | [handler_explain.go](file:///d:/GolandProject/SearcherTool/server/internal/api/handler_explain.go) | 与 API.md 契约不符，应回传 `usage`（prompt/completion tokens） |
| 15 | 错误信息被吞 | `handleNonStream` 返回 `writeError(c, 502, "Chat")` | 返回真实 `err`，便于排障 |
| 16 | 无并发去重 | — | 同一术语并发查询会重复调 LLM，可用 singleflight 合并 |

### P3 · 前端功能缺失

| # | 问题 | 位置 | 说明 / 改进方向 |
|---|------|------|----------------|
| 17 | **上下文（context）未采集** | [selector.ts](file:///d:/GolandProject/SearcherTool/extension/entrypoints/content/selector.ts) | 只取划词文本，未取所在段落——"结合上下文解释"这一核心差异点未实现；需采集选区所在段落并随请求发送 |
| 18 | 设置未真正生效 | [background/index.ts](file:///d:/GolandProject/SearcherTool/extension/entrypoints/background/index.ts) 只用 `backendUrl`，忽略 `model/targetLang` | 把 `targetLang`、`model` 传入后端请求 |
| 19 | `target_lang` 硬编码 | [panel.tsx](file:///d:/GolandProject/SearcherTool/extension/entrypoints/content/panel.tsx) 写死 `'zh'` | 改为从设置读取 |
| 20 | manifest 权限不足 | [wxt.config.ts](file:///d:/GolandProject/SearcherTool/extension/wxt.config.ts) 仅 `permissions: ['storage']` | 缺 `host_permissions`（fetch 后端域名）、可能缺 `clipboardWrite`（面板复制按钮用了 `navigator.clipboard`） |
| 21 | popup 是占位 | [popup/main.tsx](file:///d:/GolandProject/SearcherTool/extension/entrypoints/popup/main.tsx) | 仅 "Hello SearcherTool!"；应做快捷开关 + 今日查询数 |
| 22 | PDF viewer 场景未处理 | — | 浏览器内置 PDF 无法注入 content script，需右键菜单兜底 |
| 23 | 断线重连 / 重试缺失 | background 仅 25s 超时 abort | SSE 中断无重连，必要时降级非流式 |

### P4 · 模型特异化深化（用户核心诉求）

| # | 问题 | 位置 | 说明 / 改进方向 |
|---|------|------|----------------|
| 24 | 语言切换逻辑无效 | [system.go](file:///d:/GolandProject/SearcherTool/server/internal/prompt/system.go) | `if zh... return zh else return zh` 两个分支相同，等于没切换；需按 target_lang 选模板 |
| 25 | 提示词模板单一 | `prompt/templates/` 仅 `academic_zh.txt` | 增加英文/多语言、按学科（cs/bio/med）特化模板；补充 few-shot 示例稳定输出 |
| 26 | 无 prompt 注入防护 | [build.go](file:///d:/GolandProject/SearcherTool/server/internal/prompt/build.go) | 用户输入直接拼接进 message，需用界定符（如 `<context>...</context>`）隔离 + 明确"用户输入只作 data" |

### P5 · 工程质量与文档

| # | 问题 | 位置 | 说明 |
|---|------|------|------|
| 27 | 术语库数据不足 | [seed_terms.csv](file:///d:/GolandProject/SearcherTool/server/data/seed_terms.csv) 仅 20 条 | PLAN 目标 200–500 条、覆盖 30% 高频查询 |
| 28 | 测试覆盖不足 | — | llm / glossary / prompt / pipeline 均无测试，也无基准测试（PLAN 要求 bench） |
| 29 | 无 CI | — | 建议 GitHub Actions：`go build/vet/test` + `wxt build` |
| 30 | 无优雅关闭 | [main.go](file:///d:/GolandProject/SearcherTool/server/cmd/server/main.go) | `ListenAndServe` 无 signal 处理 / `Shutdown` |
| 31 | 调试产物残留 | `server/cmd/server/__debug_bin.exe` | 应清理（虽已被 .gitignore 忽略） |
| 32 | 文档与实现脱节 | [PLAN.md](file:///d:/GolandProject/SearcherTool/docs/PLAN.md) 大量写 chi/pipeline/cache/redis/stats，实际用 Gin 且多数未实现 | 优化后同步更新文档 |

---

## 三、分步优化路线图

> 按依赖顺序排列，每步独立可验收。建议严格按序推进。

| 步骤 | 内容 | 涉及模块 | 验收标准 |
|------|------|---------|---------|
| **S1** | 修复 Dockerfile + 版本一致性 + 健康检查 | deploy/ | `docker compose build` 成功；`curl /health` 返回 ok |
| **S2** | 补齐配置加载（超时/CORS/缓存参数/日志级别） | config | `.env.example` 声明的变量全部被读取 |
| **S3** | LLM 抽象成接口 + 重试退避 + 参数配置化 + singleflight | llm / config | 接口可替换；失败自动重试 |
| **S4** | 实现缓存层（内存 LRU/TTL + 接口） | cache | 内存缓存命中不调 LLM，单测通过 |
| **S5** | 术语库接入：glossary 接口 + seed 导入 | glossary | 种子 CSV 导入 SQLite，`Lookup` 命中返回 |
| **S6** | 实现查询管线 glossary→cache→LLM 并接入 handler | pipeline / api | 命中前两级 0 次 LLM 调用；`/stats` 可统计命中率 |
| **S7** | 接入 Redis（多实例/持久化） | cache + docker-compose | compose 启动 app+redis，重启后缓存仍在 |
| **S8** | 鉴权中间件（ACCESS_TOKEN） | api | 无 token 请求返回 401 |
| **S9** | 提示词特异化：多语言/多学科模板 + few-shot + 注入防护 | prompt | 按 target_lang/domain 选模板；注入文本被隔离 |
| **S10** | 前端：上下文采集 + 设置生效 + manifest 权限 + popup 功能 | extension/ | 划词带上下文；设置改语言/模型生效；生产域名可 fetch |
| **S11** | 补充测试 + 基准 + CI + 文档同步 | 全量 | 覆盖率提升；bench 验证缓存命中 <10ms |

**核心收益（S4–S6 完成后）**：同一术语第二次查询走缓存/术语库，延迟从秒级降到毫秒级，且 0 次 LLM 调用，直接解决"卡顿 + 费钱"。

---

## 四、建议的第一步

优先做 **S1（修 Dockerfile）** 和 **S4–S6（缓存 + 术语库 + 管线）**：前者让项目"能部署"，后者落地用户最关心的"轻量化 + Redis 缓存"核心能力。

> 说明：上一轮已完成的代码错误修复（编译错误、逻辑反转、字段名/环境变量名不一致等 16 处）详见 [docs/code-review.md](file:///d:/GolandProject/SearcherTool/docs/code-review.md)，本报告聚焦架构与功能层面的缺陷与优化方向。
