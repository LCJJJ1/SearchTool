# SearcherTool

> 划词即解释的**学术术语阅读助手** —— 在论文、arXiv、PubMed 等页面划选术语，弹出气泡 → 点开面板，拿到**结合上下文**的中文释义、英文解释、学科标签与相关概念。

灵感来自沙拉查词（SaladDict），差异在于：解释由 LLM（DeepSeek）生成，面向学术语境做提示词特化，并配轻量 Go 代理层做缓存与密钥保护。

**状态**：Phase 0（环境与骨架）进行中 · 详见 [docs/PLAN.md](docs/PLAN.md)

---

## 1. 核心特性

| 特性 | 说明 |
|------|------|
| 划词即用 | `mouseup` 捕获选区 → 气泡按钮 → 浮层面板，不打断阅读 |
| 上下文感知 | 把所在段落一并送给模型，解释"这篇论文里"的含义，而非泛泛词典义 |
| 结构化输出 | 强约束 JSON：`definition_zh` / `definition_en` / `domain` / `example` / `related` |
| 三级缓存 | 本地术语库 → 缓存 → LLM，命中前两级时 **0 次 LLM 调用**、毫秒级返回 |
| 密钥不外泄 | DeepSeek Key 只存在 Go 后端环境变量中，浏览器插件永远拿不到 |
| 轻量 | 推理在 DeepSeek 云端；本地仅一个 ~15MB 常驻的 Go 服务 |

---

## 2. 架构

```
┌──────────────────── 浏览器扩展（extension/，WXT + MV3）────────────────────┐
│  Content Script：选区捕获 / 气泡 / Shadow DOM 面板                          │
│        ↕ chrome.runtime.sendMessage                                        │
│  Background Service Worker：请求编排、SSE 转发、错误处理                     │
│        ↕ fetch                                                             │
└───────────────────────────────────┬────────────────────────────────────────┘
                                    │ HTTP / SSE
┌───────────────────────────────────▼────────────────────────────────────────┐
│  Go 后端（server/）                                                        │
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
├── extension/          # 浏览器插件（WXT + TypeScript + Preact）
│   ├── entrypoints/    # WXT 约定目录：content / background / popup / options
│   ├── shared/         # 与后端对齐的类型定义
│   └── wxt.config.ts
├── server/             # Go 代理服务
│   ├── cmd/server/     # 入口
│   ├── internal/       # api / pipeline / llm / prompt / cache / glossary
│   ├── data/           # 术语库种子数据
│   └── .env.example    # 环境变量模板（复制为 .env 后填 Key）
├── deploy/             # Dockerfile / docker-compose / Caddy
├── docs/               # PLAN.md（计划书）· API.md（接口契约）· ...
├── scripts/            # 本地开发辅助脚本（如 DeepSeek 冒烟测试）
├── .gitignore
└── README.md
```

---

## 4. 环境要求

| 工具 | 版本 | 说明 |
|------|------|------|
| Go | 1.22+ | `go version` 自检 |
| Node.js | 20+ | WXT 要求；`node -v` 自检 |
| npm / pnpm | 任意 | 用于扩展依赖 |
| Git | 任意 | 版本管理 |
| Chrome / Edge | 最新版 | 开发者模式加载未打包扩展 |
| Docker Desktop | 可选 | Phase 6 部署时才需要 |

---

## 5. 快速开始

### Step 1 · 获取代码

```bash
git clone <your-repo-url> SearcherTool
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

`.env` 已被 `.gitignore` 忽略；只有不含密钥的 `.env.example` 会入库。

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
| `200` | Key 有效，链路通 | ✅ Phase 0 验收通过 |
| `401` | Key 无效 / 拼错 / 已删除 | 重新生成 Key，检查是否多了空格或引号 |
| `402` | 余额不足 | 平台充值 |
| `422` | 参数错误 | 检查 model 名与 JSON 格式 |
| `429` | 限流 | 稍后重试 |

### Step 4 · 启动扩展开发环境（Phase 1）

```bash
cd extension
npx wxt@latest init      # 首次：选择模板（推荐 vanilla 或 react），生成 entrypoints/
npm install
npm run dev              # WXT 自动起一个加载了插件的 Chrome
```

手动加载：`chrome://extensions` → 打开「开发者模式」→「加载已解压的扩展程序」→ 选 `extension/.output/chrome-mv3`。

### Step 5 · 启动后端（Phase 2 起）

```bash
cd server
go mod tidy
go run ./cmd/server
curl http://localhost:8080/healthz
```

---

## 6. 进度

| Phase | 内容 | 状态 |
|-------|------|------|
| 0 | 环境准备、仓库骨架、DeepSeek Key 冒烟测试 | 🚧 进行中 |
| 1 | 扩展 MVP：划词 → 气泡 → 面板（mock 数据） | ⬜ 未开始 |
| 2 | Go 后端骨架：chi 路由 + `/healthz` + 固定 JSON | ⬜ 未开始 |
| 3 | 接入 DeepSeek + 提示词特化 + SSE | ⬜ 未开始 |
| 4 | 前后端联调，流式渲染 | ⬜ 未开始 |
| 5 | 轻量化：术语库 + 缓存 + 命中率统计 | ⬜ 未开始 |
| 6 | Docker 部署 + HTTPS 反代 | ⬜ 未开始 |
| 7 | 测试打磨 + 商店上架材料 | ⬜ 未开始 |

---

## 7. 文档

| 文件 | 内容 |
|------|------|
| [docs/PLAN.md](docs/PLAN.md) | 项目计划书：架构、技术选型、分阶段实施、风险 |
| [docs/API.md](docs/API.md) | 前后端接口契约（唯一权威） |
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
