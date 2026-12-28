// Path syntax comes from the project, which may live on another OS.
// These keys are for matching only. File access always goes through the host.
function clean(value: string) {
  const windows = /^[a-z]:[\\/]|^\\\\|^\/\//i.test(value)
  const path = windows ? value.replaceAll('\\', '/') : value
  const prefix = path.match(/^(?:[a-z]:\/|\/\/|\/)/i)?.[0] ?? ''
  const parts: string[] = []
  for (const segment of path.slice(prefix.length).split('/')) {
    if (!segment || segment === '.')
      continue
    if (segment === '..') {
      if (parts.length && parts.at(-1) !== '..')
        parts.pop()
      else if (!prefix)
        parts.push(segment)
    }
    else {
      parts.push(segment)
    }
  }
  const display = prefix + parts.join('/')
  return { display, key: windows ? display.toLowerCase() : display }
}

export function normalizePathKey(value?: string | null) {
  return clean(value ?? '').key
}

export function isPathEqualOrInside(path: string, root: string) {
  const child = normalizePathKey(path)
  const parent = normalizePathKey(root)
  return Boolean(parent && (child === parent || child.startsWith(parent.endsWith('/') ? parent : `${parent}/`)))
}

export function relativePosixIfInside(root: string, path: string) {
  if (!isPathEqualOrInside(path, root))
    return null
  return clean(path).display.slice(clean(root).display.length).replace(/^\/+/, '')
}
