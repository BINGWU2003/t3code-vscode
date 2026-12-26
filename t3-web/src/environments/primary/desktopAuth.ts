// The desktop main process caches the token and replaces it before it expires, so ask every time.
export async function readDesktopPrimaryBearerToken(): Promise<string | null> {
  if (typeof window !== "undefined" && window.t3Host) return Promise.resolve(window.t3Host.token);
  const bridge = typeof window === "undefined" ? undefined : window.desktopBridge;
  return bridge ? bridge.getLocalEnvironmentBearerToken() : null;
}
