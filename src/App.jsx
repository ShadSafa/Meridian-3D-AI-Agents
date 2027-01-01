import { useEffect } from 'react'
import { useNova } from './ai/useNova'
import { installApi } from './api'
import { useSimulation } from './sim/useSimulation'
import { startAdapter } from './adapters'
import { startSync } from './sync'
import { selectMember, setState, useStore } from './store'
import AgentConfig from './ui/AgentConfig'
import DayScreen from './ui/DayScreen'
import CoachRemarks from './ui/CoachRemarks'
import AgentMenu from './ui/AgentMenu'
import DealModal from './ui/DealModal'
import CloseReason from './ui/CloseReason'
import DealPanel from './ui/DealPanel'
import EmailModal from './ui/EmailModal'
import Library from './ui/Library'
import Header from './ui/Header'
import NovaDrawer from './ui/NovaDrawer'
import Sidebar from './ui/Sidebar'
import { TABS } from './ui/tabs'
import SoundEvents from './ui/SoundEvents'
import Toasts from './ui/Toasts'
import Contacts from './ui/views/Contacts'
import Overview from './ui/views/Overview'
import Pipeline from './ui/views/Pipeline'
import Reports from './ui/views/Reports'
import Settings from './ui/views/Settings'
import Team from './ui/views/Team'

const VIEWS = { pipeline: Pipeline, contacts: Contacts, team: Team, reports: Reports, settings: Settings }

export default function App() {
  useSimulation()
  useEffect(() => {
    startSync()
    startAdapter()
  }, [])
  useNova()
  const tab = useStore((s) => s.tab)
  const accent = useStore((s) => s.settings.accent)
  const brand = useStore((s) => s.settings.brand)
  const agentsRev = useStore((s) => s.agentsRev)
  const View = VIEWS[tab]

  useEffect(() => installApi(), [])

  // Tabs live in the URL hash (#pipeline, #reports…) so links and Back work.
  useEffect(() => {
    const sync = () => {
      const id = window.location.hash.slice(1)
      setState({ tab: TABS.some((t) => t.id === id) ? id : 'overview', expanded: false })
    }
    sync()
    window.addEventListener('popstate', sync)
    return () => window.removeEventListener('popstate', sync)
  }, [])

  useEffect(() => {
    const root = document.documentElement
    root.style.setProperty('--accent', accent)
    document.title = `${brand} · 3D AI agents`
  }, [accent, brand])

  const font = useStore((s) => s.settings.font)
  const fontUrl = useStore((s) => s.settings.fontUrl)
  useEffect(() => {
    const root = document.documentElement
    if (font) root.style.setProperty('--font', `${font}, ui-sans-serif, system-ui, sans-serif`)
    if (!fontUrl) return
    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.href = fontUrl
    document.head.appendChild(link)
    return () => link.remove()
  }, [font, fontUrl])

  // The client's own font files (public/fonts), declared as @font-face rules.
  const fonts = useStore((s) => s.settings.fonts)
  useEffect(() => {
    if (!fonts?.length) return
    const style = document.createElement('style')
    style.textContent = fonts
      .filter((f) => f.family && f.url)
      .map((f) => `@font-face{font-family:'${f.family}';src:url('${f.url}');font-weight:${f.weight ?? 400};font-style:${f.style ?? 'normal'};font-display:swap}`)
      .join('\n')
    document.head.appendChild(style)
    return () => style.remove()
  }, [fonts])

  // Deep link straight to someone, e.g. /?focus=emma
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('focus')
    if (!id) return
    const timer = setTimeout(() => selectMember(id), 800)
    return () => clearTimeout(timer)
  }, [])

  return (
    <div className="app" key={agentsRev}>
      <Sidebar />
      <div className="main">
        <Header />
        <main className="content">
          {/* Unmounting the 3D office off-tab avoids a zero-size canvas breaking the camera. */}
          {tab === 'overview' ? <Overview /> : View && <View />}
        </main>
      </div>
      <NovaDrawer />
      <DealModal />
      <CloseReason />
      <DealPanel />
      <Library />
      <EmailModal />
      <AgentConfig />
      <AgentMenu />
      <CoachRemarks />
      <DayScreen />
      <Toasts />
      <SoundEvents />
    </div>
  )
}
