import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { AppRouter } from './App'
import './styles/globals.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppRouter />
  </StrictMode>,
)

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const base = import.meta.env.BASE_URL
  const bundle = new URL(import.meta.url).pathname.split('/').pop()
  void navigator.serviceWorker.register(base + 'sw.js?v=' + bundle, { scope: base }).catch(() => {
    console.warn('無法啟用離線複習')
  })
}
