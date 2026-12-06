# 划词学术术语解释插件 —— 项目计划书

> 项目代号：SearcherTool（划词解释）
> 灵感来源：沙拉查词（SaladDict）
> 核心价值：阅读文献时，划选专业术语即弹出解释，降低查资料成本，提升阅读流畅度。

---

## 目录

1. [项目概述](#1-项目概述)
2. [系统架构](#2-系统架构)
3. [技术栈选型](#3-技术栈选型)
4. [文件树结构](#4-文件树结构)
5. [核心功能与关键实现点](#5-核心功能与关键实现点)
6. [分阶段实施计划](#6-分阶段实施计划)
7. [里程碑与验收标准](#7-里程碑与验收标准)
8. [风险与应对](#8-风险与应对)
9. [学习资源清单](#9-学习资源清单)

---

## 1. 项目概述

### 1.1 目标

做一个浏览器插件（Chrome / Edge 优先，兼容 Firefox），用户在阅读文献（PDF、网页、arXiv、PubMed 等）时：

1. 用鼠标划选一段文本（术语、缩写、短语、句子）。
2. 自动弹出浮动气泡按钮。
3. 点击气泡或悬停，弹出解释面板。
4. 面板展示：**中文释义、英文解释、学科领域、例句、相关概念**。
5. 解释由接入的 LLM（DeepSeek）生成，经过"轻量化 + 特殊化"处理，快速、省资源、切合学术语境。

### 1.2 与沙拉查词的区别（差异化）

| 维度 | 沙拉查词 | 本项目 |
|------|----------|--------|
| 解释来源 | 词典 API（牛津、有道等） | LLM（DeepSeek）为主，本地词典为快速通道 |
| 解释质量 | 词典条目，机械 | 结合上下文理解术语在本文中的含义 |
| 学术术语 | 覆盖不足（如 attention、GNN、latent） | 专为学术术语调优的提示词 |
| 自定义 | 有限 | 可自定义提示词、模型、目标语言、学科 |
| 资源占用 | 纯前端 | 轻量 Go 后端转发 + 缓存，本地几乎无推理开销 |

### 1.3 关于"降低 CPU 占用"的关键认知（重要）

使用 **DeepSeek API** 意味着：

- **模型推理在 DeepSeek 的服务器上完成**，你的本机不跑模型、不占 GPU/CPU 推理资源。
- 本地只运行一个 **极轻量的 Go 代理服务**（内存 ~10–30 MB，CPU 几乎为 0，只在转发请求时有极低占用）。
- "轻量化"主要通过以下手段实现（详见 §5.6）：
  1. **本地词典/缓存命中时不调用 LLM**（0 成本、毫秒级响应）。
  2. **缓存重复查询**，同一术语不重复请求 LLM。
  3. **限制输出长度、精简提示词**，降低 token 消耗与延迟。
  4. 默认用 **deepseek-chat**（快、便宜），需要深度推理时才切换 deepseek-reasoner。

> 若你将来想**完全本地化推理**（隐私敏感），可替换为 Ollama 等本地推理后端，本计划的接口设计已预留该扩展点（§5.5）。

---

## 2. 系统架构

三层架构：

```
┌─────────────────────────────────────────────────────────────┐
│                     浏览器插件（扩展层）                        │
│                                                             │
│  Content Script（划词捕获、气泡、浮动面板）                      │
│       │  chrome.runtime.sendMessage                         │
│  Background Service Worker（请求编排、状态管理、与后端通信）      │
│       │  fetch (HTTPS / localhost)                          │
│  Popup / Options（设置：API 地址、语言、模型、提示词）            │
└──────────────────────────┬──────────────────────────────────┘
                           │ HTTP / SSE
┌──────────────────────────▼──────────────────────────────────┐
│                    Go 后端服务（代理层）                        │
│                                                             │
│  Router → Handler → 查询管线（Pipeline）                      │
│  ① 本地词典/术语库查询（最快，命中即返回）                        │
│  ② 缓存查询（Redis / 内存）                                   │
│  ③ 调用 DeepSeek LLM（最慢，结果写回缓存）                      │
│                                                             │
│  模块：api / llm / cache / prompt / glossary / config        │
└──────────────────────────┬──────────────────────────────────┘
                           │ OpenAI 兼容 API
                    ┌──────▼──────┐
                    │  DeepSeek   │   （远端，推理在云端）
                    └─────────────┘
```

**数据流（一次划词查询）：**

```
用户划词 → content script 捕获 → background → POST /api/v1/explain
  → Go：词典命中？→ 是 → 立即返回（<5ms）
  → 否 → 缓存命中？→ 是 → 返回（<10ms）
  → 否 → 调用 DeepSeek（SSE 流式返回）→ 写缓存 → 返回
```

---

## 3. 技术栈选型

### 3.1 浏览器插件端

| 技术 | 选型 | 理由 |
|------|------|------|
| 扩展规范 | **Manifest V3** | Chrome/Edge 现行标准，Service Worker 替代 background page |
| 语言 | **TypeScript 5.x** | 类型安全，跨 content/background/popup 共享类型 |
| 构建框架 | **WXT**（https://wxt.dev） | 专为浏览器扩展设计：自动生成 manifest、热更新、多浏览器打包；备选 Vite + CRXJS |
| UI 框架 | **Preact**（~4KB） | 轻量，契合"资源占用小"的目标；备选原生 DOM + Shadow DOM |
| 样式 | Tailwind CSS 或纯 CSS + Shadow DOM | 隔离页面样式，避免与网页 CSS 冲突 |
| 通信 | chrome.runtime.sendMessage + chrome.storage | MV3 标准通信/持久化 |

### 3.2 Go 后端

| 技术 | 选型 | 理由 |
|------|------|------|
| 语言版本 | **Go 1.22+** | 并发好、单二进制、内存占用极低（契合轻量化） |
| Web 框架 | **chi**（推荐）或 Gin | chi 轻量、标准库风格、中间件生态好；Gin 更流行、文档多 |
| DeepSeek 客户端 | 自写 `net/http` 客户端（OpenAI 兼容协议，约 100 行）或 `github.com/sashabaranov/go-openai` | 依赖少 = 镜像小 |
| 配置管理 | 环境变量 + `godotenv` | 12-Factor，适合 Docker |
| 日志 | 标准库 `log/slog` | Go 1.21+ 内置，结构化日志，零依赖 |
| 缓存 | **内存 ristretto/bigcache**（单机）→ **Redis**（多实例，用 `go-redis/v9`） | 单机先用内存缓存，Docker Compose 再挂 Redis |
| 本地术语库 | **SQLite（`modernc.org/sqlite`，纯 Go 免 CGO）** 或 `embed` 嵌入 JSON/CSV | 纯 Go SQLite 让 Docker 镜像更简单 |
| 限流 | `golang.org/x/time/rate` | 防止滥用、控制 API 成本 |
| 测试 | 标准库 `testing` + `net/http/httptest` | 无额外依赖 |

### 3.3 基础设施与部署

| 技术 | 用途 |
|------|------|
| **Docker**（多阶段构建） | 后端容器化：`golang:1.22-alpine` 编译 → `alpine`/`distroless` 运行 |
| **docker-compose** | 一键编排 `app` + `redis` |
| Caddy / Nginx（可选） | HTTPS 反向代理（生产环境插件访问后端需要 HTTPS） |
| GitHub / Gitee | 版本管理 |

### 3.4 关键选型说明

- **为什么需要 Go 后端？** 三大理由：
  1. **API Key 安全**：DeepSeek Key 绝不能放进浏览器插件（可被用户提取）。由后端持有并转发。
  2. **缓存与词典**：在服务端统一缓存、统一术语库，所有用户共享命中率。
  3. **可扩展**：将来可加鉴权、用量统计、限流、多模型路由、本地推理切换。
- **HTTPS 要求**：生产环境中 content script 向后端 fetch，后端必须是 HTTPS（或开发时用 `localhost`）。这是上线前必须解决的关键点（§8 风险 1）。

---

## 4. 文件树结构

```
D:\GolandProject\SearcherTool\
├── extension/                        # ① 浏览器插件（前端）
│   ├── package.json
│   ├── tsconfig.json
│   ├── wxt.config.ts                 # WXT 构建配置
│   ├── .env.development              # 开发环境：后端地址（localhost）
│   ├── .env.production               # 生产环境：后端 HTTPS 地址
│   ├── entrypoints/                  # WXT 约定目录（入口）
│   │   ├── content/
│   │   │   ├── index.ts              # 划词监听主逻辑
│   │   │   ├── selector.ts           # 选择文本捕获/边界判断
│   │   │   ├── bubble.ts             # 浮动气泡按钮
│   │   │   └── panel.tsx             # 浮动解释面板（Preact）
│   │   ├── background/
│   │   │   └── index.ts              # Service Worker：转发请求、SSE、缓存
│   │   ├── popup/
│   │   │   ├── index.html
│   │   │   └── App.tsx               # 弹窗（快捷开关、今日查询数）
│   │   └── options/
│   │       ├── index.html
│   │       └── App.tsx               # 设置页（后端地址、语言、模型、提示词）
│   ├── components/                   # 共享 UI 组件
│   │   ├── LoadingDots.tsx
│   │   └── ExplanationCard.tsx       # 解释结果卡片
│   ├── shared/                       # 前后端共享的类型定义
│   │   ├── types.ts                  # ExplainRequest / ExplainResponse / SSE 事件
│   │   └── constants.ts
│   ├── assets/                       # 图标（16/32/48/128）
│   │   └── icon.png
│   └── public/                       # 静态资源
│
├── server/                           # ② Go 后端（代理层）
│   ├── go.mod
│   ├── go.sum
│   ├── cmd/
│   │   └── server/
│   │       └── main.go               # 入口：加载配置、启动 HTTP 服务
│   ├── internal/                     # 内部包（不对外暴露）
│   │   ├── api/                      # HTTP 层
│   │   │   ├── router.go             # 路由注册、中间件（CORS、限流、日志）
│   │   │   ├── handler_explain.go    # POST /api/v1/explain 处理
│   │   │   ├── handler_health.go     # GET /healthz 健康检查
│   │   │   ├── middleware.go         # 中间件
│   │   │   └── response.go           # 统一响应封装
│   │   ├── pipeline/                 # 查询管线（核心：词典→缓存→LLM）
│   │   │   ├── pipeline.go           # 管线编排
│   │   │   └── pipeline_test.go
│   │   ├── llm/                      # LLM 客户端
│   │   │   ├── deepseek.go           # DeepSeek 客户端（OpenAI 兼容）
│   │   │   ├── stream.go             # SSE 流式解析
│   │   │   └── deepseek_test.go
│   │   ├── prompt/                   # 提示词工程
│   │   │   ├── system.go             # 系统提示词模板
│   │   │   ├── build.go              # 根据参数拼装 messages
│   │   │   └── templates/            # 提示词模板文件（可热更新）
│   │   │       └── academic_zh.txt
│   │   ├── cache/                    # 缓存抽象
│   │   │   ├── cache.go              # 接口定义
│   │   │   ├── memory.go             # 内存实现（ristretto）
│   │   │   └── redis.go              # Redis 实现（可选）
│   │   ├── glossary/                 # 本地术语库
│   │   │   ├── glossary.go           # 查询接口
│   │   │   ├── sqlite.go             # SQLite 实现
│   │   │   └── seed.go               # 种子数据导入
│   │   ├── config/                   # 配置
│   │   │   └── config.go             # 环境变量解析
│   │   └── model/                    # 数据模型
│   │       ├── explain.go            # ExplainRequest / ExplainResponse
│   │       └── term.go               # 术语条目
│   ├── data/                         # 数据文件
│   │   ├── glossary.db               # 术语库（可 .gitignore）
│   │   └── seed_terms.csv            # 种子术语（CSV）
│   └── .env.example                  # 环境变量示例
│
├── deploy/                           # ③ 部署
│   ├── Dockerfile                    # 多阶段构建
│   ├── docker-compose.yml            # app + redis
│   ├── Caddyfile                     # HTTPS 反代（可选）
│   └── .env                          # 生产环境变量（不进 git）
│
├── docs/                             # ④ 文档
│   ├── PLAN.md                       # 本计划书
│   ├── API.md                        # 接口契约文档
│   ├── PROMPT.md                     # 提示词设计与调优记录
│   └── DEPLOY.md                     # 部署手册
│
├── .gitignore
├── Makefile                          # 常用命令：make dev / make build / make docker
└── README.md                         # 项目说明与快速开始
```

> 说明：`extension/shared` 与 `server/internal/model` 中的类型要保持**契约一致**，建议以 `docs/API.md` 为唯一权威，两端各自实现并做联调测试。

---

## 5. 核心功能与关键实现点

### 5.1 划词捕获（content script）

**目标**：准确捕获用户划选的文本，忽略误触（点击、拖拽页面元素）。

实现要点：

1. 监听 `document` 的 `mouseup` 事件（而非 `selectionchange`，后者触发过频）。
2. 用 `window.getSelection()` 获取选中文本：
   - 过滤：空串、纯空白、长度 < 2 或 > 500（可配置）、包含换行的超长段。
   - 判断选区是否在可编辑区域（input/textarea/contenteditable）内，若是则忽略。
3. **防抖 debounce**（如 150ms）：避免快速多次划选导致重复请求。
4. 在选区末端获取 `getBoundingClientRect()` 定位，用于放置气泡按钮。
5. 页面滚动、点击空白处时隐藏气泡/面板。

**掌握技术**：DOM Selection API、事件委托、debounce/throttle、坐标系定位。

### 5.2 浮动气泡 + 解释面板

**气泡按钮**：划词后在选区尾部显示一个小图标（🔍 / 词典图标）。

- 用 `position: fixed` 定位（配合页面滚动位置计算）。
- 点击气泡 → 弹出解释面板。

**解释面板**：

- 使用 **Shadow DOM** 隔离样式，避免被网页 CSS 污染，也避免污染网页。
- 面板内容：
  - 术语原文（可点击复制/朗读）
  - 中文释义（重点，加粗）
  - 英文解释（学术语境）
  - 学科领域标签（如 `[计算机科学] [机器学习]`）
  - 例句（可选）
  - 相关概念（可选）
  - 来源标识（词典命中 / LLM 生成 / 缓存）
- 支持：复制、重新解释、切换目标语言、关闭（Esc / 点击外部）。

**掌握技术**：Shadow DOM、Preact/TSX、拖拽定位、Portal。

### 5.3 通信链路（插件内部）

```
content script ──sendMessage──▶ background SW ──fetch──▶ Go 后端
content script ◀──SSE 流式数据── background SW ◀──SSE── Go 后端
```

实现要点：

1. 请求都由 **background service worker** 发起（避免 content script 受页面 CSP 限制）。
2. MV3 中 SW 可能被休眠，注意：SSE 长连接期间 SW 会保持活跃；超时需设合理值。
3. content 与 background 之间用 `chrome.runtime.sendMessage` + 消息 ID 关联请求/响应。
4. 流式数据逐段转发：background 收到 SSE `delta` 事件 → 转发给 content → 面板逐字渲染。
5. 用 `chrome.storage.sync/local` 保存设置（后端地址、语言、模型）。

**掌握技术**：Chrome Extension MV3 消息机制、Service Worker 生命周期、chrome.storage、SSE 事件流。

### 5.4 后端接口设计（API 契约，详见 docs/API.md）

**核心接口：**

```
POST /api/v1/explain
Content-Type: application/json

请求体：
{
  "text": "attention mechanism",       // 划选文本（必填）
  "context": "In this paper, we ...",   // 上下文（可选，增强理解，截断到 2000 字符）
  "lang": "en",                         // 源语言（auto 可自动检测）
  "target_lang": "zh",                  // 解释语言
  "domain": "cs"                        // 学科提示（可选：cs/bio/med/...）
}
```

**响应（两种模式）：**

1. **命中词典/缓存**（非流式，一次返回）：
```json
{
  "cached": true,
  "source": "glossary",          // glossary | cache | llm
  "data": {
    "term": "attention mechanism",
    "definition_zh": "注意力机制",
    "definition_en": "A technique that lets a model focus on ...",
    "domain": ["机器学习", "深度学习"],
    "example": "...",
    "related": ["self-attention", "Transformer"]
  },
  "latency_ms": 3
}
```

2. **LLM 流式返回（SSE）**：
```
event: meta
data: {"source":"llm","cached":false}

event: delta
data: {"content":"注意力机制是一种"}

event: done
data: {"usage":{"prompt_tokens":120,"completion_tokens":80}}
```

**其他接口：**
- `GET /healthz` —— 健康检查（Docker 探针）
- `GET /api/v1/stats` —— 命中率统计（可选，便于观察轻量化效果）

**掌握技术**：RESTful 设计、SSE、JSON Schema、curl/Postman 联调。

### 5.5 LLM 接入（DeepSeek）

**DeepSeek 关键信息：**
- Base URL：`https://api.deepseek.com`（**OpenAI 兼容协议**，可用 OpenAI SDK 调用）
- 模型：`deepseek-chat`（V3，快、便宜，默认）、`deepseek-reasoner`（R1，深度推理，慢、贵）
- 认证：`Authorization: Bearer <DEEPSEEK_API_KEY>`

实现要点：

1. 自写轻量客户端（约 100 行）：
   - `POST {base}/chat/completions`，`stream: true` 时解析 SSE。
   - 结构体定义请求/响应（`model`, `messages`, `temperature`, `max_tokens`, `stream`）。
2. 参数策略（轻量化）：
   - `model = deepseek-chat`（默认）
   - `temperature = 0.3`（解释类任务要稳定、少幻觉）
   - `max_tokens = 300`（控制长度，降低延迟和成本）
3. **流式解析**：逐行读 `data: {...}`，提取 `choices[0].delta.content`，转发为 SSE `delta` 事件。
4. **超时与重试**：单次请求超时（如 20s）、失败重试 1 次、限流退避。
5. **扩展点**：把 LLM 客户端抽象成接口 `type LLM interface { ChatStream(...) }`，未来可无缝替换为 OpenAI / 本地 Ollama。

**掌握技术**：OpenAI 兼容 API、SSE 协议解析、Go `net/http` + `bufio.Scanner`、context 超时控制。

### 5.6 轻量化 + 特殊化策略（本项目核心，重点阅读）

#### 5.6.1 查询管线（三级命中，越靠前越省）

```
第①级  本地术语库（SQLite/CSV）   → 命中即返回，0 次 LLM 调用，<5ms
第②级  缓存（内存/Redis）        → 命中即返回，0 次 LLM 调用，<10ms
第③级  LLM（DeepSeek）           → 生成，结果写回缓存，1–3s
```

- **第①级**：预置常用学术术语/缩写（如 API、SOTA、ablation、latent、fine-tuning、self-attention、P-value、置信区间……），CSV 导入 SQLite。目标：覆盖 30%+ 高频查询。
- **第②级**：缓存 key = `sha256(规范化文本 + 目标语言 + 学科)`，TTL 默认 7 天。同实验室/团队共享缓存时命中率更高。
- **第③级**：LLM 兜底。

#### 5.6.2 提示词特殊化（"特殊化处理"的核心）

为"学术术语解释"定制 system prompt，而非通用聊天：

```
你是一名学术文献阅读助手。用户会划选一段学术术语/缩写/短语。
请结合上下文给出精炼解释，严格按 JSON 输出：

{
  "definition_zh": "中文释义（一句话，≤50字）",
  "definition_en": "英文解释（一句话）",
  "domain": ["学科领域标签"],
  "example": "1个简洁例句（可选）",
  "related": ["1-3个相关概念"]
}

规则：
1. 优先解释该术语在当前上下文中的具体含义，而非泛泛定义。
2. 缩写先给全称，再解释。
3. 若文本不是术语而是普通句子，给出简洁翻译+要点。
4. 不编造，不确定时明确说"存疑"。
```

要点：
- **结构化输出**（JSON）便于前端渲染 + 缓存校验。
- **限制长度**（≤50 字）→ 直接降低 token 消耗与延迟。
- **结合上下文** → 提升学术场景准确度（这是普通词典做不到的差异化）。
- 模板放 `server/internal/prompt/templates/`，支持**热更新/自定义**（用户可在设置页修改）。

#### 5.6.3 其他轻量化手段

| 手段 | 效果 |
|------|------|
| 上下文截断（context ≤ 2000 字符） | 降低 prompt token |
| 输出 max_tokens=300 | 降低 completion token 与延迟 |
| 默认 deepseek-chat（非 reasoner） | 更快更便宜 |
| 缓存命中不调 LLM | 省成本、省时间 |
| 流式输出 | 首字延迟低，体验流畅 |
| Go 后端本身极轻（~15MB 内存） | 本机资源占用极小 |
| 限制并发 + 限流 | 保护后端、控制成本 |

### 5.7 缓存策略细节

- **key 设计**：`explain:{hash}:{targetLang}`，value = JSON 序列化的解释结果。
- **归一化**：小写、去多余空格，使 "Attention Mechanism" 与 "attention mechanism" 命中同一缓存。
- **TTL**：默认 7 天（学术术语含义稳定）。
- **容量**：内存缓存设上限（如 10000 条，LRU 淘汰）；Redis 可设 maxmemory。
- **统计**：记录 hit/miss，暴露 `/api/v1/stats`，用数据验证轻量化效果。

### 5.8 安全与鉴权

1. **API Key 只存后端**，通过环境变量注入，绝不进前端/仓库。
2. 后端加**可选访问令牌**：插件设置里填一个共享 token，后端校验（防陌生人薅你的 DeepSeek Key）。
3. **限流**：每 IP / 每 token 限速（如 30 次/分钟）。
4. **输入校验**：长度限制、拒绝非文本、防 prompt 注入（system 提示词强约束，用户输入只作为 data）。
5. **HTTPS**：生产环境强制（见 §8 风险 1）。

---

## 6. 分阶段实施计划

> 每阶段都给出【要做的事】和【需掌握的技术】。建议按顺序推进，每阶段可独立验收。

### Phase 0：环境准备与知识储备（1–2 天）

**要做的事：**
1. 安装 Go 1.22+、Node.js 20+、Docker Desktop、VS Code（装 Go 和 WXT/TS 插件）。
2. 注册 DeepSeek 平台，获取 API Key，充值少量额度用于测试。
3. 建仓库 `SearcherTool`，写 `.gitignore`、`README.md`。
4. 跑通一个最小 Demo：curl 调用 DeepSeek `/chat/completions`，确认 Key 有效。
5. 通读 WXT 官方文档（quick start）和 Chrome MV3 文档。

**需掌握的技术：**
- Go 环境与 `go mod` 使用
- DeepSeek API 的 curl 调用
- Chrome 开发者模式加载未打包插件

**验收：** 能用 curl 成功拿到 DeepSeek 对某个术语的解释。

---

### Phase 1：浏览器插件 MVP（划词 → 气泡 → 面板）（3–5 天）

**要做的事：**
1. 用 WXT 初始化插件项目（`extension/`）。
2. 实现 content script：划词捕获、过滤、定位（§5.1）。
3. 实现浮动气泡按钮（§5.2）。
4. 实现解释面板：先用**假数据/mock**渲染（Shadow DOM + Preact）。
5. 实现关闭、复制、Esc 等基础交互。
6. 在 Chrome `chrome://extensions` 加载测试。

**需掌握的技术：**
- WXT 项目结构与热更新
- TypeScript 基础
- Preact 组件与 Shadow DOM
- DOM Selection API、事件与定位

**验收：** 在任意网页划词能弹出气泡，点开显示 mock 解释面板，交互正常。

---

### Phase 2：Go 后端骨架（2–3 天）

**要做的事：**
1. 初始化 `server/` 模块，搭好 `cmd/server` + `internal/` 目录。
2. 实现配置加载（`config.go`，环境变量）。
3. 实现 chi 路由 + 中间件（日志、CORS、恢复、限流骨架）。
4. 实现 `GET /healthz` 和 `POST /api/v1/explain`（先返回固定 JSON）。
5. 写单元测试（`handler_health`、`handler_explain` 用 `httptest`）。

**需掌握的技术：**
- chi 路由与中间件
- Go 结构体 tag 与 JSON 编解码
- `log/slog` 结构化日志
- `testing` + `httptest` 单元测试

**验收：** `curl localhost:8080/healthz` 返回 OK；`curl -X POST .../explain` 返回固定 JSON；测试通过。

---

### Phase 3：接入 DeepSeek + 提示词（2–4 天）

**要做的事：**
1. 实现 `internal/llm/deepseek.go`：非流式 + 流式调用。
2. 实现 `internal/prompt/`：加载 system 提示词模板，拼装 messages。
3. 实现 `handler_explain.go`：解析请求 → 调 LLM → 返回 JSON 或 SSE。
4. 用 curl 验证流式 SSE 输出正常。
5. 编写提示词调优实验：对比不同 prompt 的准确度/长度，记录到 `docs/PROMPT.md`。

**需掌握的技术：**
- OpenAI 兼容 chat completions API
- SSE 协议与 Go 流式解析（`bufio.Scanner`）
- Go `context` 超时与取消
- 提示词工程（结构化输出、few-shot）

**验收：** 后端能对任意术语返回符合 JSON 结构的解释，流式输出正常。

---

### Phase 4：前端 × 后端联调（2–3 天）

**要做的事：**
1. background service worker 实现请求转发 + SSE 接收。
2. content 面板接入真实接口，逐字渲染流式结果。
3. 处理错误态（超时、限流、网络失败）与加载态。
4. 实现设置页（后端地址、目标语言、模型、提示词覆盖）。
5. 定义并冻结 `docs/API.md` 接口契约，前后端类型对齐。

**需掌握的技术：**
- MV3 background 与 content 消息通信
- chrome.storage 配置持久化
- 前端 SSE（fetch + ReadableStream 解析）
- 错误处理与状态机（loading / streaming / done / error）

**验收：** 划词 → 气泡 → 点击 → 面板流式显示真实 LLM 解释，全链路可用。

---

### Phase 5：轻量化落地（词典 + 缓存 + 统计）（2–4 天）

**要做的事：**
1. 实现 `internal/glossary/`：SQLite + CSV 种子数据导入（整理 200–500 条高频学术术语）。
2. 实现 `internal/cache/`：内存缓存（ristretto），定义接口。
3. 实现 `internal/pipeline/`：三级命中管线（词典→缓存→LLM）。
4. 接入 `/api/v1/stats` 统计命中率。
5. 前端展示来源标识（词典/缓存/LLM），让用户感知速度差异。
6. 压测验证：同一术语第二次查询应 <10ms。

**需掌握的技术：**
- 纯 Go SQLite（modernc.org/sqlite）
- 缓存设计（key 归一化、TTL、LRU）
- 管线模式与依赖注入
- 简单基准测试（`go test -bench`）

**验收：** 词典与缓存命中时 0 次 LLM 调用；`/stats` 能反映命中率；重复查询延迟显著降低。

---

### Phase 6：Docker 部署（2–3 天）

**要做的事：**
1. 编写多阶段 `Dockerfile`（builder → 精简运行镜像）。
2. 编写 `docker-compose.yml`（app + redis，redis 作为缓存可选项）。
3. 镜像瘦身：最终镜像目标 < 30MB（alpine 或 distroless）。
4. 编写 `docs/DEPLOY.md` 部署手册。
5. （生产）用 Caddy 配置 HTTPS 反代，解决插件跨域访问 HTTPS 问题。
6. 编写 `Makefile`：`make dev` / `make build` / `make docker` / `make up`。

**需掌握的技术：**
- Dockerfile 多阶段构建
- docker-compose 编排
- 镜像瘦身技巧（distroless、静态编译 `CGO_ENABLED=0`）
- Caddy 自动 HTTPS

**验收：** 一台干净机器上 `docker compose up -d` 即可跑起后端；插件配置生产地址后全链路可用。

---

### Phase 7：测试、打磨与发布（3–5 天）

**要做的事：**
1. 补充测试：后端单测 + 管线测试 + 前端手动测试清单（不同网页类型：普通网页、arXiv、PDF viewer 的限制）。
2. 体验打磨：面板动画、快捷键、深色模式、多语言。
3. 性能与成本：记录 token 消耗、命中率、P50/P95 延迟。
4. 打包插件（WXT 一键打包 zip），准备 Chrome Web Store / Edge 商店上架材料。
5. 写 README（快速开始、截图、架构说明）。

**需掌握的技术：**
- 测试覆盖率与基准
- WXT 打包发布流程
- 浏览器商店上架要求（隐私政策、截图规范）

**验收：** 测试通过、打包成功、商店提交材料齐备。

---

## 7. 里程碑与验收标准

| 里程碑 | 阶段 | 验收标准 |
|--------|------|----------|
| M1 插件原型 | Phase 1 | 划词弹气泡 + mock 面板 |
| M2 后端可用 | Phase 2–3 | 后端返回 LLM 结构化解释，SSE 正常 |
| M3 全链路 MVP | Phase 4 | 划词到真实解释端到端打通 |
| M4 轻量化 | Phase 5 | 词典/缓存命中不调 LLM，命中率可统计 |
| M5 可部署 | Phase 6 | docker compose 一键部署，HTTPS 可用 |
| M6 可发布 | Phase 7 | 测试通过、打包成功、材料齐备 |

**总工期估算：** 约 3–5 周（全职）；业余时间约 6–10 周。

---

## 8. 风险与应对

| # | 风险 | 影响 | 应对 |
|---|------|------|------|
| 1 | **生产环境需要 HTTPS**，否则 content script 无法访问后端 | 上线阻断 | 用 Caddy/Nginx 自动 HTTPS；开发期用 localhost 豁免；提前在 Phase 6 验证 |
| 2 | PDF 阅读器（浏览器内置 PDF viewer）中 content script 默认无法注入 | 部分文献场景失效 | 做"右键菜单查词"兜底 + 提示用户使用浏览器 PDF 的复制；或引导用网页版阅读 |
| 3 | LLM 输出不稳定（格式/幻觉） | 解释质量差 | 强约束 JSON + 温度调低 + 失败重试 + "不确定则存疑"规则 + few-shot 示例 |
| 4 | DeepSeek 成本随用量增长 | 成本失控 | 三级缓存 + 限流 + max_tokens 限制 + 用量统计监控 |
| 5 | API Key 泄露 | 资金损失 | Key 仅存后端环境变量、可选访问令牌、限流、HTTPS |
| 6 | MV3 Service Worker 被休眠导致 SSE 中断 | 流式中断 | 保持 SSE 期间活跃、合理超时、断线重连、必要时降级为非流式 |
| 7 | 术语库覆盖不足 | 缓存命中率低 | 定期扩充种子术语、可做成"用户自定义术语导入"功能 |

---

## 9. 学习资源清单

**浏览器插件：**
- WXT 官方文档：https://wxt.dev
- Chrome 扩展官方文档（MV3）：https://developer.chrome.com/docs/extensions
- Chrome API 参考（storage/messaging）：https://developer.chrome.com/docs/extensions/reference/api

**Go：**
- Go 官方教程：https://go.dev/tour
- chi 路由：https://github.com/go-chi/chi
- Go 并发/context：官方 blog《Go Concurrency Patterns》

**DeepSeek / LLM：**
- DeepSeek API 文档：https://api-docs.deepseek.com
- OpenAI Chat Completions 协议（兼容参考）：https://platform.openai.com/docs/api-reference/chat
- 提示词工程指南：https://platform.openai.com/docs/guides/prompt-engineering

**Docker：**
- Docker 多阶段构建：https://docs.docker.com/build/building/multi-stage/
- Caddy 自动 HTTPS：https://caddyserver.com

---

## 附：建议的第一步行动

1. 今天：装环境 + 申请 DeepSeek Key + curl 打通一次 API。
2. 明天：`wxt init` 初始化插件，跑通划词气泡。
3. 本周：搭 Go 后端骨架，跑通 `/healthz`。

> 本计划按"最小可用 → 逐步增强"设计，每个 Phase 都有可交付物，建议严格按顺序推进，遇到卡点优先回到当前 Phase 的验收标准。
