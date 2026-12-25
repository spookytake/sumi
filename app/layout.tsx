import type { Metadata } from 'next'
import '@fontsource/manrope/cyrillic-500.css'
import '@fontsource/manrope/latin-500.css'
import '@fontsource/manrope/cyrillic-700.css'
import '@fontsource/manrope/latin-700.css'
import '@fontsource/cormorant-garamond/cyrillic-600.css'
import '@fontsource/cormorant-garamond/latin-600.css'
import '@fontsource/ibm-plex-mono/latin-400.css'
import './style.css'

export const metadata: Metadata = {
  icons: { icon: '/mark.svg' },
  title: 'Sumi — Итоги встречи',
  description: 'Из расшифровки встречи в краткое резюме и список задач с цитатами.',
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <body>{children}</body>
    </html>
  )
}
