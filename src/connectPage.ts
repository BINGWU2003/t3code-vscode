export type ConnectMode = 'searching' | 'offline' | 'error'

export interface ConnectState {
  mode: ConnectMode
  customUrl?: string
  error?: string
}

const T3_WORDMARK_PATH
  = 'M33.4509 93V47.56H15.5309V37H64.3309V47.56H46.4109V93H33.4509ZM86.7253 93.96C82.832 93.96 78.9653 93.4533 75.1253 92.44C71.2853 91.3733 68.032 89.88 65.3653 87.96L70.4053 78.04C72.5386 79.5867 75.0186 80.8133 77.8453 81.72C80.672 82.6267 83.5253 83.08 86.4053 83.08C89.6586 83.08 92.2186 82.44 94.0853 81.16C95.952 79.88 96.8853 78.12 96.8853 75.88C96.8853 73.7467 96.0586 72.0667 94.4053 70.84C92.752 69.6133 90.0853 69 86.4053 69H80.4853V60.44L96.0853 42.76L97.5253 47.4H68.1653V37H107.365V45.4L91.8453 63.08L85.2853 59.32H89.0453C95.9253 59.32 101.125 60.8667 104.645 63.96C108.165 67.0533 109.925 71.0267 109.925 75.88C109.925 79.0267 109.099 81.9867 107.445 84.76C105.792 87.48 103.259 89.6933 99.8453 91.4C96.432 93.1067 92.0586 93.96 86.7253 93.96Z'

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
        <svg class="t3c-wordmark" viewBox="15.5309 37 94.3941 56.96" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <path d="${T3_WORDMARK_PATH}" fill="currentColor" />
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
