/**
 * Visual editor ("Mon site" at /admin), site side.
 *
 * The editor shows the real site in an iframe (`/page?cms=1`). In that mode
 * the site reads the editor's working documents instead of Sanity, and every
 * editable text carries invisible markers that say where it lives in Sanity.
 * The editor finds the markers in the page, removes them, and makes those
 * texts editable in place. Images get a `#cms=<id>` fragment instead.
 *
 * Outside the editor none of this runs: getBridge() returns null.
 */
import { PAGE_DOCS, UI_DOC, PROJECT_ID, DATASET } from './model.js'

/* ---------- Invisible markers ---------- */

const START = '\u2063' // invisible separator: a marked text starts, its id follows
const SEP = '\u2064' // invisible plus: end of the id
const END = '\u2062' // invisible times: the marked text ends
const DIGITS = ['\u200b', '\u200c', '\u200d', '\u2060']
const ALPHABET = '0123456789.*'

export const MARKS_RE = /\u2063(?:\u200b|\u200c|\u200d|\u2060)*\u2064|\u2062/g
export const TOKEN_RE = /\u2063((?:\u200b|\u200c|\u200d|\u2060)*)\u2064|\u2062/g
export const hasMarks = (s) => typeof s === 'string' && /[\u2062\u2063]/.test(s)
export const stripMarks = (s) => (typeof s === 'string' ? s.replace(MARKS_RE, '') : s)

function encodeId(id) {
  let out = ''
  for (const ch of id) {
    const n = ALPHABET.indexOf(ch)
    out += DIGITS[n >> 2] + DIGITS[n & 3]
  }
  return out
}
export function decodeId(code) {
  let out = ''
  for (let i = 0; i + 1 < code.length; i += 2) {
    out += ALPHABET[DIGITS.indexOf(code[i]) * 4 + DIGITS.indexOf(code[i + 1])] ?? ''
  }
  return out
}
const wrap = (id, text) => START + encodeId(id) + SEP + text + END

/** Mark a text: each paragraph ("\n\n") gets its own marker, so split paragraphs stay editable. */
function markText(text, id) {
  return text
    .split('\n\n')
    .map((seg, i) => wrap(`${id}.${i}`, seg))
    .join('\n\n')
}
function markImage(url, id) {
  return `${url}${url.includes('#') ? '&' : '#'}cms=${id}`
}

/* ---------- Bridge to the editor ---------- */

/** The editor's bridge when the site runs inside it, otherwise null. */
export function getBridge() {
  if (typeof window === 'undefined' || window.parent === window) return null
  if (!/[?&]cms=1(&|$)/.test(window.location.search)) return null
  try {
    return window.parent.__JP_CMS__ || null
  } catch {
    return null
  }
}

/* ---------- Sanity values -> site values, with markers ---------- */

const imageUrlFromRef = (ref) => {
  const m = /^image-([a-zA-Z0-9]+)-(\d+x\d+)-(\w+)$/.exec(ref || '')
  if (!m) return null
  return `https://cdn.sanity.io/images/${PROJECT_ID}/${DATASET}/${m[1]}-${m[2]}.${m[3]}?auto=format&fit=max&w=1600&q=82`
}
const fileUrlFromRef = (ref) => {
  const m = /^file-([a-zA-Z0-9]+)-(\w+)$/.exec(ref || '')
  if (!m) return null
  return `https://cdn.sanity.io/files/${PROJECT_ID}/${DATASET}/${m[1]}.${m[2]}`
}
const isBlank = (v) => v === undefined || v === null || v === ''

/** Plain (same in both languages) keys shown as text on the page. */
const PLAIN_TEXT_KEYS = new Set(['address', 'email', 'phone', 'issuer', 'technologies', 'partners'])
const LONG_KEYS = new Set([
  'description', 'long_description', 'intro', 'intro_left', 'intro_right', 'mission', 'vision',
  'subtitle', 'details', 'services_intro', 'text', 'excerpt',
])
const lastKey = (path) => [...path].reverse().find((p) => typeof p === 'string')

function fromSanityMarked(value, lang, ctx, path) {
  if (Array.isArray(value)) {
    return value
      .map((v, i) => fromSanityMarked(v, lang, ctx, [...path, v && typeof v === 'object' && v._key ? { _key: v._key } : i]))
      .filter((v) => v !== undefined)
  }
  if (value === null || typeof value !== 'object') {
    if (typeof value === 'string' && value && PLAIN_TEXT_KEYS.has(lastKey(path))) {
      return ctx.text(value, path, false)
    }
    return value
  }
  switch (value._type) {
    case 'localeString':
    case 'localeText': {
      const other = lang === 'fr' ? 'en' : 'fr'
      const v = !isBlank(value[lang]) ? value[lang] : value[other]
      if (isBlank(v)) return undefined
      return ctx.text(v, [...path, lang], value._type === 'localeText' || LONG_KEYS.has(lastKey(path)))
    }
    case 'mediaImage': {
      const uploaded = imageUrlFromRef(value.upload?.asset?._ref)
      const url = uploaded || (isBlank(value.path) ? undefined : value.path)
      return url ? ctx.image(url, path) : undefined
    }
    case 'mediaFile': {
      const uploaded = fileUrlFromRef(value.upload?.asset?._ref)
      return uploaded || (isBlank(value.url) ? undefined : value.url)
    }
    default: {
      const out = {}
      for (const [k, v] of Object.entries(value)) {
        if (k.startsWith('_')) continue
        const plain = fromSanityMarked(v, lang, ctx, [...path, k])
        if (plain !== undefined) out[k] = plain
      }
      return out
    }
  }
}

function markerFor(bridge, docId) {
  return {
    text: (value, path, long) => markText(value, bridge.register({ docId, path, kind: 'text', long, value })),
    image: (url, path) => markImage(url, bridge.register({ docId, path, kind: 'image', value: url })),
  }
}

function deepMerge(base, patch) {
  if (patch === undefined) return base
  if (Array.isArray(patch) || patch === null || typeof patch !== 'object') return patch
  if (base === null || typeof base !== 'object' || Array.isArray(base)) return patch
  const out = { ...base }
  for (const [k, v] of Object.entries(patch)) out[k] = deepMerge(base[k], v)
  return out
}
function setPath(obj, path, value) {
  if (!path.length) return deepMerge(obj, value)
  const [head, ...rest] = path
  return { ...obj, [head]: setPath(obj?.[head] ?? {}, rest, value) }
}

/** Same as applyPageDocs, but every editable value is marked for the editor. */
export function applyPageDocsMarked(content, docs, lang, bridge) {
  if (!docs?.length) return content
  let next = content
  for (const def of PAGE_DOCS) {
    const doc = docs.find((d) => d._id === def.id)
    if (!doc) continue
    const ctx = markerFor(bridge, def.id)
    for (const f of def.fields) {
      if (doc[f.name] === undefined) continue
      const plain = fromSanityMarked(doc[f.name], lang, ctx, [f.name])
      if (plain === undefined) continue
      next = setPath(next, f.path, plain)
    }
  }
  return next
}

/** UI string ("home.sectors_title") from the editor's working document, marked. */
export function uiMarked(docs, fullKey, lang, bridge) {
  const doc = docs?.find?.((d) => d._id === UI_DOC.id)
  if (!doc) return undefined
  const [group, ...rest] = fullKey.split('.')
  const field = rest.join('_')
  const v = doc[group]?.[field]
  return v ? fromSanityMarked(v, lang, markerFor(bridge, UI_DOC.id), [group, field]) : undefined
}
