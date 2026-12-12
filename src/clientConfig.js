import { DEFAULT_SETTINGS, setStorageKey } from './config'

// Loads /client.config.json (per-client branding) and merges it over the
// product defaults. Must finish before the store module is imported, because
// the store reads the settings once at startup. See main.jsx.
export async function loadClientConfig() {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}client.config.json`, { cache: 'no-store' })
    if (!res.ok) return
    const { storageKey, ...overrides } = await res.json()
    delete overrides._comment
    Object.assign(DEFAULT_SETTINGS, overrides)
    if (storageKey) setStorageKey(storageKey)
  } catch {
    // No client file (or invalid JSON): the built-in defaults are used.
  }
}
