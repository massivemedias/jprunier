/**
 * Order and visibility of page sections, edited in the CMS.
 * `list` is [{ id, visible }]. Sections missing from the list keep their
 * default place at the end, so a new section never silently disappears.
 */
export function resolveSectionOrder(list, defaults) {
  if (!Array.isArray(list) || !list.length) return defaults
  const known = new Set(defaults)
  const listed = list.filter((s) => s && known.has(s.id))
  const seen = new Set(listed.map((s) => s.id))
  return [
    ...listed.filter((s) => s.visible !== false).map((s) => s.id),
    ...defaults.filter((id) => !seen.has(id)),
  ]
}
