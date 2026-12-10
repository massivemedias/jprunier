/**
 * Shared CMS model: which parts of the baked content (src/data/*.json) are
 * editable in Sanity, and how each value is stored.
 *
 * Used by three places, so they always agree:
 *  - the Studio schema (studio/schema.js) builds its fields from it,
 *  - the Studio import tool turns the current site content into Sanity docs,
 *  - the site (src/lib/sanity.js) turns those docs back into plain content.
 *
 * Kept free of any Sanity Studio import so the public site bundle stays small.
 */

export const PROJECT_ID = '1zpbhz6g'
export const DATASET = 'production'

/** Singleton documents shown in the Studio, one per page of the site. */
export const PAGE_DOCS = [
  {
    id: 'pageAccueil',
    title: 'Accueil',
    url: '/',
    fields: [
      { name: 'sections', title: 'Ordre et affichage des sections', path: ['home', 'sections'] },
      { name: 'hero', title: 'Bannière du haut', path: ['hero', 'home'] },
      { name: 'contenu', title: 'Contenu de la page', path: ['home'], omit: ['sections'] },
      { name: 'apropos', title: 'Section À propos', path: ['about'] },
      { name: 'secteurs', title: 'Secteurs d’activité', path: ['sectors'] },
    ],
  },
  {
    id: 'pageServices',
    title: 'Services',
    url: '/services',
    fields: [
      { name: 'sections', title: 'Ordre et affichage des sections', path: ['services', 'sections'] },
      { name: 'hero', title: 'Bannière du haut', path: ['hero', 'services'] },
      { name: 'contenu', title: 'Contenu de la page', path: ['services'], omit: ['sections'] },
    ],
  },
  {
    id: 'pageContact',
    title: 'Contact et coordonnées',
    url: '/contact',
    fields: [
      { name: 'hero', title: 'Bannière du haut', path: ['hero', 'contact'] },
      { name: 'entreprise', title: 'Entreprise, bureaux et courriels', path: ['company'] },
    ],
  },
  {
    id: 'pageNouvelles',
    title: 'Nouvelles',
    url: '/news',
    fields: [{ name: 'hero', title: 'Bannière du haut', path: ['hero', 'news'] }],
  },
]

export const UI_DOC = { id: 'textesInterface', title: 'Boutons et titres de sections', url: '/' }

export const ALL_DOC_IDS = [...PAGE_DOCS.map((d) => d.id), UI_DOC.id]

/** Keys whose values are the same in both languages (no FR/EN split). */
const PLAIN_KEYS = new Set([
  'address', 'email', 'phone', 'github', 'linkedin', 'linkedinUrl', 'issuer',
  'technologies', 'partners', 'founded', 'id', 'icon', 'slug', 'date',
])
/** Keys holding an image path: shown as "current image + upload a new one". */
const IMAGE_KEYS = new Set(['logo', 'src', 'backgroundImage', 'image_url', 'image', 'avatar'])
/** Keys holding a file URL: editable URL + optional PDF upload. */
const FILE_KEYS = new Set(['file_url'])
/** Technical keys kept in the data but hidden from the editor. */
export const HIDDEN_KEYS = new Set(['id', 'icon', 'slug'])

/** Multi-line text keys get a text area, the rest a single line. */
const LONG_KEYS = new Set([
  'description', 'long_description', 'intro', 'intro_left', 'intro_right', 'mission', 'vision',
  'subtitle', 'details', 'services_intro', 'text', 'excerpt',
])
export const localeTypeFor = (key) => (LONG_KEYS.has(key) ? 'localeText' : 'localeString')

/**
 * How a value is stored in Sanity:
 * 'image' | 'file' | 'plain' | 'locale' | 'number' | 'boolean' | 'object' | 'array'
 */
export function kindOf(key, value) {
  if (Array.isArray(value)) return 'array'
  if (value !== null && typeof value === 'object') return 'object'
  if (typeof value === 'number') return 'number'
  if (typeof value === 'boolean') return 'boolean'
  if (IMAGE_KEYS.has(key)) return 'image'
  if (FILE_KEYS.has(key)) return 'file'
  if (PLAIN_KEYS.has(key)) return 'plain'
  return 'locale'
}

/** Adds the optional fields the site understands but the JSON leaves out. */
export function augment(content) {
  const c = structuredClone(content)
  for (const page of ['home', 'services', 'contact', 'news']) {
    if (c.hero?.[page] && c.hero[page].backgroundImage === undefined) c.hero[page].backgroundImage = ''
  }
  for (const svc of c.services?.main_services || []) {
    if (svc.image_url === undefined) svc.image_url = ''
  }
  return c
}

/** Copy of an object without some keys (fields shown elsewhere in the editor). */
export function withoutKeys(obj, keys) {
  if (!keys?.length || !obj || typeof obj !== 'object' || Array.isArray(obj)) return obj
  const out = { ...obj }
  for (const k of keys) delete out[k]
  return out
}

export function getPath(obj, path) {
  return path.reduce((o, k) => (o == null ? undefined : o[k]), obj)
}

/* ---------- Site content  ->  Sanity document values (import) ---------- */

let keyCounter = 0
const newKey = () => `k${Date.now().toString(36)}${(keyCounter++).toString(36)}`

/** Merge the EN and FR versions of one value into its Sanity shape. */
export function toSanity(key, en, fr) {
  const kind = kindOf(key, en)
  switch (kind) {
    case 'array': {
      const frArr = Array.isArray(fr) ? fr : []
      return en.map((item, i) => {
        const v = toSanity(key, item, frArr[i] ?? item)
        if (v && typeof v === 'object' && !Array.isArray(v)) {
          return { _key: newKey(), ...(v._type ? {} : { _type: 'item' }), ...v }
        }
        return v
      })
    }
    case 'object': {
      const out = {}
      for (const k of Object.keys(en)) out[k] = toSanity(k, en[k], fr?.[k])
      return out
    }
    case 'image':
      return { _type: 'mediaImage', path: en || '' }
    case 'file':
      return { _type: 'mediaFile', url: en || '' }
    case 'locale': {
      return { _type: localeTypeFor(key), fr: fr ?? en ?? '', en: en ?? '' }
    }
    default:
      return en
  }
}

/** Build the field values of one page document from both language versions. */
export function pageDocValues(doc, contentEn, contentFr) {
  const en = augment(contentEn)
  const fr = augment(contentFr)
  const out = {}
  for (const f of doc.fields) {
    const last = f.path[f.path.length - 1]
    out[f.name] = toSanity(last, withoutKeys(getPath(en, f.path), f.omit), withoutKeys(getPath(fr, f.path), f.omit))
  }
  return out
}

/** UI strings ("nav.services") grouped as { nav: { services: {fr,en} } }. */
export function uiDocValues(uiEn, uiFr) {
  const out = {}
  for (const [fullKey, en] of Object.entries(uiEn)) {
    const [group, ...rest] = fullKey.split('.')
    const field = rest.join('_')
    out[group] = out[group] || {}
    const fr = uiFr?.[fullKey] ?? en
    // Always bilingual here (keys like "email" are labels, not addresses)
    out[group][field] = { _type: en.length > 90 ? 'localeText' : 'localeString', fr, en }
  }
  return out
}

/* ---------- Sanity document values  ->  site content (read) ---------- */

const imageUrlFromRef = (ref) => {
  // image-<id>-<w>x<h>-<ext>
  const m = /^image-([a-zA-Z0-9]+)-(\d+x\d+)-(\w+)$/.exec(ref || '')
  if (!m) return null
  return `https://cdn.sanity.io/images/${PROJECT_ID}/${DATASET}/${m[1]}-${m[2]}.${m[3]}?auto=format&fit=max&w=1600&q=82`
}
const fileUrlFromRef = (ref) => {
  // file-<id>-<ext>
  const m = /^file-([a-zA-Z0-9]+)-(\w+)$/.exec(ref || '')
  if (!m) return null
  return `https://cdn.sanity.io/files/${PROJECT_ID}/${DATASET}/${m[1]}.${m[2]}`
}

const isBlank = (v) => v === undefined || v === null || v === ''

/** Turn one Sanity value back into the plain value the site expects. */
export function fromSanity(value, lang) {
  if (Array.isArray(value)) {
    return value.map((v) => fromSanity(v, lang)).filter((v) => v !== undefined)
  }
  if (value === null || typeof value !== 'object') return value
  switch (value._type) {
    case 'localeString':
    case 'localeText': {
      const other = lang === 'fr' ? 'en' : 'fr'
      const v = !isBlank(value[lang]) ? value[lang] : value[other]
      return isBlank(v) ? undefined : v
    }
    case 'mediaImage': {
      const uploaded = imageUrlFromRef(value.upload?.asset?._ref)
      return uploaded || (isBlank(value.path) ? undefined : value.path)
    }
    case 'mediaFile': {
      const uploaded = fileUrlFromRef(value.upload?.asset?._ref)
      return uploaded || (isBlank(value.url) ? undefined : value.url)
    }
    default: {
      const out = {}
      for (const [k, v] of Object.entries(value)) {
        if (k.startsWith('_')) continue
        const plain = fromSanity(v, lang)
        if (plain !== undefined) out[k] = plain
      }
      return out
    }
  }
}

/** Deep merge: objects merge key by key, arrays and scalars replace. */
export function deepMerge(base, patch) {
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

/** Apply every published page document on top of the content for one language. */
export function applyPageDocs(content, docs, lang) {
  if (!docs?.length) return content
  let next = content
  for (const def of PAGE_DOCS) {
    const doc = docs.find((d) => d._id === def.id)
    if (!doc) continue
    for (const f of def.fields) {
      if (doc[f.name] === undefined) continue
      const plain = fromSanity(doc[f.name], lang)
      if (plain === undefined) continue
      next = setPath(next, f.path, plain)
    }
  }
  return next
}

/** Look up an edited UI string ("home.sectors_title"), or undefined. */
export function uiFromDoc(docs, fullKey, lang) {
  const doc = docs?.find?.((d) => d._id === UI_DOC.id)
  if (!doc) return undefined
  const [group, ...rest] = fullKey.split('.')
  const v = doc[group]?.[rest.join('_')]
  return v ? fromSanity(v, lang) : undefined
}
