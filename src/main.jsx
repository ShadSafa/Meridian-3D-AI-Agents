import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { loadClientConfig } from './clientConfig'
import { initSession } from './session'
import { loadPipelineEdits } from './pipelineLoad'

// Client branding loads first, then we find out whether the Meridian server
// (shared data, login) is there. Only then is App (and the store it imports)
// loaded, so the first render already has the client's settings and data.
const render = (node) => createRoot(document.getElementById('root')).render(<StrictMode>{node}</StrictMode>)

loadClientConfig()
  .then(initSession)
  .then(async (session) => {
    if (session.server && session.auth && !session.user) {
      const { default: Login } = await import('./Login.jsx')
      return render(<Login />)
    }
    if (session.server) await loadPipelineEdits()
    const { default: App } = await import('./App.jsx')
    render(<App />)
  })
