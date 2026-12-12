import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { loadClientConfig } from './clientConfig'

// Client branding loads first; App (and the store it imports) is loaded after,
// so the first render already uses the client's settings.
loadClientConfig()
  .then(() => import('./App.jsx'))
  .then(({ default: App }) => {
    createRoot(document.getElementById('root')).render(
      <StrictMode>
        <App />
      </StrictMode>,
    )
  })
