# WXT 快速开始 & Chrome MV3 要点笔记

> 对应 [PLAN.md](PLAN.md) Phase 0 第 5 项"通读 WXT 官方文档（quick start）和 Chrome MV3 文档"。
> 本笔记只记录**本项目会用到的部分**，完整内容以官方为准：
> WXT → <https://wxt.dev> ；Chrome → <https://developer.chrome.com/docs/extensions>

---

## 一、WXT 是什么

WXT 是专为浏览器扩展设计的构建框架（底层 Vite），解决的问题：

| 痛点 | WXT 的做法 |
|------|------------|
| 手写 `manifest.json` 易错 | **文件名即入口**，manifest 由源码目录结构自动生成 |
| 改代码要手动 reload 扩展 | `wxt dev` 自动起浏览器 + 热更新 + 自动刷新扩展 |
| 一套代码要多浏览器打包 | `-b firefox` / `-b edge`，同一份源码产出不同 manifest |
| TS / TSX / CSS 需要自己配 | 开箱即用，零配置 |
| 想要 MV2 兼容 | `manifestVersion: 2` 可切 |

产物目录固定为 `.output/<browser>-mv3/`，**加载未打包扩展时选这个目录**，不要选手写的源码目录。

---

## 二、初始化（三种姿态，按需选）

### 方式 A：交互式脚手架（推荐首次使用）

```bash
cd D:\GolandProject\SearcherTool
npx wxt@latest init       # 会问项目名、模板、包管理器
```

模板（均默认 TypeScript）：`vanilla` / `vue` / `react` / `svelte` / `solid`。
本项目要 Preact → 选 **vanilla** 或 **react** 后自行替换（Preact 的 JSX 用法与 React 一致，换 `@preact/preset-vite` 即可）。

### 方式 B：在已有空目录里手动装（当前 `extension/` 就属于这种）

```bash
cd extension
npm i -D wxt
# 然后补 package.json 的 scripts：
```

```json
{
  "scripts": {
    "dev": "wxt",
    "dev:firefox": "wxt -b firefox",
    "build": "wxt build",
    "build:firefox": "wxt build -b firefox",
    "zip": "wxt zip",
    "zip:firefox": "wxt zip -b firefox",
    "postinstall": "wxt prepare"
  }
}
```

> ⚠️ `postinstall: wxt prepare` 别漏 —— 它生成 `.wxt/` 里的 TS 类型（`wxt/browser`、自动导入），漏了编辑器会满屏红波浪线。
> 当前 `extension/package.json` 还是 `npm init` 的默认内容（`"main": "index.js"`、`test` 脚本），需要按上面替换。

### 方式 C：不装 CLI，直接从模板起

`git clone https://github.com/wxt-dev/wxt` → 取 `templates/vanilla` 目录内容。

---

## 三、项目结构约定（文件名即入口，这是 WXT 的核心心智）

```
extension/
├── entrypoints/              # ← 只有这里能"自动变成"扩展入口
│   ├── background.ts         # → background.service_worker
│   ├── content.ts            # → content_scripts[0]（单文件形式）
│   ├── content/              # → content_scripts（目录形式，可拆模块）
│   │   └── index.ts
│   ├── popup/                # → action.default_popup
│   │   ├── index.html
│   │   └── main.ts
│   ├── options/              # → options_page / options_ui
│   │   ├── index.html
│   │   └── main.ts
│   └── *.content.ts          # 多个 content script 时用后缀区分
├── components/               # 普通目录，不生成入口
├── shared/                   # 普通目录，类型/常量
├── public/                   # 原样拷贝，放 icon
├── wxt.config.ts
└── package.json
```

**关键规则**：`entrypoints/` 下的文件名/目录名决定生成的 manifest 字段，改名 = 改入口类型。

### 三个入口的写法

**background**（`entrypoints/background.ts`）：

```ts
export default defineBackground(() => {
  // 等价于 service worker 的顶层执行
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    // ...
  });
});
```

**content script**（`entrypoints/content/index.ts`）：

```ts
export default defineContentScript({
  matches: ['<all_urls>'],   // 必填，决定注入哪些页面
  runAt: 'document_idle',    // 默认即 idle
  // world: 'MAIN',          // 需要访问页面自身的 window 变量时才用
  async main(ctx) {
    console.log('content script on', location.href);
    // ctx 提供 ctx.addEventListener(ctx.signal, ...) 式的自动清理
  },
});
```

> `<all_urls>` 需要 `host_permissions`；WXT 会依据 `matches` 自动补上。

**popup / options**：一份 `index.html` + 一份 `main.ts`（html 里 `<script type="module" src="./main.ts">`）。

---

## 四、`wxt.config.ts`

```ts
import { defineConfig } from 'wxt';

export default defineConfig({
  // 模块：UI 框架、图标自动生成、自动导入等
  modules: ['@wxt-dev/module-react'],

  // 手写 manifest（与自动生成合并，同名字段以这里为准）
  manifest: {
    name: 'SearcherTool',
    description: '划词学术术语解释',
    permissions: ['storage', 'contextMenus'],
    host_permissions: ['https://api.deepseek.com/*'],
    // action / content_scripts 等一般交给 entrypoints 自动生成，不手写
  },

  // 浏览器优先级，dev 默认启动哪个
  browser: 'chrome',
});
```

要点：
- **能自动生成的就别手写**（action、background、content_scripts、popup、options 都由目录推导），手写容易两边冲突。
- `permissions` 里只放真的用到的，商店审核会盯。
- 需要拿页面 URL 才要 `tabs`；只发请求给固定域名用 `host_permissions` 就够。

---

## 五、日常命令

| 命令 | 作用 |
|------|------|
| `npm run dev` | 起开发模式，**自动打开一个装了扩展的 Chrome**，改代码自动更新 |
| `npm run build` | 产出到 `.output/chrome-mv3/` |
| `npm run zip` | 打包成商店可上传的 zip（在 `.output/` 下） |
| `npm run dev:firefox` | 同上，Firefox 版 |
| `npx wxt prepare` | 重新生成类型（改了 entrypoints 后） |

**开发期手动加载**：`chrome://extensions` → 右上「开发者模式」→「加载已解压的扩展程序」→ 选 `.output/chrome-mv3`。
改 `manifest` / 新增 entrypoint 后需要手动 reload 扩展；只改 content script 逻辑一般刷新页面即可（HMR 对 content script 是整页注入）。

---

## 六、Chrome MV3 要点（本项目必知）

### 6.1 manifest 最小骨架

```json
{
  "manifest_version": 3,
  "name": "SearcherTool",
  "version": "0.1.0",
  "action": { "default_popup": "popup.html" },
  "background": { "service_worker": "background.js" },
  "content_scripts": [
    {
      "matches": ["<all_urls>"],
      "js": ["content-scripts/content.js"],
      "run_at": "document_idle"
    }
  ],
  "permissions": ["storage"],
  "host_permissions": ["https://api.deepseek.com/*"]
}
```

（上面这些字段 WXT 全自动生成，`manifest.json` 在 `.output/chrome-mv3/` 里可以查看核对。）

### 6.2 Service Worker 生命周期 —— 最容易踩的坑

- MV3 用 **service worker** 取代 MV2 的常驻 background page。
- **空闲约 30 秒会被强制终止**，下次事件到来时重新启动；**全局变量、内存状态全部丢失**。
- 因此：
  - 状态一律存 `chrome.storage`（`local` / `sync` / `session`），别放模块级变量。
  - 监听器必须在**顶层同步注册**（`chrome.runtime.onMessage.addListener` 写在回调里会在 SW 重启后丢失）。
  - 长时间 `fetch` / SSE 期间 SW 会保持活跃，但**单次事件有上限**，不要指望一条 SSE 挂几分钟。
  - 本项目对策：流式请求放在 background，收到消息期间保持活跃；面板侧做超时 + 降级为非流式。

### 6.3 通信

```ts
// content → background
const res = await chrome.runtime.sendMessage({ type: 'explain', text: 'attention' });

// background 里
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  handle(msg).then(sendResponse);
  return true;   // ← 异步回复必须返回 true，否则通道立刻关闭
});
```

要点：`return true` 是异步 `sendResponse` 的生命线；content script 向 background 发消息不受页面 CSP 限制，**所以网络请求统一走 background**。

### 6.4 安全模型（直接影响架构）

| 限制 | 后果 | 本项目对应做法 |
|------|------|----------------|
| **禁止远程代码**，所有 JS 必须打包进扩展 | 不能用 CDN 引入库 | 依赖全部走 npm + 打包 |
| 扩展页 CSP 默认 `script-src 'self'` | 禁用 `eval` / `new Function` | 不用运行时模板编译 |
| content script 运行在**隔离世界**（isolated world） | 看不到页面自身 JS 变量 | 需要时用 `world: 'MAIN'` 或 DOM 通信 |
| Key 写在扩展里 = 公开 | 任何人可解包读取 | **Key 只能放后端**（本项目核心决策） |

### 6.5 MV2 → MV3 差异速查

| MV2 | MV3 |
|-----|-----|
| `background.page` / `scripts` 常驻 | `background.service_worker`（会休眠） |
| `browser_action` / `page_action` | 统一为 `action` |
| `chrome.tabs.executeScript` | `chrome.scripting.executeScript` |
| `webRequest` 阻塞式改请求 | `declarativeNetRequest`（声明式规则） |
| 允许远程脚本 | **禁止** |
| `permissions` 与 host 混在一起 | `permissions` + `host_permissions` 分离 |

### 6.6 与本项目已知冲突

1. **PDF**：Chrome 内置 PDF 阅读器的内容是插件内建 viewer，content script **注入不进去**。对策：右键菜单查词兜底，或引导用网页版 / 第三方 PDF 扩展。
2. **`chrome://` 与商店页面**：任何扩展都注入不了，属正常。
3. **划词面板样式**：用 Shadow DOM（`createShadowRootUi` 或手写 attachShadow），否则会被目标站 CSS 冲掉。

---

## 七、落地检查清单（Phase 1 开工前）

- [ ] `extension/package.json` 换成 WXT 的 scripts，装 `wxt`
- [ ] `wxt.config.ts` 写 `defineConfig`，声明 `permissions: ['storage']`
- [ ] 新建 `entrypoints/background.ts`（`defineBackground`）
- [ ] 新建 `entrypoints/content/index.ts`（`defineContentScript` + `matches: ['<all_urls>']`）
- [ ] `npm run dev` 能自动开浏览器且扩展已加载
- [ ] `.output/` 已在 `.gitignore` 中（已配好）
