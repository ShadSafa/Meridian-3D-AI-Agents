// Dashboard widgets that float over the 3D office. Opened from the dock
// icons, or by Neon when you ask for them ("show me the revenue").
export const PANELS = [
  { id: 'revenue', label: 'Total revenue & pipeline', icon: 'dollar' },
  { id: 'kpis', label: 'Key metrics', icon: 'trophy' },
  { id: 'chart', label: 'Revenue overview', icon: 'chart' },
  { id: 'performers', label: 'Top performers', icon: 'team' },
  { id: 'target', label: 'Monthly target', icon: 'target' },
  { id: 'deals', label: 'Recent activities', icon: 'activity', wide: true },
  { id: 'emails', label: 'Email drafts', icon: 'mail' },
  { id: 'workforce', label: 'AI workforce', icon: 'sparkle' },
  { id: 'briefing', label: 'Morning briefing', icon: 'bell' },
]

// Words people use for each panel (English and Roman Urdu).
export const PANEL_WORDS = [
  ['briefing', /(briefing|morning|catch me up|what.?s new|what needs me)/],
  ['emails', /(e-?mails?|drafts?|inbox)/],
  ['deals', /(deals? table|recent|activit|table)/],
  ['chart', /(overview|chart|graph|trend)/],
  ['performers', /(top|perform|leader|rank)/],
  ['target', /(target|goal)/],
  ['kpis', /(metric|kpi|win rate|avg|average|deals won)/],
  ['workforce', /(workforce|agents?|approv|log)/],
  ['revenue', /(revenue|pipeline|kamai|earning|sales)/],
]
