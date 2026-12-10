import { Studio } from 'sanity'
import { createConfig } from '../../studio/config'

const config = createConfig('/admin')

export default function StudioPage() {
  return (
    <div style={{ height: '100vh', maxHeight: '100dvh', overscrollBehavior: 'none' }}>
      <Studio config={config} />
    </div>
  )
}
