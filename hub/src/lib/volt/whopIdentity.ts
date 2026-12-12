/** Current Whop resources use scalar references on payments and expanded
 * account/product references on products, variants and memberships. If both
 * are present they must agree; never prefer one conflicting identity. */
export function voltWhopIdentity(value: Record<string, unknown>, field: 'account' | 'product' | 'variant') {
  const ids = [value[field + '_id'], value[field]].filter(v => v != null).map(v => {
    const id = typeof v === 'string' ? v : typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>).id : null
    if (typeof id !== 'string' || !id) throw new Error('Whop resource identity unavailable.')
    return id
  })
  if (new Set(ids).size > 1) throw new Error('Whop resource identity conflict.')
  return ids[0] ?? null
}
