import { useCallback, useState } from 'react'
import { Studio } from 'sanity'
import { createConfig } from '../../studio/config'

const config = createConfig('/admin/studio')

/**
 * The site's global stylesheet (resets, h1/p/input styles) leaks into the
 * editor and breaks its layout. Switch it off while the editor is shown.
 * Runs when this chunk loads, before the editor renders.
 */
function isolateFromSiteStyles() {
  if (typeof document === 'undefined') return
  for (const link of document.querySelectorAll('link[rel="stylesheet"]')) {
    if (/\/assets\/index-[^/]*\.css|fonts\.googleapis\.com/.test(link.href)) link.media = 'not all'
  }
  // Dev server: styles are injected as <style data-vite-dev-id="…/src/…">
  for (const style of document.querySelectorAll('style[data-vite-dev-id]')) {
    if (/\/src\//.test(style.dataset.viteDevId)) style.media = 'not all'
  }
  document.body.style.margin = '0'
}
isolateFromSiteStyles()

const SCHEME_KEY = 'jprunier-editor-scheme'

export default function StudioPage() {
  // Dark by default, like the site; the "Appearance" menu still works
  const [scheme, setScheme] = useState(() => localStorage.getItem(SCHEME_KEY) || 'dark')
  const onSchemeChange = useCallback((next) => {
    localStorage.setItem(SCHEME_KEY, next)
    setScheme(next)
  }, [])
  const resolved =
    scheme === 'system' ? (window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : scheme

  return (
    <div style={{ height: '100vh', maxHeight: '100dvh', overscrollBehavior: 'none' }}>
      <Studio config={config} scheme={resolved} onSchemeChange={onSchemeChange} />
    </div>
  )
}
