import { useCallback, useEffect, useState } from 'react'
import { useClient } from 'sanity'
import { Box, Button, Card, Flex, Heading, Stack, Text } from '@sanity/ui'

import contentEn from '../src/data/content.json'
import contentFr from '../src/data/content-fr.json'
import { uiStrings } from '../src/data/ui-strings.js'
import { PAGE_DOCS, UI_DOC, ALL_DOC_IDS, pageDocValues, uiDocValues } from '../src/cms/model.js'
import { LEGACY_QUERY, applyOverrides } from '../src/lib/sanity.js'

/**
 * "Mise en route" tool: copies the content currently shown on jprunier.com
 * (baked JSON + edits made in the first CMS) into the page documents.
 * Uses createIfNotExists, so it never overwrites anything already edited.
 */
export function ImportTool() {
  const client = useClient({ apiVersion: '2025-01-01' })
  const [existing, setExisting] = useState(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  const refresh = useCallback(async () => {
    const ids = await client.fetch('*[_id in $ids]._id', { ids: ALL_DOC_IDS })
    setExisting(new Set(ids))
  }, [client])

  useEffect(() => {
    refresh()
  }, [refresh])

  const runImport = async () => {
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
      await tx.commit()
      setMessage('Contenu importé. Tout est maintenant modifiable dans le menu de gauche.')
      await refresh()
    } catch (err) {
      setMessage(`Erreur : ${err.message}`)
    } finally {
      setBusy(false)
    }
  }

  const allDone = existing && ALL_DOC_IDS.every((id) => existing.has(id))

  return (
    <Box padding={5} style={{ maxWidth: 720 }}>
      <Stack space={5}>
        <Heading size={3}>Mise en route</Heading>
        <Text size={2} muted>
          Cet outil copie le contenu actuel de jprunier.com dans l’éditeur, page par page. Il ne remplace jamais un
          contenu déjà modifié.
        </Text>
        <Card padding={4} radius={3} tone={allDone ? 'positive' : 'caution'} border>
          <Stack space={3}>
            {[...PAGE_DOCS, UI_DOC].map((d) => (
              <Flex key={d.id} justify="space-between">
                <Text size={2}>{d.title}</Text>
                <Text size={2} weight="semibold">
                  {existing == null ? '…' : existing.has(d.id) ? 'Prêt' : 'À importer'}
                </Text>
              </Flex>
            ))}
          </Stack>
        </Card>
        {!allDone && (
          <Button
            text={busy ? 'Import en cours…' : 'Importer le contenu actuel du site'}
            tone="primary"
            disabled={busy || existing == null}
            onClick={runImport}
          />
        )}
        {message && <Text size={2}>{message}</Text>}
        <Text size={1} muted>
          Pour modifier une page : Contenu (menu du haut), choisis la page, modifie, puis clique sur Publier en bas à
          droite. Le site se met à jour en environ une minute.
        </Text>
      </Stack>
    </Box>
  )
}
