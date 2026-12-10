/**
 * Working copy of the site for the visual editor.
 *
 * Loads the page documents from Sanity, fills what is missing with the site's
 * built-in content, keeps every change in memory (on every page, in both
 * languages) and publishes them all at once. The site in the iframe reads
 * this copy through the bridge (window.__JP_CMS__, see src/cms/visual.js).
 */
import contentEn from '../data/content.json'
import contentFr from '../data/content-fr.json'
import { uiStrings } from '../data/ui-strings.js'
import { PAGE_DOCS, UI_DOC, ALL_DOC_IDS, MENU_ENTRIES, pageDocValues, uiDocValues, defaultMenu, deepMerge } from '../cms/model.js'
import { fetchLiveContent, sanityClient } from '../lib/sanity.js'

export const PAGES = [
  { path: '/', title: 'Accueil', docId: 'pageAccueil' },
  { path: '/services', title: 'Services', docId: 'pageServices' },
  { path: '/news', title: 'Nouvelles', docId: 'pageNouvelles' },
  { path: '/contact', title: 'Contact', docId: 'pageContact' },
]
export const pageFor = (path) => PAGES.find((p) => p.path === path) || PAGES[0]

const clone = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)))
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const segKey = (seg) => (seg && typeof seg === 'object' ? `[${seg._key}]` : String(seg))
const refOf = (docId, path) => `${docId}:${path.map(segKey).join('.')}`
let keyCount = 0
export const newKey = () => `k${Date.now().toString(36)}${(keyCount++).toString(36)}`

export function getAt(obj, path) {
  let o = obj
  for (const seg of path) {
    if (o == null) return undefined
    o = seg && typeof seg === 'object' ? (Array.isArray(o) ? o.find((x) => x && x._key === seg._key) : undefined) : o[seg]
  }
  return o
}
function setAt(obj, path, value) {
  let o = obj
  for (let i = 0; i < path.length - 1; i++) {
    const seg = path[i]
    let next = seg && typeof seg === 'object' ? o.find((x) => x && x._key === seg._key) : o[seg]
    if (next == null) {
      next = typeof path[i + 1] === 'number' ? [] : {}
      o[seg] = next
    }
    o = next
  }
  const last = path[path.length - 1]
  if (last && typeof last === 'object') {
    const i = o.findIndex((x) => x && x._key === last._key)
    if (i >= 0) o[i] = value
  } else o[last] = value
}

/** Number of separate changes between two values (an order change counts once). */
function countDiff(a, b) {
  if (same(a, b)) return 0
  if (Array.isArray(a) && Array.isArray(b)) {
    const keyed = [...a, ...b].every((x) => x && typeof x === 'object' && x._key)
    if (keyed) {
      const ka = a.map((x) => x._key)
      const kb = b.map((x) => x._key)
      const common = ka.filter((k) => kb.includes(k))
      let n = common.join() !== kb.filter((k) => ka.includes(k)).join() ? 1 : 0
      n += ka.filter((k) => !kb.includes(k)).length + kb.filter((k) => !ka.includes(k)).length
      for (const k of common) n += countDiff(a.find((x) => x._key === k), b.find((x) => x._key === k))
      return n
    }
    let n = Math.abs(a.length - b.length)
    for (let i = 0; i < Math.min(a.length, b.length); i++) n += countDiff(a[i], b[i])
    return n
  }
  const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v)
  if (isObj(a) && isObj(b)) {
    if (a._type === 'mediaImage' || b._type === 'mediaImage') return 1
    let n = 0
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) n += countDiff(a[k], b[k])
    return n
  }
  return 1
}

const stripSystem = (doc) => {
  if (!doc) return {}
  const out = {}
  for (const [k, v] of Object.entries(doc)) if (!k.startsWith('_')) out[k] = v
  return out
}

/** Arrays of pictures (logos, gallery, badges): items holding one of these keys. */
const GALLERY_IMAGE_KEYS = ['src', 'logo']
const GALLERY_LABELS = {
  tech_partners: 'Logos des partenaires technologiques',
  items: 'Galerie d’interfaces',
  badges: 'Certifications',
}

export class EditorStore {
  constructor(client) {
    this.client = client
    this.listeners = new Set()
    this.subs = new Set()
    this.registry = new Map()
    this.refs = new Map()
    this.nextId = 1
    this.version = 1
    this.frameWindow = () => null
    this.lang = localStorage.getItem('jprunier-editor-lang') === 'en' ? 'en' : 'fr'
    this.work = {}
    this.saved = {}
    this.published = {}
    this.drafts = {}
    this.legacy = null
    this.snap = { ready: false, error: null, count: 0, publishing: false, status: 'idle', lang: this.lang, version: 1 }

    const self = this
    window.__JP_CMS__ = {
      get lang() {
        return self.lang
      },
      get version() {
        return self.version
      },
      overrides: () => self.overrides(),
      subscribe: (fn) => {
        self.subs.add(fn)
        return () => self.subs.delete(fn)
      },
      setLang: (lang) => self.setLang(lang),
      register: (meta) => self.register(meta),
    }
  }

  /* ---------- React side ---------- */
  attach({ frameWindow, onLive }) {
    this.frameWindow = frameWindow
    this.onLive = onLive
  }
  subscribe = (fn) => {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }
  getSnapshot = () => this.snap
  emit(patch = {}) {
    this.snap = { ...this.snap, ...patch, lang: this.lang, version: this.version }
    for (const fn of this.listeners) fn()
  }

  /* ---------- Site side (bridge) ---------- */
  overrides() {
    return { ...(this.legacy || {}), pages: Object.values(this.work) }
  }
  register({ docId, path, kind, long, value }) {
    const ref = refOf(docId, path)
    let id = this.refs.get(ref)
    if (!id) {
      id = String(this.nextId++)
      this.refs.set(ref, id)
    }
    const prev = this.registry.get(id)
    if (!prev || prev.version !== this.version) {
      this.registry.set(id, {
        id,
        docId,
        path: path.map((s) => (s && typeof s === 'object' ? { _key: s._key } : s)),
        kind,
        long: !!long,
        value,
        segs: kind === 'text' ? String(value).split('\n\n') : null,
        version: this.version,
      })
    }
    return id
  }
  meta(id) {
    return this.registry.get(id)
  }
  /** The page in the iframe is the same document: tell it to redraw with the latest copy. */
  remount() {
    const win = this.frameWindow()
    const y = win?.scrollY || 0
    this.version++
    const next = { lang: this.lang, overrides: this.overrides(), version: this.version }
    for (const fn of [...this.subs]) {
      try {
        fn(next)
      } catch {
        this.subs.delete(fn)
      }
    }
    if (win && y) for (const t of [40, 200, 600]) setTimeout(() => win.scrollTo(0, y), t)
    this.emit()
  }
  /** The iframe is about to load another page: forget the old page's listeners. */
  forgetFrame() {
    this.subs.clear()
  }
  setLang(lang) {
    if (lang !== 'fr' && lang !== 'en') return
    this.lang = lang
    localStorage.setItem('jprunier-editor-lang', lang)
    this.remount()
  }

  /* ---------- Loading ---------- */
  async load() {
    try {
      const ids = [...ALL_DOC_IDS, ...ALL_DOC_IDS.map((id) => `drafts.${id}`)]
      const [docs, live] = await Promise.all([
        this.client.fetch('*[_id in $ids]', { ids }, { perspective: 'raw' }),
        fetchLiveContent(),
      ])
      if (live) {
        const { pages: _pages, ...legacy } = live
        this.legacy = legacy
      }
      const find = (id) => docs.find((d) => d._id === id) || null
      for (const def of PAGE_DOCS) {
        const pub = find(def.id)
        this.published[def.id] = pub
        this.drafts[def.id] = find(`drafts.${def.id}`)
        const baseline = pageDocValues(def, contentEn, contentFr)
        const w = { _id: def.id, _type: def.id }
        for (const f of def.fields) w[f.name] = pub && pub[f.name] !== undefined ? clone(pub[f.name]) : baseline[f.name]
        this.work[def.id] = w
      }
      const uiPub = find(UI_DOC.id)
      this.published[UI_DOC.id] = uiPub
      this.drafts[UI_DOC.id] = find(`drafts.${UI_DOC.id}`)
      const uiBase = { ...uiDocValues(uiStrings.en, uiStrings.fr), menu: defaultMenu() }
      this.work[UI_DOC.id] = { _id: UI_DOC.id, _type: UI_DOC.id, ...deepMerge(uiBase, clone(stripSystem(uiPub))) }
      this.saved = clone(this.work)
      this.emit({ ready: true, error: null, count: 0 })
    } catch (e) {
      this.emit({ ready: false, error: e.message || String(e) })
    }
  }

  /* ---------- Changes ---------- */
  changed() {
    let count = 0
    for (const id of Object.keys(this.work)) count += countDiff(this.saved[id], this.work[id])
    this.emit({ count, status: count ? 'idle' : this.snap.status })
  }
  get dirty() {
    return this.snap.count > 0
  }

  editText(idSeg, text) {
    const dot = idSeg.lastIndexOf('.')
    const meta = this.registry.get(idSeg.slice(0, dot))
    const seg = idSeg.slice(dot + 1)
    if (!meta || meta.kind !== 'text') return
    let clean = text.replace(/\u00a0/g, ' ').replace(/\*\*\*\*/g, '')
    clean = meta.long ? clean.replace(/[ \t]*\n[\s]*/g, '\n\n') : clean.replace(/\s*\n\s*/g, ' ')
    let full
    if (seg === '*') full = clean
    else {
      meta.segs[+seg] = clean
      full = meta.segs.join('\n\n')
    }
    full = full.replace(/\n{3,}/g, '\n\n').trim()
    const doc = this.work[meta.docId]
    if (!doc) return
    setAt(doc, meta.path, full)
    this.changed()
  }

  /* ---------- Images ---------- */
  imageInfo(id) {
    const meta = this.registry.get(id)
    if (!meta || meta.kind !== 'image') return null
    const doc = this.work[meta.docId]
    const image = getAt(doc, meta.path)
    const itemSeg = meta.path[meta.path.length - 2]
    let gallery = null
    let altPath = null
    if (itemSeg && typeof itemSeg === 'object' && GALLERY_IMAGE_KEYS.includes(meta.path[meta.path.length - 1])) {
      const arrayPath = meta.path.slice(0, -2)
      const arr = getAt(doc, arrayPath)
      if (Array.isArray(arr)) {
        gallery = { docId: meta.docId, arrayPath, key: itemSeg._key, index: arr.findIndex((x) => x._key === itemSeg._key), length: arr.length }
        const item = arr[gallery.index]
        if (item?.alt?._type) altPath = [...meta.path.slice(0, -1), 'alt']
      }
    }
    const alt = altPath ? getAt(doc, altPath)?.[this.lang] || '' : ''
    return { meta, image, url: meta.value, gallery, altPath, alt }
  }

  async uploadImage(file) {
    const ready = await prepareImageFile(file)
    const asset = await this.client.assets.upload('image', ready, { filename: ready.name })
    return asset
  }
  setImage(id, assetId) {
    const meta = this.registry.get(id)
    if (!meta) return
    const doc = this.work[meta.docId]
    const image = getAt(doc, meta.path) || { _type: 'mediaImage', path: '' }
    setAt(doc, meta.path, { ...image, _type: 'mediaImage', upload: { _type: 'image', asset: { _type: 'reference', _ref: assetId } } })
    this.changed()
    this.remount()
  }
  setText(docId, path, value) {
    setAt(this.work[docId], path, value)
    this.changed()
  }
  moveItem(gallery, dir) {
    const arr = getAt(this.work[gallery.docId], gallery.arrayPath)
    const i = arr.findIndex((x) => x._key === gallery.key)
    const j = i + dir
    if (i < 0 || j < 0 || j >= arr.length) return
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
    this.changed()
    this.remount()
  }
  removeItem(gallery) {
    const arr = getAt(this.work[gallery.docId], gallery.arrayPath)
    const i = arr.findIndex((x) => x._key === gallery.key)
    if (i >= 0) arr.splice(i, 1)
    this.changed()
    this.remount()
  }

  /** Every picture list of the site: [{ ref, docId, page, path, imageKey, label, items }] */
  galleries() {
    const out = []
    const walk = (def, value, path) => {
      if (Array.isArray(value)) {
        const first = value[0]
        const imageKey = first && typeof first === 'object' ? GALLERY_IMAGE_KEYS.find((k) => first[k]?._type === 'mediaImage') : null
        if (imageKey) {
          const key = [...path].reverse().find((p) => typeof p === 'string')
          const owner = getAt(this.work[def.id], path.slice(0, -2))
          const ownerTitle = owner?.title?.fr
          let label = GALLERY_LABELS[key] || key
          if (key === 'items' && ownerTitle) label = `${label} (${ownerTitle})`
          out.push({ ref: refOf(def.id, path), docId: def.id, page: def.url, pageTitle: def.title, path, imageKey, label, items: value })
        }
        value.forEach((item, i) => walk(def, item, [...path, item && item._key ? { _key: item._key } : i]))
      } else if (value && typeof value === 'object') {
        for (const [k, v] of Object.entries(value)) if (!k.startsWith('_')) walk(def, v, [...path, k])
      }
    }
    for (const def of PAGE_DOCS) {
      const doc = this.work[def.id]
      if (doc) for (const f of def.fields) walk(def, doc[f.name], [f.name])
    }
    return out
  }
  imageUrl(item, imageKey) {
    const img = item?.[imageKey]
    const ref = img?.upload?.asset?._ref
    const m = /^image-([a-zA-Z0-9]+)-(\d+x\d+)-(\w+)$/.exec(ref || '')
    if (m) return `https://cdn.sanity.io/images/${this.client.config().projectId}/${this.client.config().dataset}/${m[1]}-${m[2]}.${m[3]}?w=400&fit=max&auto=format`
    return img?.path || ''
  }
  /** New pictures at the start or the end of a list, shaped like the first one. */
  addPhotos(gallery, assets, position) {
    const arr = getAt(this.work[gallery.docId], gallery.path)
    const template = arr[0]
    const items = assets.map(({ id, name }) => {
      const item = {}
      for (const [k, v] of Object.entries(template)) {
        if (k === '_key') continue
        if (k === gallery.imageKey) item[k] = { _type: 'mediaImage', path: '', upload: { _type: 'image', asset: { _type: 'reference', _ref: id } } }
        else if (v && typeof v === 'object' && /^locale(String|Text)$/.test(v._type)) item[k] = { _type: v._type, fr: name, en: name }
        else if (typeof v === 'string') item[k] = ''
        else item[k] = clone(v)
      }
      item._key = newKey()
      return item
    })
    if (position === 'debut') arr.unshift(...items)
    else arr.push(...items)
    this.changed()
    this.remount()
  }
  setOrder(gallery, keys) {
    const arr = getAt(this.work[gallery.docId], gallery.path)
    const byKey = new Map(arr.map((x) => [x._key, x]))
    const next = keys.map((k) => byKey.get(k)).filter(Boolean)
    arr.splice(0, arr.length, ...next)
    this.changed()
    this.remount()
  }

  /* ---------- Sections, menu, Google ---------- */
  sections(docId) {
    return this.work[docId]?.sections || null
  }
  setSections(docId, list) {
    this.work[docId].sections = list
    this.changed()
    this.remount()
  }
  menu() {
    const ui = this.work[UI_DOC.id]
    const list = Array.isArray(ui.menu) && ui.menu.length ? ui.menu : defaultMenu()
    const seen = new Set(list.map((m) => m.id))
    const all = [...list, ...defaultMenu().filter((m) => !seen.has(m.id))]
    return all
      .filter((m) => MENU_ENTRIES.some((e) => e.id === m.id))
      .map((m) => {
        const entry = MENU_ENTRIES.find((e) => e.id === m.id)
        const [group, ...rest] = entry.label.split('.')
        return { ...m, title: entry.title, label: clone(ui[group]?.[rest.join('_')]) || { fr: '', en: '' } }
      })
  }
  ctaLabel() {
    return clone(this.work[UI_DOC.id].nav?.schedule) || { _type: 'localeString', fr: '', en: '' }
  }
  setMenu(entries, cta) {
    const ui = this.work[UI_DOC.id]
    ui.menu = entries.map((m) => ({ _key: m._key || m.id, _type: 'menuItem', id: m.id, visible: m.visible !== false }))
    ui.nav = ui.nav || {}
    for (const m of entries) {
      const entry = MENU_ENTRIES.find((e) => e.id === m.id)
      const field = entry.label.split('.').slice(1).join('_')
      ui.nav[field] = { _type: 'localeString', ...(ui.nav[field] || {}), fr: m.label.fr, en: m.label.en }
    }
    ui.nav.schedule = { _type: 'localeString', ...(ui.nav.schedule || {}), fr: cta.fr, en: cta.en }
    this.changed()
    this.remount()
  }
  seo(docId) {
    const s = this.work[docId]?.seo || {}
    return {
      title: { fr: s.title?.fr || '', en: s.title?.en || '' },
      description: { fr: s.description?.fr || '', en: s.description?.en || '' },
    }
  }
  setSeo(docId, value) {
    this.work[docId].seo = {
      title: { _type: 'localeString', fr: value.title.fr, en: value.title.en },
      description: { _type: 'localeText', fr: value.description.fr, en: value.description.en },
    }
    this.changed()
  }

  /* ---------- Undo, publish ---------- */
  undoAll() {
    this.work = clone(this.saved)
    this.changed()
    this.remount()
  }

  async publish() {
    const tx = this.client.transaction()
    const touched = []
    for (const id of Object.keys(this.work)) {
      const fields = {}
      for (const k of Object.keys(this.work[id])) {
        if (k.startsWith('_')) continue
        if (!same(this.work[id][k], this.saved[id]?.[k])) fields[k] = this.work[id][k]
      }
      if (!Object.keys(fields).length) continue
      touched.push(id)
      if (!this.published[id]) tx.createIfNotExists({ _id: id, _type: id })
      tx.patch(id, (p) => p.set(fields))
      // A draft started in the advanced editor gets the same change, so it does not undo it later
      if (this.drafts[id]) tx.patch(`drafts.${id}`, (p) => p.set(fields))
    }
    if (!touched.length) return { nothing: true }
    this.emit({ publishing: true })
    try {
      await tx.commit({ visibility: 'sync' })
      const fresh = await this.client.fetch('*[_id in $ids]', { ids: [...touched, ...touched.map((id) => `drafts.${id}`)] }, { perspective: 'raw' })
      for (const id of touched) {
        this.published[id] = fresh.find((d) => d._id === id) || this.published[id]
        this.drafts[id] = fresh.find((d) => d._id === `drafts.${id}`) || null
      }
      this.saved = clone(this.work)
      this.emit({ publishing: false, count: 0, status: 'published', publishedAt: Date.now() })
      this.watchLive(touched.map((id) => ({ id, rev: this.published[id]?._rev })))
      return { pages: touched.length }
    } catch (e) {
      this.emit({ publishing: false })
      throw e
    }
  }

  /** The public site reads Sanity's CDN: wait until it serves the new version. */
  async watchLive(expected) {
    const started = this.snap.publishedAt
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => setTimeout(r, 4000))
      if (this.snap.publishedAt !== started || this.snap.status !== 'published') return
      try {
        const live = await sanityClient.fetch('*[_id in $ids]{_id,_rev}', { ids: expected.map((e) => e.id) })
        if (expected.every((e) => live.find((l) => l._id === e.id)?._rev === e.rev)) {
          this.emit({ status: 'live' })
          this.onLive?.()
          return
        }
      } catch {
        /* try again */
      }
    }
  }
}

/** Photos from a phone (HEIC) or very large files are turned into a JPEG first. */
async function prepareImageFile(file) {
  const heic = /hei[cf]/i.test(file.type) || /\.(heic|heif)$/i.test(file.name)
  if (!heic && file.size < 12e6) return file
  let source
  try {
    source = await createImageBitmap(file)
  } catch {
    throw new Error(`« ${file.name} » ne s’ouvre pas dans ton navigateur. Enregistre la photo en JPG, puis réessaie.`)
  }
  const k = Math.min(1, 2400 / source.width)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(source.width * k)
  canvas.height = Math.round(source.height * k)
  canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height)
  const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', 0.86))
  return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' })
}
