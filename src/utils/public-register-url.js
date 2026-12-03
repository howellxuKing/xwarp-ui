// registerUrl from GET /api/auth/setting.
// A configured public origin is https://<domain>/register with no explicit port.
// Empty, relative, and rejected values stay empty so callers keep the in-panel
// route instead of inventing an https URL on port 443.

export function publicRegisterUrl(value, pageHref) {
  if (typeof value !== 'string' || typeof pageHref !== 'string') return ''
  const raw = value.trim()
  if (!raw) return ''

  let parsed
  let page
  try {
    parsed = new URL(raw)
    page = new URL(pageHref)
  } catch (e) {
    return ''
  }

  if (parsed.protocol !== 'https:') return ''
  if (parsed.username !== '' || parsed.password !== '') return ''
  if (parsed.port !== '') return ''
  if (parsed.search !== '' || parsed.hash !== '') return ''
  if (parsed.pathname !== '/register') return ''
  // Reject values the parser rewrites, including an explicit :443.
  if (parsed.href !== raw) return ''
  if (parsed.hostname === '' || parsed.hostname === '.' || parsed.hostname === '..') return ''
  // Same origin as this page is the panel, including an admin path on that host.
  if (parsed.origin === page.origin) return ''
  return parsed.href
}
