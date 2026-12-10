import { useCallback, useEffect, useMemo, useState } from 'react'
import { useClient, useCurrentUser, useWorkspace } from 'sanity'
import { useRouter } from 'sanity/router'
import { Badge, Box, Button, Card, Flex, Grid, Heading, Spinner, Stack, Text } from '@sanity/ui'
import {
  ArrowUpRight,
  Briefcase,
  GripVertical,
  History,
  Home,
  Image as ImageIcon,
  Languages,
  Mail,
  Newspaper,
  Pencil,
  Sparkles,
  Type,
  UploadCloud,
} from 'lucide-react'

import contentEn from '../src/data/content.json'
import contentFr from '../src/data/content-fr.json'
import { uiStrings } from '../src/data/ui-strings.js'
import { PAGE_DOCS, UI_DOC, ALL_DOC_IDS, pageDocValues, uiDocValues, migrateLegacy, legacyFieldsIn } from '../src/cms/model.js'
import { LEGACY_QUERY, applyOverrides } from '../src/lib/sanity.js'
import { BRAND } from './theme.js'

const SITE = 'https://jprunier.com'
const ICONS = { pageAccueil: Home, pageServices: Briefcase, pageContact: Mail, pageNouvelles: Newspaper, [UI_DOC.id]: Type }
const ENTRIES = [
  ...PAGE_DOCS,
  { ...UI_DOC, description: 'Menu du haut, boutons, titres de sections et petits textes de chaque page.' },
]

const rtf = new Intl.RelativeTimeFormat('fr', { numeric: 'auto' })
function since(iso) {
  if (!iso) return ''
  const s = (new Date(iso).getTime() - Date.now()) / 1000
  const steps = [
    [60, 'second'],
    [60, 'minute'],
    [24, 'hour'],
    [30, 'day'],
    [12, 'month'],
  ]
  let v = s
  for (const [n, unit] of steps) {
    if (Math.abs(v) < n) return rtf.format(Math.round(v), unit)
    v /= n
  }
  return rtf.format(Math.round(v), 'year')
}

function useDocStates(client) {
  const [docs, setDocs] = useState(null)
  const refresh = useCallback(async () => {
    const ids = [...ALL_DOC_IDS, ...ALL_DOC_IDS.map((id) => `drafts.${id}`)]
    const list = await client.fetch('*[_id in $ids]', { ids }, { perspective: 'raw' })
    setDocs(list)
  }, [client])
  useEffect(() => {
    refresh()
    const sub = client
      .listen('*[_id in $ids]', { ids: [...ALL_DOC_IDS, ...ALL_DOC_IDS.map((id) => `drafts.${id}`)] }, { visibility: 'query' })
      .subscribe(() => refresh())
    return () => sub.unsubscribe()
  }, [client, refresh])
  return [docs, refresh]
}

function statusOf(docs, id) {
  const published = docs.find((d) => d._id === id)
  const draft = docs.find((d) => d._id === `drafts.${id}`)
  if (!published && !draft) return { tone: 'caution', label: 'À préparer' }
  if (draft) return { tone: 'caution', label: 'Modifs à publier', when: draft._updatedAt }
  return { tone: 'positive', label: 'En ligne', when: published._updatedAt }
}

function IconBubble({ icon: Icon }) {
  return (
    <Flex
      align="center"
      justify="center"
      style={{
        width: 40,
        height: 40,
        borderRadius: 12,
        background: `linear-gradient(135deg, ${BRAND.violetLight}33, ${BRAND.violet}33)`,
        color: BRAND.violetLight,
        flex: 'none',
      }}
    >
      <Icon size={20} strokeWidth={1.8} />
    </Flex>
  )
}

function PageCard({ entry, status, onEdit }) {
  return (
    <Card padding={4} radius={4} border shadow={1} style={{ display: 'flex', flexDirection: 'column' }}>
      <Flex gap={3} align="flex-start">
        <IconBubble icon={ICONS[entry.id]} />
        <Stack gap={3} flex={1}>
          <Flex align="center" gap={2} wrap="wrap">
            <Text size={3} weight="semibold">
              {entry.title}
            </Text>
            {status && (
              <Badge tone={status.tone} radius={5} padding={2} fontSize={0}>
                {status.label}
              </Badge>
            )}
          </Flex>
          <Text size={1} muted>
            {entry.description}
          </Text>
          {status?.when && (
            <Text size={0} muted>
              Modifié {since(status.when)}
            </Text>
          )}
        </Stack>
      </Flex>
      <Flex gap={2} marginTop={4} style={{ marginTop: 'auto', paddingTop: 16 }}>
        <Button icon={Pencil} text="Modifier" tone="primary" onClick={onEdit} style={{ flex: 1 }} />
        <Button
          as="a"
          href={`${SITE}${entry.url}`}
          target="_blank"
          rel="noreferrer"
          mode="ghost"
          iconRight={ArrowUpRight}
          text="Voir"
        />
      </Flex>
    </Card>
  )
}

function Tip({ icon: Icon, title, children }) {
  return (
    <Flex gap={3} align="flex-start">
      <Box style={{ color: BRAND.violetLight, paddingTop: 2 }}>
        <Icon size={18} strokeWidth={1.8} />
      </Box>
      <Stack gap={2} flex={1}>
        <Text size={1} weight="semibold">
          {title}
        </Text>
        <Text size={1} muted>
          {children}
        </Text>
      </Stack>
    </Flex>
  )
}

export function Dashboard() {
  const client = useClient({ apiVersion: '2025-01-01' })
  const user = useCurrentUser()
  const router = useRouter()
  const { basePath } = useWorkspace()
  const [docs, refresh] = useDocStates(client)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  const firstName = (user?.name || '').split(' ')[0]

  const needsSetup = useMemo(() => {
    if (!docs) return false
    const missing = ALL_DOC_IDS.some((id) => !docs.some((d) => d._id === id || d._id === `drafts.${id}`))
    const legacy = docs.some((d) => legacyFieldsIn(d).length > 0)
    return missing || legacy
  }, [docs])

  const openDoc = (id) => router.navigateUrl({ path: `${basePath.replace(/\/$/, '')}/contenu/${id}` })

  const prepare = async () => {
    setBusy(true)
    setMessage('')
    try {
      const legacy = await client.fetch(LEGACY_QUERY)
      const en = applyOverrides(contentEn, legacy, 'en')
      const fr = applyOverrides(contentFr, legacy, 'fr')
      const tx = client.transaction()
      for (const doc of PAGE_DOCS) {
        tx.createIfNotExists({ _id: doc.id, _type: doc.id, ...pageDocValues(doc, en, fr) })
      }
      tx.createIfNotExists({ _id: UI_DOC.id, _type: UI_DOC.id, ...uiDocValues(uiStrings.en, uiStrings.fr) })
      for (const d of docs || []) {
        if (!legacyFieldsIn(d).length) continue
        const { set, unset } = migrateLegacy(d)
        tx.patch(d._id, (p) => p.set(set).unset(unset))
      }
      await tx.commit()
      setMessage('C’est prêt. Tout le contenu du site est modifiable.')
      await refresh()
    } catch (err) {
      setMessage(`Erreur : ${err.message}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Box style={{ height: '100%', overflow: 'auto' }}>
      <Box padding={[4, 5, 6]} style={{ maxWidth: 1180, margin: '0 auto' }}>
        <Stack gap={5}>
          {/* Header */}
          <Card
            radius={5}
            padding={[5, 5, 6]}
            style={{
              background: `radial-gradient(120% 140% at 100% 0%, ${BRAND.violet}55 0%, transparent 55%), linear-gradient(135deg, ${BRAND.navyLight} 0%, ${BRAND.surface} 100%)`,
              border: `1px solid ${BRAND.violet}40`,
            }}
            scheme="dark"
          >
            <Flex gap={4} align={['flex-start', 'center']} direction={['column', 'row']}>
              <Stack gap={4} flex={1}>
                <Text size={1} weight="semibold" style={{ color: BRAND.violetLight, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                  Éditeur du site
                </Text>
                <Heading size={[3, 4]} as="h1">
                  {firstName ? `Bonjour ${firstName}` : 'Bonjour'}
                </Heading>
                <Text size={2} muted style={{ maxWidth: 620 }}>
                  Choisis une page, change ce que tu veux, puis clique sur <strong>Publier</strong>. Le site jprunier.com se
                  met à jour en environ une minute.
                </Text>
              </Stack>
              <Flex gap={2} wrap="wrap">
                <Button as="a" href="/admin" text="Éditeur visuel" tone="primary" padding={4} />
                <Button
                  as="a"
                  href={SITE}
                  target="_blank"
                  rel="noreferrer"
                  text="Ouvrir jprunier.com"
                  iconRight={ArrowUpRight}
                  mode="ghost"
                  padding={4}
                />
              </Flex>
            </Flex>
          </Card>

          {/* One-time setup (import + migration of the first editor version) */}
          {docs && needsSetup && (
            <Card padding={4} radius={4} tone="caution" border>
              <Flex gap={4} align="center" wrap="wrap">
                <Box flex={1}>
                  <Stack gap={2}>
                    <Text weight="semibold">Une étape avant de commencer</Text>
                    <Text size={1} muted>
                      Copie le contenu actuel du site dans l’éditeur (rien n’est effacé, les modifications déjà faites sont
                      gardées).
                    </Text>
                  </Stack>
                </Box>
                <Button
                  icon={Sparkles}
                  text={busy ? 'Préparation…' : 'Préparer l’éditeur'}
                  tone="primary"
                  disabled={busy}
                  onClick={prepare}
                />
              </Flex>
            </Card>
          )}
          {message && (
            <Card padding={3} radius={3} tone={message.startsWith('Erreur') ? 'critical' : 'positive'} border>
              <Text size={1}>{message}</Text>
            </Card>
          )}

          {/* Pages */}
          <Stack gap={3}>
            <Text size={1} weight="semibold" muted style={{ textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Les pages du site
            </Text>
            {!docs ? (
              <Flex justify="center" padding={5}>
                <Spinner muted />
              </Flex>
            ) : (
              <Grid columns={[1, 1, 2, 3]} gap={4}>
                {ENTRIES.map((entry) => (
                  <PageCard key={entry.id} entry={entry} status={statusOf(docs, entry.id)} onEdit={() => openDoc(entry.id)} />
                ))}
              </Grid>
            )}
          </Stack>

          {/* Help */}
          <Grid columns={[1, 1, 2]} gap={4}>
            <Card padding={5} radius={4} border>
              <Stack gap={4}>
                <Text size={2} weight="semibold">
                  Comment ça marche
                </Text>
                {[
                  ['Ouvre une page', 'Dans les cartes ci-dessus, ou dans « Contenu » en haut.'],
                  ['Choisis une section', 'Chaque page a des onglets : Bannière, À propos, Services… dans l’ordre du site.'],
                  ['Publie', 'Bouton « Publier » en bas à droite. En ligne en une minute environ.'],
                ].map(([title, text], i) => (
                  <Flex key={title} gap={3} align="flex-start">
                    <Flex
                      align="center"
                      justify="center"
                      style={{
                        width: 26,
                        height: 26,
                        borderRadius: 99,
                        background: BRAND.violet,
                        color: '#fff',
                        fontSize: 13,
                        fontWeight: 700,
                        flex: 'none',
                      }}
                    >
                      {i + 1}
                    </Flex>
                    <Stack gap={2} flex={1}>
                      <Text size={1} weight="semibold">
                        {title}
                      </Text>
                      <Text size={1} muted>
                        {text}
                      </Text>
                    </Stack>
                  </Flex>
                ))}
              </Stack>
            </Card>
            <Card padding={5} radius={4} border>
              <Stack gap={4}>
                <Text size={2} weight="semibold">
                  Astuces
                </Text>
                <Tip icon={GripVertical} title="Déplacer ou masquer une section">
                  Onglet « Ordre des sections » : glisse avec la poignée, ou clique et décoche « Afficher ».
                </Tip>
                <Tip icon={ImageIcon} title="Changer une image">
                  Glisse une image dans « Nouvelle image ». Supprime-la pour revenir à l’image d’origine.
                </Tip>
                <Tip icon={Languages} title="Français et anglais">
                  Chaque texte a ses deux versions côte à côte. Si une langue est vide, le site affiche l’autre.
                </Tip>
                <Tip icon={History} title="Revenir en arrière">
                  Menu ⋯ en haut à droite d’une page, puis « Historique » pour restaurer une ancienne version.
                </Tip>
                <Tip icon={UploadCloud} title="Aperçu">
                  Onglet « Voir la page » à côté de « Modifier » pour voir la page publiée.
                </Tip>
              </Stack>
            </Card>
          </Grid>

          <Text size={1} muted align="center">
            Une question ? Écris à{' '}
            <a href="mailto:michael@jprunier.com" style={{ color: BRAND.violetLight }}>
              michael@jprunier.com
            </a>
          </Text>
        </Stack>
      </Box>
    </Box>
  )
}
