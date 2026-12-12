import { DEFAULT_SETTINGS, setStorageKey } from './config'
import { loadPack } from './pack'

// Loads /client.config.json (per-client branding and office pack) and merges
// it over the product defaults. Must finish before the store module is
// imported, because the store reads the settings and pack once at startup.
export async function loadClientConfig() {
  let config = {}
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}client.config.json`, { cache: 'no-store' })
    if (res.ok) config = await res.json()
  } catch {
    // No client file (or invalid JSON): the built-in defaults are used.
  }
  const { storageKey, pack, packUrl, ...overrides } = config
  delete overrides._comment
  Object.assign(DEFAULT_SETTINGS, overrides)
  if (storageKey) setStorageKey(storageKey)
  const loaded = await loadPack({ pack, packUrl })
  // The signed-in person's job title follows the pack unless the client set it.
  if (loaded.adminRole && !overrides.adminRole) DEFAULT_SETTINGS.adminRole = loaded.adminRole
}
