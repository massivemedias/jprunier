import { useState } from 'react'
import { Button, Card, Flex, Text } from '@sanity/ui'

/** "Voir la page" tab: the live page, to check a change after publishing. */
export function makePagePreview(url) {
  return function PagePreview() {
    const [n, setN] = useState(0)
    const origin = window.location.hostname.startsWith('admin.') ? 'https://jprunier.com' : window.location.origin
    const src = `${origin}${url}`
    return (
      <Flex direction="column" style={{ height: '100%' }}>
        <Card padding={2} borderBottom>
          <Flex align="center" gap={2}>
            <Text size={1} muted style={{ flex: 1 }}>
              Version publiée. Après « Publier », attends environ une minute puis actualise.
            </Text>
            <Button mode="ghost" text="Actualiser" onClick={() => setN(n + 1)} />
            <Button mode="ghost" text="Ouvrir dans un onglet" as="a" href={src} target="_blank" rel="noreferrer" />
          </Flex>
        </Card>
        <iframe key={n} title="Aperçu" src={src} style={{ flex: 1, border: 0, width: '100%' }} />
      </Flex>
    )
  }
}
