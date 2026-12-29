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
