import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { ConfirmProvider } from './components/Confirm'
import { PullToRefresh } from './components/PullToRefresh'
import { SharedView } from './components/SharedView'
import { tokenIn } from './lib/links'
import '@fontsource-variable/bricolage-grotesque'
import '@fontsource-variable/figtree'
import './styles.css'

const token = tokenIn(location.pathname)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PullToRefresh />
    {token ? (
      <SharedView token={token} />
    ) : (
      <ConfirmProvider>
        <App />
      </ConfirmProvider>
    )}
  </StrictMode>,
)

// People who only open a link don't need the app kept on their device.
if (!token && import.meta.env.PROD && 'serviceWorker' in navigator)
  // After loading, so it never competes with the app for a slow connection.
  window.addEventListener('load', () => void navigator.serviceWorker.register('/sw.js').catch(() => {}))
