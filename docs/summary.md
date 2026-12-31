# SearcherTool 项目优化与修改记录

> 汇总日期：2026-12-29
> 项目：划词学术术语解释插件（类沙拉查词），前端 WXT + Preact，后端 Go + DeepSeek
> 目标：模型特异化 + 轻量化，配合缓存减少 LLM 调用，保证论文阅读流畅

---

## 一、概述

本次会话围绕「检查代码 → 修复错误 → 分步优化」展开，完成了 4 个阶段的改造，并修复了扩展无法构建的问题。相关详细分析另见：

- [code-review.md](file:///d:/GolandProject/SearcherTool/docs/code-review.md) —— 首轮代码错误清单（16 处）
- [optimization-report.md](file:///d:/GolandProject/SearcherTool/docs/optimization-report.md) —— 架构缺陷与 11 步优化路线图

---

## 二、已完成内容

### 阶段 0 · 代码检查与错误修复（16 处）

| 分类 | 数量 | 典型问题 |
|------|------|---------|
| 编译错误 | 3 | 重复 `package` 声明、缺 `embed` 导入、缺 `Entry` 类型 |
| 逻辑错误 | 8 | 条件反转、字段/常量拼写、覆盖赋值、SSE 字段名错误等 |
| 测试错误 | 1 | 占位测试与已接入 LLM 的实现不一致 |
| 前端错误 | 4 | 多余导入、未定义变量、字段名拼写/不一致 |

关键修复：`parseExplanation` 成功/失败分支反转、`Bearer` 缺空格、`json:"deltas"`→`json:"delta"`、环境变量名 `DEEP_SEEK_BASE_KEY`→`DEEPSEEK_API_KEY`、字段 `definition`→`definition_zh` 等。详见 code-review.md。

### S1 · Dockerfile 修复（可部署）

| 文件 | 改动 |
|------|------|
| [deploy/Dockerfile](file:///d:/GolandProject/SearcherTool/deploy/Dockerfile) | 修复 `FORM`→`FROM`、`Run`→`RUN`、`CGO_ENABLE`→`CGO_ENABLED`；Go 版本 `1.22`→`1.26`；运行镜像 `gcr.io/distroless`→`alpine:3.21`（国内不可达）+ 非 root 用户；新增 `GOPROXY=https://goproxy.cn,direct`（国内镜像） |
| [.dockerignore](file:///d:/GolandProject/SearcherTool/.dockerignore)（新增） | 防止 `server/.env`（密钥）、`.git`、`node_modules`、数据库文件进入镜像 |
| [deploy/docker-compose.yml](file:///d:/GolandProject/SearcherTool/deploy/docker-compose.yml) | 移除无效的 `CMD-SHELL true` 健康检查 |

验证：`docker build` 成功；容器启动后 `/health` 返回 `{"status":"ok"}`。

### S2 · 补齐配置加载

| 文件 | 改动 |
|------|------|
| [config.go](file:///d:/GolandProject/SearcherTool/server/internal/config/config.go) | 新增 `DeepSeekTimeout`、`LogLevel`、`CORSAllowOrigin`、`CacheTTL`、`CacheMaxItems`；字段 `DeepSeekBaseKey`→`DeepSeekAPIKey`；新增 `getEnvDuration` |
| [deepseek.go](file:///d:/GolandProject/SearcherTool/server/internal/llm/deepseek.go) | `NewClient` 增加 `timeout` 参数，替换硬编码 30s |
| [middleware.go](file:///d:/GolandProject/SearcherTool/server/internal/api/middleware.go) | `CORS()` 改为 `CORS(allowOrigin)` |
| [router.go](file:///d:/GolandProject/SearcherTool/server/internal/api/router.go) | `NewRouter` 增加 `corsAllowOrigin` 参数 |
| [main.go](file:///d:/GolandProject/SearcherTool/server/cmd/server/main.go) | 按 `LogLevel` 配置 `slog`；注入超时与 CORS 来源 |

现在 `.env.example` 中声明的所有变量均被读取（缓存参数 `CacheTTL`/`CacheMaxItems` 供 S4 使用）。

### S4 · 缓存层（轻量化核心之一）

| 文件 | 改动 |
|------|------|
| [cache.go](file:///d:/GolandProject/SearcherTool/server/internal/cache/cache.go)（新增） | `Cache` 接口（`Get`/`Set`，带 context 为 Redis 预留）+ `Key` 生成（`sha256(归一化文本+语言+学科)`） |
| [memory.go](file:///d:/GolandProject/SearcherTool/server/internal/cache/memory.go)（新增） | 内存 LRU + TTL 实现，标准库手写、零新增依赖、并发安全 |
| [memory_test.go](file:///d:/GolandProject/SearcherTool/server/internal/cache/memory_test.go)（新增） | 读写/未命中/过期/LRU 淘汰/键归一化 5 个单测 |

### 前端修复 · 扩展构建失败

| 文件 | 改动 |
|------|------|
| [options/main.tsx](file:///d:/GolandProject/SearcherTool/extension/entrypoints/options/main.tsx) | `Settings`（interface）误作为值导入导致 rolldown 构建失败，改为 `import type` |

验证：`wxt build` 成功，`manifest.json` 正确注册 `content_scripts`（`<all_urls>`），划词气泡功能恢复正常。

---

## 三、验证结果汇总

```
Go 后端：
  go build ./...   → BUILD OK
  go vet ./...     → VET OK
  go test ./...    → TEST OK（含 cache 新增测试）
  gofmt -l .       → 无输出

Docker：
  docker build     → 成功（镜像 searchertool-server）
  /health          → {"status":"ok"}

前端：
  wxt build        → 成功（42.31 kB）
```

---

## 四、当前状态与后续待办

**已完成**：S1（部署）、S2（配置）、S4（缓存层）、前端构建修复。

**剩余路线图**（按依赖顺序）：

| 步骤 | 内容 | 说明 |
|------|------|------|
| S3 | LLM 抽象成接口 + 重试退避 + singleflight | 健壮性 |
| S5 | 术语库接入（glossary 接口 + 种子导入） | 已有 model/sqlite/upsert，未接入 |
| S6 | 查询管线 glossary→cache→LLM 接入 handler | 命中前两级 0 次 LLM 调用 |
| S7 | 接入 Redis | 多实例/持久化 |
| S8 | 鉴权中间件（ACCESS_TOKEN） | 安全 |
| S9 | 提示词特异化（多语言/学科/few-shot/防注入） | 模型特异化 |
| S10 | 前端：上下文采集 + 设置生效 + 权限 + popup | 功能补全 |
| S11 | 测试 + 基准 + CI + 文档同步 | 工程质量 |

> 核心收益在 S5+S6 完成后体现：同一术语第二次查询走缓存/术语库，延迟从秒级降到毫秒级，0 次 LLM 调用，直接解决「卡顿 + 费钱」。
