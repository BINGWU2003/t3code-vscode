# `t3-web` 与上游 T3 Code Web 源码差异总结

- **对比基线（上游）**：`D:\Download\t3code-main\apps\web`（对应 `pingdotgg/t3code@87fb78b5`）
- **当前目录（本地）**：`D:\code\starter-vscode\t3-web`
- **自动化脚本**：[scripts/sync.mjs](../scripts/sync.mjs)（同步与依赖/导入重写）+ [scripts/adapt.mjs](../scripts/adapt.mjs)（声明式行为补丁）

---

## 一、总体结论

**改动非常克制，业务源码入侵度低于 1%，且全部可脚本化重放：**

- 在过滤掉上游的 `*.test.*` / `*.bench.*` / `*.stories.*`（608 个测试与故事文件）后，共同步 **1,679** 个 `src/` 文件：
  - **572 个（34.07%）**：与上游字节级完全一致。
  - **1,094 个（65.16%）**：仅由 `scripts/sync.mjs` 自动做了机械导入路径替换（`@t3tools/*` → `t3-sdk/*`、`@pierre/words/*` → `t3-sdk/pierre-words/*`），无任何逻辑改动。
  - **1 个（0.06%）**：`src/routeTree.gen.ts`，由 TanStack Router 插件自动生成（仅 import 排序差异，无功能变化）。
  - **12 个（0.71%）**：存在实际行为补丁，合计 **`+137 / -15` 行**，且全部固化在 `scripts/adapt.mjs` 中，同步上游时自动幂等重放。
- `src/` 下 **0 个新增文件、0 个删除文件**；`public/`（9 个静态资源）与 `gt.config.json` **0 改动**。
- 外围胶水与构建配置共 **5 个轻量化文件**（合计约 271 行），不再携带上游 `deps/pierre-words-*.tgz` 本地压缩包（已并入 `t3-sdk@0.2.0`）。

---

## 二、量化统计总览

| 维度 | 文件数 | 占比 / 规模 | 说明 |
| --- | ---: | ---: | --- |
| 上游 `apps/web/src` 全部文件 | 2,287 | 100% | 含测试、基准、Storybook |
| 过滤后同步到 `t3-web/src` | 1,679 | 73.41% | 排除 608 个 `test`/`bench`/`stories` |
| ├ 完全未修改 | 572 | 34.07% | 字节级一致 |
| ├ 仅重写 import 前缀 | 1,094 | 65.16% | `@t3tools/*`、`@pierre/words/*` → `t3-sdk/*` |
| ├ 构建自动生成差异 | 1 | 0.06% | `src/routeTree.gen.ts` |
| └ 实际行为补丁 | **12** | **0.71%** | **合计 `+137 / -15` 行**（均在 `adapt.mjs`） |
| `public/` 静态资源 | 9 | 0 差异 | 与上游完全一致 |
| `t3-web/` 外围胶水与配置 | 5 | 271 行 | `bridge.js`、`workspaceMatch.*`、`vite.config.mjs`、`index.html` |

---

## 三、12 个源码行为补丁逐一明细

全部由 [scripts/adapt.mjs](../scripts/adapt.mjs) 管理，按改动目的分为 5 类：

### 1. Webview 运行环境与资源适配（4 个文件，`+7 / -6` 行）

| 文件 | 变更行数 | 改动内容 |
| --- | :---: | --- |
| `src/appInit.tsx` | `+1 / -1` | 强制使用 `createHashHistory()`，适配 `vscode-webview://` 协议路由 |
| `src/components/T3AppIcon.tsx` | `+2 / -1` | 图标路径从 monorepo 相对路径改为 `new URL("../../public/apple-touch-icon.png", import.meta.url).href` |
| `src/hooks/useTheme.ts` | `+3 / -3` | 暗色检测从 `matchMedia` 改为监听 `document.body` 的 `.vscode-dark` / `.vscode-high-contrast` 类名变化（`MutationObserver`） |
| `src/editorPreferences.ts` | `+3 / -0` | 本机模式下点击打开文件时优先调用 `window.t3Host.open(...)` 直接在当前 VS Code 打开 |

### 2. 跨域鉴权与原生配对页复用（5 个文件，`+40 / -4` 行）

| 文件 | 变更行数 | 改动内容 |
| --- | :---: | --- |
| `src/environments/primary/httpLayer.ts` | `+1 / -1` | 检测到 `window.t3Host` 时走 Bearer Token 通道（`credentials: "omit"`），避免跨域 Cookie 失效 |
| `src/environments/primary/desktopAuth.ts` | `+1 / -0` | 优先返回 `window.t3Host.token` 作为主环境 Bearer Token |
| `src/environments/primary/auth.ts` | `+5 / -1` | `submitServerAuthCredential` 改为调用 `window.t3Host.pair(...)`，由 VS Code 宿主换取 Token 并加密存入 `SecretStorage` |
| `src/routes/pair.tsx` | `+2 / -1` | 配对完成后的重载改为 `window.t3Host.reload()`，避免 Webview 内 `window.location.reload()` 丢失宿主状态 |
| `src/components/auth/PairingRouteSurface.tsx` | `+31 / -1` | 「重新加载应用」按钮改走 `window.t3Host.reload()`；Windows 本机桌面端额外展示一个 T3 原生风格「Pair with local CLI」按钮 |

### 3. 默认展示当前 VS Code 工作区项目（2 个文件，`+40 / -5` 行）

| 文件 | 变更行数 | 改动内容 |
| --- | :---: | --- |
| `src/components/Sidebar.tsx` | `+7 / -2` | 侧边栏默认按 `window.t3Host.matchProjectGroups(...)` 初始化当前工作区筛选（存于 Webview 会话态，不污染多窗口 `localStorage`，手动切换后不再覆盖） |
| `src/routes/_chat.index.tsx` | `+33 / -3` | 首页落点优先匹配当前工作区项目，若有会话则打开最近活跃的非子代理会话，无会话再新建草稿；未注册工作区回退 T3 默认逻辑 |

### 4. 编辑器代码片段引用与文件添加原生接入（1 个文件，`+48 / -1` 行）

| 文件 | 变更行数 | 改动内容 |
| --- | :---: | --- |
| `src/components/chat/ChatComposer.tsx` | `+48 / -1` | 通过 `window.t3Host.registerComposerInsert(...)` 接收 VS Code 快捷键/右键传来的结构化负载：代码片段调用原生 `buildFileReviewComment` + `addReviewComment`（Quote 引用芯片），代码文件调用原生 `serializeComposerFileLink` + `insertComposerTextAtEndStable`（`@` 文件芯片） |

---

## 四、外围新增、替换与精简项

### 新增 / 独立维护文件（位于 `t3-web/` 根目录）

| 文件 | 行数 | 用途 |
| --- | ---: | --- |
| `t3-web/bridge.js` | 138 | VS Code Webview 桥接层：挂载 `window.t3Host`、转发配对/文件打开/重载/引用插入消息，并在离线时驱动轻量化兜底提示页 |
| `t3-web/workspaceMatch.js` | 70 | 纯函数路径与项目组匹配（支持精确匹配、子目录最深层归属、多根目录与归档过滤） |
| `t3-web/workspaceMatch.d.ts` | 25 | `workspaceMatch.js` 的 TypeScript 类型声明（供单元测试类型检查） |
| `t3-web/vite.config.mjs` | 36 | 精简版 Vite 8 构建配置（输出到 `../dist/web`，注入 `window.t3Host.origin/ws` 与 `@pierre/diffs/utils` alias） |
| `t3-web/index.html` | 2 | 构建入口，加载 `./bridge.js` |

### 依赖与目录差异

- **`t3-web/package.json`**：由 `scripts/sync.mjs` 自动从上游 `apps/web/package.json` 与 `pnpm-workspace.yaml` 展开 `catalog:` 生成；剔除全部 `@t3tools/*` 与 `@pierre/words`，统一由单个 npm 包 `t3-sdk@0.2.0` 提供。
- **已移除上游目录/文件**：`deps/`（`pierre-words-*.tgz` 已移入 `t3-sdk`）、`test/`、`scripts/`、`vite/`、`vercel.ts`、`epub-preview.html`、`components.json`、`tsconfig.json`。

---

## 五、上游升级维护评估

整体维护成本**很低**：

1. **低冲突区（10 个文件）**：`appInit.tsx`、`T3AppIcon.tsx`、`useTheme.ts`、`editorPreferences.ts`、`httpLayer.ts`、`desktopAuth.ts`、`auth.ts`、`pair.tsx`、`PairingRouteSurface.tsx`、`Sidebar.tsx` 改动均在 1~30 行以内且锚点稳定。
2. **中关注区（2 个文件）**：
   - `routes/_chat.index.tsx`（33 行）：依赖首页 `IndexDraftLanding` 的 `mostRecentProject` 与 `useEffect` 结构。
   - `components/chat/ChatComposer.tsx`（48 行）：依赖 `addComposerDraftReviewComment`、`insertComposerTextAtEndStable`、`gitCwd` 与 `composerFormRef`。
3. **升级流程**：上游更新后先发版 `t3-sdk`，更新 `t3-web/package.json` 中 `t3-sdk` 版本，运行 `pnpm sync`；若某个锚点变化，`adapt.mjs` 会直接抛出 `Review upstream change in <file>` 精准定位，无需人工全量 diff。
