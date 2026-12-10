/**
 * "Mon site": the visual editor at /admin. Jerome sees his real site, clicks a
 * text to change it, clicks a picture to replace it, then clicks "Publier".
 * The full Sanity Studio stays available at /admin/studio ("Éditeur avancé").
 */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { ExternalLink, LayoutPanelTop, LogOut, MousePointerClick, SlidersHorizontal } from 'lucide-react'
import { restoreSession, loginProviders, logout } from './auth.js'
import { EditorStore, PAGES, pageFor } from './store.js'
import { instrument } from './frame.js'
import { PhotoModal, AddPhotosModal, MovePhotosModal, SectionsModal, MenuModal, GoogleModal } from './Modals.jsx'
import './editor.css'

/* The site's own stylesheet must not leak into the editor. */
function isolateFromSiteStyles() {
  if (typeof document === 'undefined') return
  for (const link of document.querySelectorAll('link[rel="stylesheet"]')) {
    if (/\/assets\/index-[^/]*\.css/.test(link.href)) link.media = 'not all'
  }
  for (const style of document.querySelectorAll('style[data-vite-dev-id]')) {
    if (/\/src\//.test(style.dataset.viteDevId) && !/\/src\/editor\//.test(style.dataset.viteDevId)) style.media = 'not all'
  }
  document.documentElement.removeAttribute('data-theme')
  document.title = 'Mon site · JPrunier'
}
isolateFromSiteStyles()

const GUIDE_KEY = 'jprunier-editeur-guide'
const PAGE_KEY = 'jprunier-editeur-page'

export function Monogram({ size = 36 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id="jpe-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#9b7dff" />
          <stop offset="1" stopColor="#6344d9" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill="url(#jpe-g)" />
      <text x="32" y="41" textAnchor="middle" fontFamily="Nunito, system-ui, sans-serif" fontWeight="800" fontSize="25" fill="#fff">
        JP
      </text>
    </svg>
  )
}

/* ---------- Sign in ---------- */
function Login({ error }) {
  const [providers, setProviders] = useState(null)
  const [failed, setFailed] = useState(null)
  useEffect(() => {
    loginProviders().then(setProviders, (e) => setFailed(e.message))
  }, [])
  return (
    <div className="jpe-connexion">
      <div className="jpe-boite">
        <Monogram size={64} />
        <h1>Mon site</h1>
        <p>Connecte-toi pour modifier jprunier.com : les textes, les photos, l’ordre des sections et du menu.</p>
        {(error || failed) && <p className="jpe-alerte">{error || failed}</p>}
        <div className="jpe-fournisseurs">
          {!providers && !failed && <p className="jpe-doux">Chargement…</p>}
          {providers?.map((p) => (
            <a key={p.name} className={`jpe-btn ${p.name === 'sanity' ? 'plein' : ''}`} href={p.href}>
              {p.label}
            </a>
          ))}
        </div>
        <p className="jpe-note">Même compte que d’habitude : l’invitation reçue par courriel (jerome@ ou michael@jprunier.com).</p>
      </div>
    </div>
  )
}

/* ---------- Toasts ---------- */
function useToasts() {
  const [list, setList] = useState([])
  const toast = useCallback((text, error = false) => {
    const id = Math.random().toString(36).slice(2)
    setList((l) => [...l, { id, text, error }])
    setTimeout(() => setList((l) => l.filter((t) => t.id !== id)), error ? 8000 : 5000)
  }, [])
  const view = (
    <div className="jpe-toasts" aria-live="polite">
      {list.map((t) => (
        <div key={t.id} className={`jpe-toast ${t.error ? 'erreur' : ''}`}>
          {t.text}
        </div>
      ))}
    </div>
  )
  return [toast, view]
}

/* ---------- Editor ---------- */
function SiteEditor({ store, toast }) {
  const snap = useSyncExternalStore(store.subscribe, store.getSnapshot)
  const [page, setPage] = useState(() => {
    const saved = sessionStorage.getItem(PAGE_KEY)
    return PAGES.some((p) => p.path === saved) ? saved : '/'
  })
  const [guide, setGuide] = useState(() => localStorage.getItem(GUIDE_KEY) !== 'vu')
  const [zones, setZones] = useState(() => !!window.matchMedia?.('(hover: none)').matches)
  const [modal, setModal] = useState(null)
  const [loading, setLoading] = useState(true)
  const frameRef = useRef(null)
  const instRef = useRef(null)
  const zonesRef = useRef(zones)
  const pageRef = useRef(page)

  useEffect(() => {
    store.attach({
      frameWindow: () => frameRef.current?.contentWindow,
      onLive: () => toast('C’est en ligne : jprunier.com est à jour.'),
    })
  }, [store, toast])

  useEffect(() => {
    const warn = (e) => {
      if (store.dirty) {
        e.preventDefault()
        e.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [store])

  const onFrameLoad = useCallback(() => {
    instRef.current?.destroy()
    const win = frameRef.current?.contentWindow
    if (!win) return
    instRef.current = instrument(win, {
      zones: zonesRef.current,
      meta: (id) => store.meta(id),
      onText: (idSeg, text) => store.editText(idSeg, text),
      onImage: (id) => setModal({ type: 'photo', id }),
      heroImage: (url) => store.register({ docId: pageFor(pageRef.current).docId, path: ['hero', 'backgroundImage'], kind: 'image', value: url }),
    })
    setLoading(false)
  }, [store])

  useEffect(() => () => instRef.current?.destroy(), [])
  useEffect(() => {
    zonesRef.current = zones
    instRef.current?.setZones(zones)
  }, [zones])

  const changePage = (path) => {
    if (path === page) return
    store.forgetFrame()
    setLoading(true)
    pageRef.current = path
    setPage(path)
    sessionStorage.setItem(PAGE_KEY, path)
  }

  const current = pageFor(page)
  const hasSections = !!store.sections(current.docId)
  const n = snap.count
  const status = snap.publishing
    ? { text: 'Publication…', cls: 'encours' }
    : n
      ? { text: `${n} changement${n > 1 ? 's' : ''} pas encore publié${n > 1 ? 's' : ''}`, cls: 'attente' }
      : snap.status === 'live'
        ? { text: 'En ligne sur ton site.', cls: 'ok' }
        : snap.status === 'published'
          ? { text: 'Publié. Mise en ligne en cours, environ une minute…', cls: 'encours' }
          : { text: 'Aucun changement', cls: '' }

  const publish = async () => {
    try {
      const r = await store.publish()
      if (r?.nothing) return toast('Rien à publier.')
      toast(
        snap.lang === 'fr'
          ? 'Publié. Ton site sera à jour dans environ une minute. Pense à la version anglaise si tu as changé un texte.'
          : 'Publié. Ton site sera à jour dans environ une minute.',
      )
    } catch (e) {
      toast(`Pas publié : ${e.message}`, true)
    }
  }
  const undo = () => {
    if (!window.confirm('Annuler tous tes changements pas encore publiés ?')) return
    store.undoAll()
    toast('Changements annulés.')
  }

  const english = snap.lang === 'en'

  return (
    <>
      <header className="jpe-entete">
        <div>
          <h1>Mon site</h1>
          <p>
            Clique un texte pour le corriger, clique une photo pour la changer. Rien ne change sur ton site tant que tu n’as pas
            cliqué « Publier ».
          </p>
        </div>
      </header>

      {guide && (
        <div className="jpe-carte jpe-guide">
          <div>
            <h2>Comment ça marche</h2>
            <ol>
              <li>Choisis la page à corriger dans la liste « Page ».</li>
              <li>Clique un texte sur la page et écris directement, comme dans un courriel.</li>
              <li>Clique une photo ou un logo pour le remplacer, le déplacer ou le supprimer. Pour l’image de fond du haut de page : bouton « Changer l’image de fond ».</li>
              <li>Pour ajouter des photos ou des logos, clique « + Ajouter des photos » en haut : tu choisis d’abord l’endroit, puis tu les sélectionnes, plusieurs d’un coup si tu veux.</li>
              <li>Des photos dans le mauvais ordre ? « Déplacer des photos ». Une section à monter, descendre ou cacher ? « Organiser les sections ».</li>
              <li>Clique « Publier ». Ton site est à jour environ une minute plus tard, un message te le confirme.</li>
            </ol>
            <p className="jpe-aide">
              Le site en anglais se corrige à part, avec le bouton « Version anglaise ». Tes changements restent gardés quand tu passes d’une page à l’autre : un seul « Publier » met tout en ligne.
            </p>
          </div>
          <button
            className="jpe-btn petit"
            onClick={() => {
              localStorage.setItem(GUIDE_KEY, 'vu')
              setGuide(false)
            }}
          >
            Compris
          </button>
        </div>
      )}

      <div className="jpe-carte jpe-barre">
        <label className="jpe-choix">
          <span>Page</span>
          <select value={page} onChange={(e) => changePage(e.target.value)}>
            {PAGES.map((p) => (
              <option key={p.path} value={p.path}>
                {english ? `${p.title} (anglais)` : p.title}
              </option>
            ))}
          </select>
        </label>
        <div className="jpe-liens">
          <a className="jpe-btn petit" href={page} target="_blank" rel="noopener noreferrer">
            Voir en ligne
          </a>
          <button className={`jpe-btn petit ${english ? 'actif' : ''}`} onClick={() => store.setLang(english ? 'fr' : 'en')}>
            {english ? 'Version française' : 'Version anglaise'}
          </button>
          <button className="jpe-btn petit accent" onClick={() => setModal({ type: 'add' })}>
            + Ajouter des photos
          </button>
          <button className="jpe-btn petit" onClick={() => setModal({ type: 'move' })}>
            Déplacer des photos
          </button>
          <button className="jpe-btn petit" onClick={() => setModal({ type: 'menu' })}>
            Ordre du menu
          </button>
          <button
            className="jpe-btn petit"
            onClick={() => (hasSections ? setModal({ type: 'sections' }) : toast(`La page ${current.title} n’a qu’un seul bloc : rien à organiser.`))}
          >
            Organiser les sections
          </button>
          <button className="jpe-btn petit" onClick={() => setModal({ type: 'google' })}>
            Titre et description Google
          </button>
          <button className={`jpe-btn petit ${zones ? 'actif' : ''}`} aria-pressed={zones} onClick={() => setZones((z) => !z)}>
            {zones ? 'Cacher les zones modifiables' : 'Montrer ce qui se modifie'}
          </button>
        </div>
        <div className="jpe-etat">
          <span className={`jpe-compte ${status.cls}`}>{status.text}</span>
          <button className="jpe-btn petit" disabled={!n || snap.publishing} onClick={undo}>
            Annuler mes changements
          </button>
          <button className="jpe-btn plein" disabled={!n || snap.publishing} onClick={publish}>
            {snap.publishing ? 'Publication…' : 'Publier'}
          </button>
        </div>
      </div>

      <div className={`jpe-cadre ${loading ? 'charge' : ''}`}>
        <iframe ref={frameRef} key={page} src={`${page}?cms=1`} title="Ton site, modifiable" onLoad={onFrameLoad} />
      </div>
      <p className="jpe-aide jpe-sous">
        Entrée dans un paragraphe : passe à la ligne. Échap : termine la correction. Les liens ne s’ouvrent pas ici : change de page avec la liste « Page ».
        {english ? '' : ' Pense aussi à la version anglaise de la page.'}
      </p>

      {modal?.type === 'photo' && <PhotoModal store={store} id={modal.id} toast={toast} onClose={() => setModal(null)} />}
      {modal?.type === 'add' && (
        <AddPhotosModal store={store} page={page} toast={toast} onClose={() => setModal(null)} onGoTo={(p) => changePage(p)} />
      )}
      {modal?.type === 'move' && <MovePhotosModal store={store} page={page} toast={toast} onClose={() => setModal(null)} />}
      {modal?.type === 'sections' && <SectionsModal store={store} docId={current.docId} pageTitle={current.title} toast={toast} onClose={() => setModal(null)} />}
      {modal?.type === 'menu' && <MenuModal store={store} toast={toast} onClose={() => setModal(null)} />}
      {modal?.type === 'google' && <GoogleModal store={store} docId={current.docId} page={page} pageTitle={current.title} toast={toast} onClose={() => setModal(null)} />}
    </>
  )
}

/* ---------- Page ---------- */
export default function EditorPage() {
  const [session, setSession] = useState(undefined)
  const [error, setError] = useState(null)
  const [toast, toasts] = useToasts()

  useEffect(() => {
    restoreSession().then(setSession, (e) => {
      setError(e.message)
      setSession(null)
    })
  }, [])

  const store = useMemo(() => (session ? new EditorStore(session.client) : null), [session])
  const snap = useSyncExternalStore(store ? store.subscribe : noopSubscribe, store ? store.getSnapshot : noSnap)
  useEffect(() => {
    store?.load()
  }, [store])

  if (session === undefined) return <div className="jpe-plein">Chargement de l’éditeur…</div>
  if (!session) return <Login error={error} />

  const { user } = session
  const name = user.name || user.email || 'Toi'
  const signOut = async () => {
    if (store?.dirty && !window.confirm('Tes changements ne sont pas publiés. Te déconnecter quand même ?')) return
    await logout(session.client)
    window.location.reload()
  }

  return (
    <div className="jpe">
      <aside className="jpe-cote">
        <a className="jpe-marque" href="/admin">
          <Monogram />
          <span>
            <b>JPrunier</b>
            <small>Éditeur du site</small>
          </span>
        </a>
        <nav className="jpe-onglets">
          <a href="/admin" aria-current="page">
            <MousePointerClick /> Mon site
          </a>
          <a href="/admin/studio">
            <SlidersHorizontal /> Éditeur avancé
          </a>
          <a href="/" target="_blank" rel="noopener noreferrer">
            <ExternalLink /> Voir jprunier.com
          </a>
        </nav>
        <div className="jpe-astuce">
          <LayoutPanelTop />
          <p>
            Tout se fait sur la page. L’éditeur avancé montre les mêmes textes en formulaires, pour les cas rares.
          </p>
        </div>
        <div className="jpe-qui">
          {user.profileImage ? <img src={user.profileImage} alt="" /> : <span className="avatar">{name.charAt(0).toUpperCase()}</span>}
          <span title={user.email}>{name}</span>
          <button onClick={signOut} title="Se déconnecter">
            <LogOut />
          </button>
        </div>
      </aside>
      <main className="jpe-principal">
        {snap.error ? (
          <div className="jpe-carte">
            <p className="jpe-vide">Impossible d’ouvrir l’éditeur : {snap.error}</p>
          </div>
        ) : !snap.ready ? (
          <div className="jpe-carte">
            <p className="jpe-vide">
              <span className="jpe-tourne" /> Chargement du site…
            </p>
          </div>
        ) : (
          <SiteEditor store={store} toast={toast} />
        )}
      </main>
      {toasts}
    </div>
  )
}

const noopSubscribe = () => () => {}
const EMPTY = { ready: false }
const noSnap = () => EMPTY
