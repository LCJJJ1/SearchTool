# SearcherTool

> 划词即解释的**学术术语阅读助手** —— 在论文、arXiv、PubMed 等页面划选术语，弹出气泡 → 点开面板，拿到**结合上下文**的中文释义、英文解释、学科标签与相关概念。

灵感来自沙拉查词（SaladDict），差异在于：解释由 LLM（DeepSeek）生成，面向学术语境做提示词特化，并配轻量 Go 代理层做缓存与密钥保护。

**当前状态**：Phase 2 完成 —— 扩展端 Phase 1 mock 链路可运行，Go 后端骨架（`/health`、`/api/v1/explain` 占位）可运行；下一步 Phase 3 接入 DeepSeek。详见 [进度](#6-进度) 与 [docs/PLAN.md](docs/PLAN.md)。

---

## 1. 核心特性

| 特性 | 说明 |
|------|------|
| 划词即用 | `mouseup` 捕获选区 → 气泡按钮 → 浮层面板（Shadow DOM 隔离样式），不打断阅读 |
| 上下文感知 | 把所在段落一并送给模型，解释"这篇论文里"的含义，而非泛泛词典义 |
| 结构化输出 | 强约束 JSON：`definition_zh` / `definition_en` / `domain` / `example` / `related` |
| 三级缓存 | 本地术语库 → 缓存 → LLM，命中前两级时 **0 次 LLM 调用**、毫秒级返回 |
| 密钥不外泄 | DeepSeek Key 只存在 Go 后端环境变量中，浏览器插件永远拿不到 |
| 轻量 | 推理在 DeepSeek 云端；本地仅一个 ~15MB 常驻的 Go 服务 |

---

## 2. 架构

```
┌──────────────────── 浏览器扩展（extension/，WXT + MV3 + Preact）─────────────┐
│  Content Script：选区捕获 / 气泡 / Shadow DOM 面板                          │
│        ↕ chrome.runtime.sendMessage (EXPLAIN / EXPLAIN_RESULT / ERROR)      │
│  Background Service Worker：请求编排、SSE 转发、错误处理                     │
│        ↕ fetch                                                             │
└───────────────────────────────────┬────────────────────────────────────────┘
                                    │ HTTP / SSE
┌───────────────────────────────────▼────────────────────────────────────────┐
│  Go 后端（server/，Gin）                                                   │
│  POST /api/v1/explain → ①术语库 → ②缓存 → ③LLM                            │
│  模块：api / pipeline / llm / prompt / glossary / cache / config           │
└───────────────────────────────────┬────────────────────────────────────────┘
                                    │ OpenAI 兼容协议
                            ┌───────▼────────┐
                            │    DeepSeek    │
                            └────────────────┘
```

**为什么必须有后端**：① Key 放插件里等于公开；② 缓存与术语库需跨用户共享才有效；③ 未来要加鉴权、限流、用量统计、本地模型切换。

---

## 3. 仓库结构

```
SearcherTool/
├── extension/                  # 浏览器插件（WXT + TypeScript + Preact）
│   ├── entrypoints/
│   │   ├── background/index.ts # Service Worker：接收 EXPLAIN，当前返回 mock 数据
│   │   ├── content/            # index.ts 主流程 / selector.ts 选区 / bubble.ts 气泡 / panel.tsx 面板
│   │   └── popup/              # index.html + main.tsx + style.css
│   ├── components/
│   │   └── ExplanationCard.tsx # 解释结果卡片
│   ├── shared/types.ts         # 与后端对齐的类型 + 消息协议
│   ├── wxt.config.ts           # WXT 配置（preact preset、manifest）
│   └── package.json
├── server/                     # Go 代理服务（Gin）
│   ├── cmd/server/main.go      # 入口
│   ├── internal/
│   │   ├── api/                # router / handler_explain / handler_health / middleware / response + 测试
│   │   ├── config/config.go    # 环境变量加载
│   │   ├── model/explain.go    # 请求/响应模型
│   │   └── cache/ glossary/ llm/ pipeline/ prompt/   # 预留（Phase 3/5）
│   ├── data/                   # 术语库种子数据（Phase 5）
│   ├── go.mod / go.sum
│   └── .env.example            # 环境变量模板（复制为 .env 后填 Key）
├── deploy/                     # Dockerfile / docker-compose / Caddy（Phase 6）
├── docs/
│   ├── PLAN.md                 # 项目计划书
│   ├── API.md                  # 接口契约（唯一权威）
│   └── WXT-MV3-NOTES.md        # WXT 快速开始 + Chrome MV3 要点笔记
├── scripts/smoke-deepseek.sh   # DeepSeek Key 冒烟测试
├── .gitignore
└── README.md
```

> 仓库根目录**没有** `package.json` / `node_modules`：所有前端命令都在 `extension/` 下执行。

---

## 4. 环境要求

| 工具 | 版本 | 说明 |
|------|------|------|
| Go | 1.22+ | `go version` 自检（开发机 1.26.1） |
| Node.js | 20+ | WXT 要求（开发机 v22.22.2） |
| npm / pnpm | 任意 | 用于扩展依赖 |
| Git | 任意 | 版本管理 |
| Chrome / Edge | 最新版 | 开发者模式加载未打包扩展 |
| Docker Desktop | 可选 | Phase 6 部署时才需要 |

---

## 5. 快速开始

### Step 1 · 获取代码

```bash
git clone https://github.com/LCJJJ1/SearchTool.git SearcherTool
cd SearcherTool
```

### Step 2 · 配置 DeepSeek Key（**不要提交 .env**）

1. 到 <https://platform.deepseek.com/api_keys> 创建 API Key（形如 `sk-xxxxxxxx`），并充值少量额度。
2. 生成本地配置文件：

```bash
cp server/.env.example server/.env
```

3. 编辑 `server/.env`，填入：

```ini
DEEPSEEK_API_KEY=sk-你的真实key
```

> `.env` 已被 `.gitignore` 忽略；只有不含密钥的 `.env.example` 会入库。
> ⚠️ 当前 `server/internal/config/config.go` 读取的变量名是 `DEEP_SEEK_BASE_KEY`，与 `.env.example` 中的 `DEEPSEEK_API_KEY` 不一致，接入 DeepSeek 前需统一（见 [docs/API.md §6](docs/API.md#6-服务端环境变量serverenv)）。

### Step 3 · 冒烟测试：确认 Key 有效

**推荐**：用仓库内脚本，自动读 `server/.env`、打印状态码与响应、给出判定结论。

```bash
bash scripts/smoke-deepseek.sh
bash scripts/smoke-deepseek.sh "ablation study"   # 换个术语
```

预期输出结尾：

```
[INFO] http_code: 200
[PASS] Key 有效，DeepSeek /chat/completions 调用成功 ✅
```

**或者手动 curl**（bash / Git Bash）：

```bash
curl https://api.deepseek.com/chat/completions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $DEEPSEEK_API_KEY" \
  -d '{"model":"deepseek-chat","messages":[{"role":"user","content":"Explain: attention mechanism"}],"temperature":0.3,"max_tokens":200}'
```

PowerShell（注意用 `curl.exe`，否则 `curl` 会命中 `Invoke-WebRequest` 别名）：

```powershell
$body = '{"model":"deepseek-chat","messages":[{"role":"user","content":"Explain: attention mechanism"}],"temperature":0.3,"max_tokens":200}'
curl.exe https://api.deepseek.com/chat/completions -H "Content-Type: application/json" -H "Authorization: Bearer $env:DEEPSEEK_API_KEY" -d $body
```

**结果对照**：

| HTTP | 含义 | 处理 |
|------|------|------|
| `200` | Key 有效，链路通 | ✅ 通过 |
| `401` | Key 无效 / 拼错 / 已删除 | 重新生成 Key，检查是否多了空格或引号 |
| `402` | 余额不足 | 平台充值 |
| `422` | 参数错误 | 检查 model 名与 JSON 格式 |
| `429` | 限流 | 稍后重试 |

### Step 4 · 启动扩展开发环境

```bash
cd extension
npm install        # 首次需要；已装过可跳过（postinstall 会自动 wxt prepare）
npm run dev        # WXT 自动起一个加载了插件的 Chrome
```

- 在任意网页划选一段文字（≥2 字符），会出现气泡按钮，点击即弹出解释面板（当前为 **mock** 数据，延迟 300ms）。
- 手动加载：`chrome://extensions` → 打开「开发者模式」→「加载已解压的扩展程序」→ 选 `extension/.output/chrome-mv3`。
- 构建 / 打包：`npm run build`（产物在 `extension/.output/chrome-mv3/`）、`npm run zip`。

### Step 5 · 启动后端

```bash
cd server
go mod tidy
go run ./cmd/server
```

另开一个终端验证：

```bash
curl http://localhost:8080/health
# {"status":"ok"}

curl -X POST http://localhost:8080/api/v1/explain \
  -H "Content-Type: application/json" \
  -d '{"text":"attention mechanism"}'
```

运行测试：

```bash
cd server && go test ./...
```

> 接口细节与字段说明见 [docs/API.md](docs/API.md)。

---

## 6. 进度

| Phase | 内容 | 状态 |
|-------|------|------|
| 0 | 环境准备、仓库骨架、DeepSeek Key 冒烟测试 | ✅ 完成 |
| 1 | 扩展 MVP：划词 → 气泡 → 面板（**mock** 链路） | ✅ 完成 |
| 2 | Go 后端骨架：Gin 路由 + `/health` + `/api/v1/explain` 占位 + 单测 | ✅ 完成 |
| 3 | 接入 DeepSeek + 提示词特化 + SSE | ⬜ 未开始 |
| 4 | 前后端联调：background → 后端，流式渲染 | ⬜ 未开始 |
| 5 | 轻量化：术语库 + 缓存 + 命中率统计 | ⬜ 未开始 |
| 6 | Docker 部署 + HTTPS 反代 | ⬜ 未开始 |
| 7 | 测试打磨 + 商店上架材料 | ⬜ 未开始 |

### 已知待办 / 不一致（进入 Phase 3 前处理）

- [ ] **字段名**：后端 `ExplainData` 的中文释义 tag 为 `definition`，前端 `shared/types.ts` 用的是 `definition_zh`，需统一（建议 `definition_zh`）
- [ ] **环境变量名**：`config.go` 读 `DEEP_SEEK_BASE_KEY`，`.env.example` 写的是 `DEEPSEEK_API_KEY`，需统一
- [ ] **健康检查路径**：PLAN 写 `/healthz`，代码实现为 `/health`，文档已按代码描述
- [ ] `server/internal/{llm,prompt,cache,glossary,pipeline}/` 目前只有占位，尚未写实现
- [ ] 前端 background 仍返回 mock 数据，尚未调用后端

---

## 7. 文档

| 文件 | 内容 |
|------|------|
| [docs/PLAN.md](docs/PLAN.md) | 项目计划书：架构、技术选型、分阶段实施、风险 |
| [docs/API.md](docs/API.md) | 前后端接口契约（请求/响应、错误码、消息协议、环境变量） |
| [docs/WXT-MV3-NOTES.md](docs/WXT-MV3-NOTES.md) | WXT 快速开始 + Chrome MV3 要点笔记 |

---

## 8. 安全约定（务必遵守）

1. **Key 只进后端**：任何情况下不把 `DEEPSEEK_API_KEY` 写进 `extension/`、不写进代码常量、不提交 `.env`。
2. **提交前自检**：`git diff --cached` 里出现 `sk-` 开头的字符串，立刻撤回。
3. **误提交了怎么办**：立即到平台**吊销并重新生成** Key —— 历史 commit 里删掉不等于安全。
4. **生产环境**：插件访问后端走 HTTPS；后端加访问令牌 + 限流，防止别人薅你的额度。

---

## 9. 参考

- WXT 官方文档：<https://wxt.dev>
- Chrome MV3 文档：<https://developer.chrome.com/docs/extensions>
- DeepSeek API：<https://api-docs.deepseek.com>
