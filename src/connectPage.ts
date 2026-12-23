export type ConnectMode = 'searching' | 'offline' | 'error'

export interface ConnectState {
  mode: ConnectMode
  customUrl?: string
  error?: string
}

const T3_EMBLEM_PATH
  = 'M 55 84 H 115 Q 118 84 118 87 V 99 Q 118 102 115 102 H 94.5 V 171 Q 94.5 174 91.5 174 H 78.5 Q 75.5 174 75.5 171 V 102 H 55 Q 52 102 52 99 V 87 Q 52 84 55 84 Z M 139 84 H 197 Q 200 84 200 87 V 97 Q 200 100 198 102 L 179 120 C 195 121.5 204 131.5 204 146.5 C 204 163 190 174 169 174 C 153 174 141 168 134 160 Q 132 158 134 155 L 142 146 Q 144 144 146 146 C 152 153 159 156 169 156 C 179.5 156 185 152 185 146 C 185 140 179.5 136 168 136 H 156 Q 153 136 153 133 V 124 Q 153 121 155 119 L 173 102 H 139 Q 136 102 136 99 V 87 Q 136 84 139 84 Z'

export function renderConnectPage(options: {
  cspSource: string
  origin: string
  channel: string
  cssLinks: string[]
  mainScript: string
}): string {
  const { cspSource: src, origin, channel, cssLinks, mainScript } = options
  const wsOrigin = origin ? origin.replace(/^http/, 'ws') : ''
  const csp = [
    'default-src \'none\'',
    `script-src ${src} 'wasm-unsafe-eval'`,
    `style-src ${src} 'unsafe-inline'`,
    `font-src ${src} data:`,
    `img-src ${src} blob: data: https:${origin ? ` ${origin}` : ''}`,
    `connect-src ${src} blob: data: https://open-vsx.org https://openvsx.eclipsecontent.org${origin ? ` ${origin} ${wsOrigin}` : ''}`,
    `worker-src ${src} blob:`,
    `media-src ${src} blob: data:${origin ? ` ${origin}` : ''}`,
    'frame-src blob:',
  ].join('; ')

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="${csp}">
  <meta name="t3-channel" content="${channel}">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  ${cssLinks.map(href => `<link rel="stylesheet" href="${href}">`).join('\n  ')}
  <style>
    [hidden] { display: none !important; }
    /* VS Code's inherited scrollbar-color overrides T3's custom scrollbar width and track. */
    html { scrollbar-color: auto; }
    html, body {
      height: 100%;
      margin: 0;
      padding: 0;
    }
    #t3-connect {
      --t3-bg: var(--vscode-sideBar-background, var(--vscode-editor-background, #fafafa));
      --t3-card: color-mix(in srgb, var(--vscode-editor-background, #ffffff) 92%, var(--vscode-foreground, #18181b) 3%);
      --t3-surface: color-mix(in srgb, var(--t3-bg) 68%, transparent);
      --t3-fg: var(--vscode-foreground, #18181b);
      --t3-muted: var(--vscode-descriptionForeground, color-mix(in srgb, var(--t3-fg) 62%, transparent));
      --t3-border: color-mix(in srgb, var(--t3-fg) 12%, transparent);
      --t3-border-subtle: color-mix(in srgb, var(--t3-fg) 8%, transparent);
      --t3-primary: oklch(0.488 0.217 264);
      --t3-primary-hover: oklch(0.445 0.217 264);
      --t3-primary-fg: #ffffff;
      --t3-ring: var(--vscode-focusBorder, var(--t3-primary));
      --t3-error: #dc2626;
      --t3-error-bg: color-mix(in srgb, #ef4444 10%, transparent);
      --t3-error-border: color-mix(in srgb, #ef4444 32%, transparent);
      --t3-radius: 0.5rem;
      --t3-font: var(--vscode-font-family, "Inter Variable", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif);
      --t3-mono: var(--vscode-editor-font-family, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace);

      position: fixed;
      inset: 0;
      z-index: 2147483646;
      display: flex;
      align-items: safe center;
      justify-content: center;
      overflow-y: auto;
      padding: 28px 16px;
      background: var(--t3-bg);
      color: var(--t3-fg);
      font-family: var(--t3-font);
      -webkit-font-smoothing: antialiased;
      box-sizing: border-box;
    }
    body.vscode-dark #t3-connect,
    body.vscode-high-contrast #t3-connect {
      --t3-bg: #000000;
      --t3-card: color-mix(in srgb, #0a0a0a 92%, #ffffff 3%);
      --t3-surface: color-mix(in srgb, #ffffff 3%, transparent);
      --t3-border: rgb(255 255 255 / 10%);
      --t3-border-subtle: rgb(255 255 255 / 8%);
      --t3-primary: oklch(0.571 0.21 264);
      --t3-primary-hover: oklch(0.615 0.21 264);
      --t3-error: #f87171;
      --t3-error-bg: color-mix(in srgb, #ef4444 14%, transparent);
      --t3-error-border: color-mix(in srgb, #f87171 32%, transparent);
    }
    #t3-connect *, #t3-connect *::before, #t3-connect *::after {
      box-sizing: border-box;
    }
    .t3c-card {
      width: 100%;
      max-width: 36rem;
      border-radius: 1rem;
      border: 1px solid var(--t3-border);
      background: var(--t3-card);
      padding: 24px;
    }
    .t3c-brand {
      display: inline-flex;
      align-items: baseline;
      gap: 6px;
      user-select: none;
    }
    .t3c-wordmark {
      height: 12px;
      width: auto;
      color: var(--t3-fg);
      flex-shrink: 0;
    }
    .t3c-brand-name {
      font-size: 18px;
      font-weight: 500;
      letter-spacing: -0.025em;
      line-height: 1;
      color: var(--t3-muted);
    }
    .t3c-title {
      margin: 24px 0 0;
      font-size: 20px;
      line-height: 1.25;
      font-weight: 600;
      color: var(--t3-fg);
    }
    .t3c-desc {
      margin: 8px 0 0;
      font-size: 14px;
      line-height: 1.5;
      color: var(--t3-muted);
    }
    .t3c-alert {
      margin-top: 16px;
      border-radius: 10px;
      border: 1px solid var(--t3-error-border);
      background: var(--t3-error-bg);
      color: var(--t3-error);
      padding: 10px 12px;
      font-size: 12.5px;
      line-height: 1.5;
      word-break: break-word;
    }
    .t3c-actions {
      margin-top: 20px;
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .t3c-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      height: 30px;
      padding: 0 12px;
      border-radius: var(--t3-radius);
      border: 1px solid transparent;
      font-family: var(--t3-font);
      font-size: 13px;
      font-weight: 500;
      cursor: pointer;
      white-space: nowrap;
      transition: background-color 120ms ease, border-color 120ms ease;
    }
    .t3c-btn-primary {
      background: var(--t3-primary);
      border-color: var(--t3-primary);
      color: var(--t3-primary-fg);
    }
    .t3c-btn-primary:hover {
      background: var(--t3-primary-hover);
      border-color: var(--t3-primary-hover);
    }
    .t3c-btn-outline {
      background: transparent;
      border-color: var(--t3-border);
      color: var(--t3-fg);
    }
    .t3c-btn-outline:hover {
      background: color-mix(in srgb, var(--t3-fg) 6%, transparent);
    }
    .t3c-footnote {
      margin-top: 24px;
      border-radius: var(--t3-radius);
      border: 1px solid var(--t3-border-subtle);
      background: var(--t3-surface);
      padding: 12px;
      font-size: 12px;
      line-height: 1.6;
      color: var(--t3-muted);
    }
    .t3c-footnote code {
      font-family: var(--t3-mono);
      font-size: 11.5px;
      color: var(--t3-fg);
    }
    @media (max-width: 360px) {
      #t3-connect { padding: 14px 10px; }
      .t3c-card { padding: 16px; border-radius: 12px; }
    }
  </style>
</head>
<body>
  <div id="root"></div>
  <div id="t3-connect">
    <section class="t3c-card" aria-live="polite">
      <span class="t3c-brand" role="img" aria-label="T3 Code">
        <svg class="t3c-wordmark" viewBox="52 84 152 90" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <path d="${T3_EMBLEM_PATH}" fill="currentColor" />
        </svg>
        <span class="t3c-brand-name">Code</span>
      </span>
      <h1 id="t3c-title" class="t3c-title">正在连接 T3 Code</h1>
      <p id="t3c-desc" class="t3c-desc">正在查找本机 T3 桌面端或已配置的服务地址…</p>
      <div id="t3c-alert" class="t3c-alert" role="alert" hidden></div>
      <div id="t3c-actions" class="t3c-actions" hidden>
        <button id="t3c-retry" class="t3c-btn t3c-btn-primary" type="button">重试连接</button>
        <button id="t3c-settings" class="t3c-btn t3c-btn-outline" type="button">配置服务地址</button>
      </div>
      <div id="t3c-footnote" class="t3c-footnote">请启动本机 <code>T3 Code</code> 桌面端，或在设置中配置 <code>t3code.serverUrl</code>。</div>
    </section>
  </div>
  <script type="module" src="${mainScript}"></script>
</body>
</html>`
}
