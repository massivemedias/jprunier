/**
 * Makes the site in the iframe editable: finds the markers that the site
 * puts around each editable text (src/cms/visual.js), removes them, and
 * turns those texts into in-place editors. Pictures open the photo window.
 */
import { TOKEN_RE, decodeId, stripMarks } from '../cms/visual.js'

const STYLE = `
[data-cms] { outline: 1px dashed transparent; outline-offset: 4px; border-radius: 2px; cursor: text; transition: outline-color .15s, background-color .15s; }
[data-cms]:hover { outline-color: rgba(155,125,255,.85); }
[data-cms]:focus { outline: 2px solid #9b7dff; background-color: rgba(116,86,241,.14); }
html.cms-zones [data-cms] { outline-color: rgba(232,131,58,.9); }
html.cms-zones [data-cms]:focus { outline-color: #9b7dff; }
[data-cms-img] { cursor: pointer; transition: outline-color .15s, filter .15s; outline: 2px solid transparent; outline-offset: 3px; }
[data-cms-img]:hover { outline-color: #9b7dff; filter: brightness(1.08); }
html.cms-zones [data-cms-img] { outline: 2px dashed rgba(232,131,58,.95); }
.cms-fond { position: absolute; z-index: 30; top: 104px; right: 24px; font: 600 13px/1 system-ui, sans-serif; color: #fff; background: rgba(15,29,46,.82); border: 1px solid rgba(155,125,255,.7); padding: 9px 13px; border-radius: 8px; cursor: pointer; backdrop-filter: blur(6px); }
.cms-fond:hover { background: #7456f1; border-color: #7456f1; }
html.cms-zones .cms-fond { border-color: #e8833a; }
`

const OBS = { childList: true, subtree: true, characterData: true }
const norm = (s) => (s || '').replace(/\*\*(.*?)\*\*/g, '$1').replace(/\s+/g, ' ').trim()

/** Text of an edited block, with **bold** kept and line breaks as \n. */
function serialize(el) {
  let out = ''
  const walk = (node) => {
    for (const c of node.childNodes) {
      if (c.nodeType === 3) out += c.nodeValue
      else if (c.nodeType !== 1 || c.classList.contains('cms-fond')) continue
      else if (c.nodeName === 'BR') out += '\n'
      else if (c.nodeName === 'STRONG' || c.nodeName === 'B') {
        out += '**'
        walk(c)
        out += '**'
      } else if (c.nodeName === 'DIV' || c.nodeName === 'P') {
        if (out && !out.endsWith('\n')) out += '\n'
        walk(c)
      } else walk(c)
    }
  }
  walk(el)
  return stripMarks(out)
}

function commonElement(doc, a, b) {
  if (a === b) return a.parentElement
  const r = doc.createRange()
  r.setStart(a, 0)
  r.setEnd(b, 0)
  const c = r.commonAncestorContainer
  return c.nodeType === 1 ? c : c.parentElement
}

export function instrument(win, h) {
  const doc = win.document
  if (!doc?.body) return null
  const style = doc.createElement('style')
  style.textContent = STYLE
  doc.head.append(style)
  doc.documentElement.classList.toggle('cms-zones', !!h.zones)

  const probe = doc.createElement('div')
  try {
    probe.contentEditable = 'plaintext-only'
  } catch {
    /* not supported */
  }
  const editMode = probe.contentEditable === 'plaintext-only' ? 'plaintext-only' : 'true'

  function claim(start, end, idSeg, expected) {
    const want = norm(expected)
    if (!want) return false
    let el = commonElement(doc, start, end)
    if (!el || el === doc.body || el.closest('head, script, style, select, option, textarea, svg')) return false
    if (norm(el.textContent) !== want) {
      // The text shares its block with other text: give it its own span
      if (start !== end || norm(start.nodeValue) !== want || !start.parentNode) return false
      const span = doc.createElement('span')
      span.setAttribute('data-cms-wrap', '')
      start.parentNode.insertBefore(span, start)
      span.appendChild(start)
      el = span
    }
    if (el.getAttribute('data-cms') !== idSeg) el.setAttribute('data-cms', idSeg)
    if (el.getAttribute('contenteditable') !== editMode) el.setAttribute('contenteditable', editMode)
    el.spellcheck = true
    return true
  }

  function scan() {
    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT)
    const found = []
    const open = []
    const touched = []
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const v = n.nodeValue
      if (!/[\u2062\u2063]/.test(v)) continue
      touched.push(n)
      TOKEN_RE.lastIndex = 0
      let m
      while ((m = TOKEN_RE.exec(v))) {
        if (m[1] !== undefined) open.push({ idSeg: decodeId(m[1]), start: n })
        else {
          const o = open.pop()
          if (o) found.push({ ...o, end: n })
        }
      }
    }
    for (const n of touched) n.nodeValue = stripMarks(n.nodeValue)

    const missed = new Map()
    for (const o of found) {
      const dot = o.idSeg.lastIndexOf('.')
      const id = o.idSeg.slice(0, dot)
      const meta = h.meta(id)
      if (!meta || meta.kind !== 'text') continue
      if (claim(o.start, o.end, o.idSeg, meta.segs?.[+o.idSeg.slice(dot + 1)])) continue
      if (!missed.has(id)) missed.set(id, [])
      missed.get(id).push(o)
    }
    // Paragraphs shown together in one block: edit the whole text at once
    for (const [id, list] of missed) {
      const meta = h.meta(id)
      if (list.length > 1 && meta) claim(list[0].start, list[list.length - 1].end, `${id}.*`, meta.segs.join(' '))
    }

    for (const img of doc.querySelectorAll('img[src*="cms="]')) {
      const m = /[#&]cms=(\d+)/.exec(img.getAttribute('src'))
      if (m && img.getAttribute('data-cms-img') !== m[1]) img.setAttribute('data-cms-img', m[1])
    }
    for (const el of doc.querySelectorAll('[style*="cms="]')) {
      const m = /[#&]cms=(\d+)/.exec(el.getAttribute('style'))
      if (!m) continue
      let btn = [...el.children].find((c) => c.classList.contains('cms-fond'))
      if (!btn) {
        if (win.getComputedStyle(el).position === 'static') el.style.position = 'relative'
        btn = doc.createElement('button')
        btn.type = 'button'
        btn.className = 'cms-fond'
        btn.textContent = 'Changer l’image de fond'
        el.append(btn)
      }
      btn.setAttribute('data-cms-bg', m[1])
    }
    // Top banner still on its default picture: it can get one too
    if (h.heroImage) {
      for (const el of doc.querySelectorAll('section.hero')) {
        if ([...el.children].some((c) => c.classList.contains('cms-fond'))) continue
        const url = /url\(["']?([^"')]+)["']?\)/.exec(win.getComputedStyle(el).backgroundImage || '')?.[1] || ''
        const id = h.heroImage(url)
        if (!id) continue
        if (win.getComputedStyle(el).position === 'static') el.style.position = 'relative'
        const btn = doc.createElement('button')
        btn.type = 'button'
        btn.className = 'cms-fond'
        btn.textContent = 'Changer l’image de fond'
        btn.setAttribute('data-cms-bg', id)
        el.append(btn)
      }
    }
  }

  let queued = false
  const observer = new win.MutationObserver(() => {
    if (queued) return
    queued = true
    win.requestAnimationFrame(() => {
      queued = false
      scan()
      observer.takeRecords()
    })
  })
  scan()
  observer.observe(doc.body, OBS)

  const stop = (e) => {
    e.preventDefault()
    e.stopPropagation()
  }
  const onClick = (e) => {
    const t = e.target
    if (!t?.closest) return
    const bg = t.closest('[data-cms-bg]')
    if (bg) {
      stop(e)
      return h.onImage(bg.getAttribute('data-cms-bg'))
    }
    if (t.closest('[data-cms]')) return stop(e)
    const img = t.closest('[data-cms-img]')
    if (img) {
      stop(e)
      return h.onImage(img.getAttribute('data-cms-img'))
    }
    // Links stay put in the editor: pages are chosen in the "Page" list
    if (t.closest('a[href]')) stop(e)
  }
  const onInput = (e) => {
    const el = e.target?.closest?.('[data-cms]')
    if (!el) return
    const idSeg = el.getAttribute('data-cms')
    h.onText(idSeg, serialize(el))
    // Same text shown twice on the page: keep the copies in step
    for (const other of doc.querySelectorAll(`[data-cms="${idSeg}"]`)) {
      if (other !== el && other.childNodes.length === 1 && other.firstChild.nodeType === 3) other.firstChild.nodeValue = el.textContent
    }
  }
  const onKey = (e) => {
    const el = e.target?.closest?.('[data-cms]')
    if (!el) return
    const meta = h.meta(el.getAttribute('data-cms').replace(/\.[^.]*$/, ''))
    if (e.key === 'Enter' && !e.isComposing) {
      stop(e)
      if (meta?.long) {
        if (win.getComputedStyle(el).whiteSpace === 'normal') el.style.whiteSpace = 'pre-line'
        doc.execCommand('insertLineBreak')
      } else el.blur()
      return
    }
    if (e.key === 'Escape') {
      el.blur()
      return
    }
    if (e.key === ' ' && el.closest('button, a')) {
      stop(e)
      doc.execCommand('insertText', false, ' ')
      return
    }
    e.stopPropagation()
  }
  const onPaste = (e) => {
    const el = e.target?.closest?.('[data-cms]')
    if (!el) return
    stop(e)
    const text = (e.clipboardData?.getData('text/plain') || '').replace(/\r/g, '')
    doc.execCommand('insertText', false, text)
  }
  const onSubmit = (e) => e.preventDefault()
  const onDrag = (e) => {
    if (e.target?.closest?.('[data-cms-img], a')) e.preventDefault()
  }

  win.addEventListener('click', onClick, true)
  doc.addEventListener('input', onInput, true)
  doc.addEventListener('keydown', onKey, true)
  doc.addEventListener('paste', onPaste, true)
  doc.addEventListener('submit', onSubmit, true)
  doc.addEventListener('dragstart', onDrag, true)

  return {
    setZones(on) {
      doc.documentElement.classList.toggle('cms-zones', !!on)
    },
    destroy() {
      observer.disconnect()
      try {
        win.removeEventListener('click', onClick, true)
        doc.removeEventListener('input', onInput, true)
        doc.removeEventListener('keydown', onKey, true)
        doc.removeEventListener('paste', onPaste, true)
        doc.removeEventListener('submit', onSubmit, true)
        doc.removeEventListener('dragstart', onDrag, true)
      } catch {
        /* the page is gone */
      }
    },
  }
}
