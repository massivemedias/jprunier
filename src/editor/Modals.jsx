/**
 * Windows of the visual editor: photo, add or move photos, sections, menu, Google.
 */
import { useEffect, useMemo, useState } from 'react'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Eye, EyeOff, X } from 'lucide-react'

export function Modal({ title, subtitle, children, footer, onClose, wide }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="jpe-modale" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`jpe-fenetre ${wide ? 'large' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <header>
          <h2>
            {title}
            {subtitle && <small>{subtitle}</small>}
          </h2>
          <button className="jpe-fermer" onClick={onClose} aria-label="Fermer">
            <X />
          </button>
        </header>
        <div className="jpe-contenu">{children}</div>
        {footer && <footer>{footer}</footer>}
      </div>
    </div>
  )
}

const pickFiles = (multiple) =>
  new Promise((ok) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/*,.heic,.heif'
    input.multiple = multiple
    input.hidden = true
    input.onchange = () => {
      ok([...input.files])
      input.remove()
    }
    input.oncancel = () => {
      ok([])
      input.remove()
    }
    document.body.append(input)
    input.click()
  })

const niceName = (file) =>
  file.name
    .replace(/\.[^.]+$/, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\w/, (c) => c.toUpperCase())

/* ---------- One photo ---------- */
export function PhotoModal({ store, id, toast, onClose }) {
  const [info, setInfo] = useState(() => store.imageInfo(id))
  const [preview, setPreview] = useState(info?.url || '')
  const [alt, setAlt] = useState(info?.alt || '')
  const [busy, setBusy] = useState(false)
  if (!info) return null
  const lang = store.lang
  const g = info.gallery
  const isBackground = !g && info.meta.path.includes('backgroundImage')

  const replace = async () => {
    const [file] = await pickFiles(false)
    if (!file) return
    setBusy(true)
    try {
      const asset = await store.uploadImage(file)
      store.setImage(id, asset._id)
      setPreview(asset.url)
      toast(isBackground ? 'Image de fond remplacée. Clique « Publier » pour la mettre en ligne.' : 'Photo remplacée. Clique « Publier » pour la mettre en ligne.')
    } catch (e) {
      toast(`Photo pas envoyée : ${e.message}`, true)
    }
    setBusy(false)
  }
  const move = (dir) => {
    store.moveItem(g, dir)
    setInfo(store.imageInfo(id))
  }
  const remove = () => {
    if (!window.confirm('Retirer cette photo du site ?')) return
    store.removeItem(g)
    toast('Photo retirée. Clique « Publier » pour mettre la page à jour.')
    onClose()
  }
  const ok = () => {
    if (info.altPath && alt.trim() !== info.alt) store.setText(info.meta.docId, [...info.altPath, lang], alt.replace(/\s+/g, ' ').trim())
    onClose()
  }

  return (
    <Modal
      title={isBackground ? 'Image de fond' : 'Photo'}
      onClose={onClose}
      footer={
        <>
          {g ? (
            <button className="jpe-btn danger" onClick={remove} disabled={busy}>
              Retirer du site
            </button>
          ) : (
            <span />
          )}
          <div className="jpe-actions">
            <button className="jpe-btn" onClick={replace} disabled={busy}>
              {busy ? 'Envoi…' : isBackground ? 'Changer l’image' : 'Remplacer la photo'}
            </button>
            <button className="jpe-btn plein" onClick={ok} disabled={busy}>
              OK
            </button>
          </div>
        </>
      }
    >
      <div className="jpe-photo">{preview ? <img src={preview} alt="" /> : <p className="jpe-doux">Aucune image</p>}</div>
      {busy && (
        <p className="jpe-aide">
          <span className="jpe-tourne" /> Envoi de la photo…
        </p>
      )}
      {info.altPath && (
        <label className="jpe-champ">
          <span>Description de la photo{lang === 'en' ? ' (anglais)' : ''}, lue par Google et par les personnes aveugles</span>
          <textarea rows={2} value={alt} onChange={(e) => setAlt(e.target.value)} />
        </label>
      )}
      {g && (
        <div className="jpe-ordre">
          <span>
            Place : {g.index + 1} sur {g.length}
          </span>
          <button className="jpe-btn petit" disabled={g.index === 0} onClick={() => move(-1)}>
            <ArrowLeft /> Avant
          </button>
          <button className="jpe-btn petit" disabled={g.index >= g.length - 1} onClick={() => move(1)}>
            Après <ArrowRight />
          </button>
        </div>
      )}
      {isBackground && <p className="jpe-aide">Une image large et sombre donne le meilleur résultat : le texte blanc reste lisible par-dessus.</p>}
    </Modal>
  )
}

/* ---------- Add photos ---------- */
export function AddPhotosModal({ store, page, toast, onClose, onGoTo }) {
  const galleries = useMemo(() => store.galleries(), [store])
  const first = galleries.findIndex((g) => g.page === page)
  const [choice, setChoice] = useState(String(Math.max(0, first)))
  const [position, setPosition] = useState('fin')
  const [progress, setProgress] = useState(null)

  const go = async () => {
    const gallery = galleries[+choice]
    if (!gallery) return
    const files = await pickFiles(true)
    if (!files.length) return
    const assets = []
    try {
      for (let i = 0; i < files.length; i++) {
        setProgress(`Envoi de la photo ${i + 1} sur ${files.length}…`)
        const asset = await store.uploadImage(files[i])
        assets.push({ id: asset._id, name: niceName(files[i]) })
      }
    } catch (e) {
      toast(`Photo pas envoyée : ${e.message}`, true)
    }
    setProgress(null)
    if (!assets.length) return
    store.addPhotos(gallery, assets, position)
    if (gallery.page !== page) onGoTo(gallery.page)
    toast(`${assets.length} photo${assets.length > 1 ? 's ajoutées' : ' ajoutée'}. Clique un nom sous une photo pour l’écrire, puis « Publier ».`)
    onClose()
  }

  return (
    <Modal
      title="Ajouter des photos"
      onClose={onClose}
      footer={
        <>
          <button className="jpe-btn" onClick={onClose} disabled={!!progress}>
            Annuler
          </button>
          <button className="jpe-btn plein" onClick={go} disabled={!!progress || !galleries.length}>
            Choisir les photos…
          </button>
        </>
      }
    >
      <p className="jpe-aide">Choisis d’abord l’endroit exact où les photos doivent apparaître. Rien ne bouge sur ton site tant que tu n’as pas cliqué « Publier ».</p>
      <label className="jpe-champ">
        <span>Endroit</span>
        <select value={choice} onChange={(e) => setChoice(e.target.value)}>
          {galleries.map((g, i) => (
            <option key={g.ref} value={i}>
              {g.pageTitle} : {g.label} ({g.items.length} photo{g.items.length > 1 ? 's' : ''})
            </option>
          ))}
        </select>
      </label>
      <label className="jpe-champ">
        <span>Position</span>
        <select value={position} onChange={(e) => setPosition(e.target.value)}>
          <option value="fin">à la fin, après les photos déjà là</option>
          <option value="debut">au début, avant les autres</option>
        </select>
      </label>
      <p className="jpe-aide">Tu peux en choisir plusieurs d’un coup. Les photos de téléphone (HEIC) sont converties toutes seules.</p>
      {progress && (
        <p className="jpe-aide">
          <span className="jpe-tourne" /> {progress}
        </p>
      )}
    </Modal>
  )
}

/* ---------- Move photos ---------- */
export function MovePhotosModal({ store, page, toast, onClose }) {
  const galleries = useMemo(() => store.galleries(), [store])
  const first = galleries.findIndex((g) => g.page === page)
  const [choice, setChoice] = useState(Math.max(0, first))
  const gallery = galleries[choice]
  const [order, setOrder] = useState(() => gallery?.items.map((x) => x._key) || [])
  const changeGallery = (i) => {
    setChoice(i)
    setOrder(galleries[i].items.map((x) => x._key))
  }
  const byKey = useMemo(() => new Map((gallery?.items || []).map((x) => [x._key, x])), [gallery])
  const move = (i, dir) => {
    const j = i + dir
    if (j < 0 || j >= order.length) return
    const next = [...order]
    ;[next[i], next[j]] = [next[j], next[i]]
    setOrder(next)
  }
  const save = () => {
    if (order.join() === gallery.items.map((x) => x._key).join()) {
      onClose()
      return toast('L’ordre n’a pas changé.')
    }
    store.setOrder(gallery, order)
    toast('Nouvel ordre prêt. Clique « Publier » pour le mettre en ligne.')
    onClose()
  }
  const labelOf = (item) => {
    for (const k of ['caption', 'name', 'alt']) {
      const v = item?.[k]
      if (v && typeof v === 'object') return v[store.lang] || v.fr || v.en || ''
      if (typeof v === 'string' && v) return v
    }
    return ''
  }

  return (
    <Modal
      title="Déplacer des photos"
      subtitle="Change l’ordre des photos d’une galerie avec les flèches."
      wide
      onClose={onClose}
      footer={
        <>
          <button className="jpe-btn" onClick={onClose}>
            Annuler
          </button>
          <button className="jpe-btn plein" onClick={save} disabled={!gallery}>
            OK
          </button>
        </>
      }
    >
      <label className="jpe-champ">
        <span>Galerie</span>
        <select value={choice} onChange={(e) => changeGallery(+e.target.value)}>
          {galleries.map((g, i) => (
            <option key={g.ref} value={i}>
              {g.pageTitle} : {g.label}
            </option>
          ))}
        </select>
      </label>
      <div className="jpe-vignettes">
        {order.map((key, i) => {
          const item = byKey.get(key)
          return (
            <figure key={key}>
              <div className="img">
                <img src={store.imageUrl(item, gallery.imageKey)} alt="" loading="lazy" />
              </div>
              <figcaption>
                <b>{i + 1}</b> {labelOf(item)}
              </figcaption>
              <div className="fleches">
                <button className="jpe-btn petit" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Avant">
                  <ArrowLeft />
                </button>
                <button className="jpe-btn petit" disabled={i === order.length - 1} onClick={() => move(i, 1)} aria-label="Après">
                  <ArrowRight />
                </button>
              </div>
            </figure>
          )
        })}
      </div>
    </Modal>
  )
}

/* ---------- Sections ---------- */
export function SectionsModal({ store, docId, pageTitle, toast, onClose }) {
  const [start] = useState(() => JSON.stringify(store.sections(docId)))
  const [items, setItems] = useState(() => JSON.parse(start))
  const lang = store.lang
  const move = (i, dir) => {
    const j = i + dir
    if (j < 0 || j >= items.length) return
    const next = [...items]
    ;[next[i], next[j]] = [next[j], next[i]]
    setItems(next)
  }
  const toggle = (i) => {
    const visible = items.filter((s) => s.visible !== false).length
    if (items[i].visible !== false && visible <= 1) return toast('Garde au moins une section visible sur la page.', true)
    setItems(items.map((s, k) => (k === i ? { ...s, visible: s.visible === false } : s)))
  }
  const save = () => {
    if (JSON.stringify(items) === start) {
      onClose()
      return toast('Rien n’a changé dans l’organisation.')
    }
    store.setSections(docId, items)
    toast('Organisation prête. Clique « Publier » pour la mettre en ligne.')
    onClose()
  }
  return (
    <Modal
      title="Organiser les sections"
      subtitle={`Page ${pageTitle} : monte, descends ou cache un bloc.`}
      onClose={onClose}
      footer={
        <>
          <button className="jpe-btn" onClick={onClose}>
            Annuler
          </button>
          <button className="jpe-btn plein" onClick={save}>
            OK
          </button>
        </>
      }
    >
      <ol className="jpe-liste">
        {items.map((s, i) => (
          <li key={s._key || s.id} className={s.visible === false ? 'cachee' : ''}>
            <span className="num">{i + 1}</span>
            <span className="nom">{s.name?.[lang] || s.name?.fr || s.id}</span>
            <button className="jpe-btn petit" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Monter">
              <ArrowUp />
            </button>
            <button className="jpe-btn petit" disabled={i === items.length - 1} onClick={() => move(i, 1)} aria-label="Descendre">
              <ArrowDown />
            </button>
            <button className={`jpe-btn petit vue ${s.visible === false ? '' : 'actif'}`} onClick={() => toggle(i)}>
              {s.visible === false ? (
                <>
                  <EyeOff /> Cachée
                </>
              ) : (
                <>
                  <Eye /> Affichée
                </>
              )}
            </button>
          </li>
        ))}
      </ol>
      <p className="jpe-aide">Une section cachée reste gardée : tu peux la réafficher plus tard.</p>
    </Modal>
  )
}

/* ---------- Menu ---------- */
export function MenuModal({ store, toast, onClose }) {
  const [start] = useState(() => JSON.stringify({ menu: store.menu(), cta: store.ctaLabel() }))
  const [entries, setEntries] = useState(() => JSON.parse(start).menu)
  const [cta, setCta] = useState(() => JSON.parse(start).cta)
  const move = (i, dir) => {
    const j = i + dir
    if (j < 0 || j >= entries.length) return
    const next = [...entries]
    ;[next[i], next[j]] = [next[j], next[i]]
    setEntries(next)
  }
  const toggle = (i) => {
    const visible = entries.filter((m) => m.visible !== false).length
    if (entries[i].visible !== false && visible <= 1) return toast('Garde au moins un onglet visible.', true)
    setEntries(entries.map((m, k) => (k === i ? { ...m, visible: m.visible === false } : m)))
  }
  const setLabel = (i, lang, value) => setEntries(entries.map((m, k) => (k === i ? { ...m, label: { ...m.label, [lang]: value } } : m)))
  const save = () => {
    if (entries.some((m) => !m.label.fr?.trim() || !m.label.en?.trim()) || !cta.fr?.trim() || !cta.en?.trim()) return toast('Un nom est vide.', true)
    if (JSON.stringify({ menu: entries, cta }) === start) {
      onClose()
      return toast('Rien n’a changé dans le menu.')
    }
    store.setMenu(entries, cta)
    toast('Menu prêt. Clique « Publier » pour le mettre en ligne.')
    onClose()
  }
  return (
    <Modal
      title="Ordre du menu"
      subtitle="Les onglets du haut du site, dans l’ordre où ils apparaissent."
      wide
      onClose={onClose}
      footer={
        <>
          <button className="jpe-btn" onClick={onClose}>
            Annuler
          </button>
          <button className="jpe-btn plein" onClick={save}>
            OK
          </button>
        </>
      }
    >
      <ol className="jpe-liste menu">
        {entries.map((m, i) => (
          <li key={m.id} className={m.visible === false ? 'cachee' : ''}>
            <span className="num">{i + 1}</span>
            <label className="jpe-champ">
              <span>Français</span>
              <input value={m.label.fr || ''} onChange={(e) => setLabel(i, 'fr', e.target.value)} />
            </label>
            <label className="jpe-champ">
              <span>English</span>
              <input value={m.label.en || ''} onChange={(e) => setLabel(i, 'en', e.target.value)} />
            </label>
            <button className="jpe-btn petit" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Monter">
              <ArrowUp />
            </button>
            <button className="jpe-btn petit" disabled={i === entries.length - 1} onClick={() => move(i, 1)} aria-label="Descendre">
              <ArrowDown />
            </button>
            <button className={`jpe-btn petit vue ${m.visible === false ? '' : 'actif'}`} onClick={() => toggle(i)}>
              {m.visible === false ? (
                <>
                  <EyeOff /> Caché
                </>
              ) : (
                <>
                  <Eye /> Affiché
                </>
              )}
            </button>
          </li>
        ))}
      </ol>
      <div className="jpe-bloc">
        <h3>Bouton à droite du menu</h3>
        <div className="jpe-deux">
          <label className="jpe-champ">
            <span>Français</span>
            <input value={cta.fr || ''} onChange={(e) => setCta({ ...cta, fr: e.target.value })} />
          </label>
          <label className="jpe-champ">
            <span>English</span>
            <input value={cta.en || ''} onChange={(e) => setCta({ ...cta, en: e.target.value })} />
          </label>
        </div>
      </div>
      <p className="jpe-aide">Le menu déroulant « Services » suit l’ordre des services de la page Services.</p>
    </Modal>
  )
}

/* ---------- Google ---------- */
export function GoogleModal({ store, docId, page, pageTitle, toast, onClose }) {
  const [start] = useState(() => JSON.stringify(store.seo(docId)))
  const [v, setV] = useState(() => JSON.parse(start))
  const [lang, setLang] = useState(store.lang)
  const set = (field, value) => setV({ ...v, [field]: { ...v[field], [lang]: value } })
  const save = () => {
    if (JSON.stringify(v) === start) {
      onClose()
      return toast('Rien n’a changé.')
    }
    if (!v.title.fr.trim() || !v.title.en.trim()) return toast('Le titre ne peut pas être vide (français et anglais).', true)
    store.setSeo(docId, v)
    toast('Titre et description prêts. Clique « Publier » pour les mettre en ligne.')
    onClose()
  }
  const t = v.title[lang]
  const d = v.description[lang]
  return (
    <Modal
      title="Titre et description Google"
      subtitle={`Page ${pageTitle} : ce que Google affiche dans ses résultats.`}
      wide
      onClose={onClose}
      footer={
        <>
          <button className="jpe-btn" onClick={onClose}>
            Annuler
          </button>
          <button className="jpe-btn plein" onClick={save}>
            OK
          </button>
        </>
      }
    >
      <div className="jpe-onglets-lang">
        <button className={lang === 'fr' ? 'actif' : ''} onClick={() => setLang('fr')}>
          Français
        </button>
        <button className={lang === 'en' ? 'actif' : ''} onClick={() => setLang('en')}>
          English
        </button>
      </div>
      <label className="jpe-champ">
        <span>
          Titre <em className={t.length > 60 ? 'trop' : ''}>{t.length} / 60</em>
        </span>
        <input value={t} onChange={(e) => set('title', e.target.value)} />
      </label>
      <label className="jpe-champ">
        <span>
          Description <em className={d.length > 160 ? 'trop' : ''}>{d.length} / 160</em>
        </span>
        <textarea rows={3} value={d} onChange={(e) => set('description', e.target.value)} />
      </label>
      <div className="jpe-google">
        <small>jprunier.com{page === '/' ? '' : ` › ${page.slice(1)}`}</small>
        <b>{t || 'Titre de la page'}</b>
        <p>{d.length > 160 ? `${d.slice(0, 157)}…` : d || 'Description de la page.'}</p>
      </div>
      <p className="jpe-aide">Au-delà de 60 caractères pour le titre et 160 pour la description, Google coupe le texte.</p>
    </Modal>
  )
}
