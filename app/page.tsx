import { getProvider, previewEnabled } from '../lib/config'
import Studio from './studio'

export const dynamic = 'force-dynamic'
export default function Page() {
  return <Studio preview={previewEnabled()} provider={getProvider()?.name ?? null} />
}
