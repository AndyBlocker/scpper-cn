export function adminDate(date?: string | null, time = false) {
  if (!date) return '—'
  const d = new Date(date)
  if (!Number.isFinite(d.getTime())) return '—'
  return new Date(d.getTime() + 8 * 3600000).toISOString().slice(0, time ? 16 : 10).replace('T', ' ')
}
export function adminId(input: string) {
  return /^\d+$/.test(input) && Number(input) > 0 && Number(input) <= 2147483647 ? Number(input) : null
}
export function adminTags(input: string) {
  return [...new Set(input.split(/[,，\n]+/).map(t => t.trim().toLowerCase()).filter(Boolean))]
}
export const adminRarities = { GOLD: '金色', PURPLE: '紫色', BLUE: '蓝色', GREEN: '绿色', WHITE: '白色' } as const
export function localTime(iso?: string | null) {
  return iso ? adminDate(iso, true).replace(' ', 'T') : ''
}
export function utcTime(value: string) {
  return value ? new Date(value + '+08:00').toISOString() : ''
}

// The site copies a floor number, while Wikidot and post notifications link to an ID.
export function adminPostTarget(input: string): { threadId?: number; postId?: number; floor?: number } | null {
  const direct = adminId(input)
  if (direct) return { postId: direct }
  let url: URL
  try { url = new URL(input, 'https://scpper.mer.run') } catch { return null }
  if (!['https:', 'http:'].includes(url.protocol)) return null
  const local = url.hostname === 'scpper.mer.run' || url.hostname === 'localhost' || url.hostname === '127.0.0.1'
  const thread = local ? url.pathname.match(/^\/forums\/t\/(\d+)\/?$/)
    : url.hostname === 'scp-wiki-cn.wikidot.com' && url.pathname.match(/^\/forum\/t-(\d+)(?:\/.*)?$/)
  if (!thread) return null
  const threadId = adminId(thread[1])
  if (!threadId) return null
  const postId = adminId(url.hash.match(/^#post-(\d+)$/)?.[1] || '')
  if (postId) return { threadId, postId }
  if (!local) return null
  // A freshly copied floor link can retain the postId of an earlier jump.
  const floor = adminId(url.hash.match(/^#(\d+)$/)?.[1] || '')
  if (floor) return { threadId, floor }
  const queryId = adminId(url.searchParams.get('postId') || '')
  return queryId && !url.hash ? { threadId, postId: queryId } : null
}
