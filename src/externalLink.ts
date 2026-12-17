export async function openExternalLink(value: unknown, open: (url: string) => PromiseLike<boolean>): Promise<boolean> {
  if (typeof value !== 'string' || !/^https?:\/\//i.test(value))
    return false
  try {
    const url = new URL(value)
    if (url.username || url.password)
      return false
    return await open(url.href)
  }
  catch {
    return false
  }
}
