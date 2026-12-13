// Where the document files themselves live. Normally on the Meridian server
// (shared by everyone, saved in DATA_DIR/files). When no server is reachable
// (plain `vite` dev), they stay in this browser's IndexedDB.
import { apiFetch } from '../lib/http'

const DB = 'meridian-files'
const open = () =>
  new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore('files')
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
const idb = async (mode, fn) => {
  const db = await open()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('files', mode)
    const req = fn(tx.objectStore('files'))
    tx.oncomplete = () => resolve(req?.result)
    tx.onerror = () => reject(tx.error)
  })
}

export async function putBlob(id, blob) {
  try {
    const res = await apiFetch(`/api/files/${id}`, { method: 'PUT', body: blob })
    if (res.ok) return
    if (res.status !== 404) throw new Error(`Could not save the file (${res.status})`)
  } catch (err) {
    if (err.message?.startsWith('Could not save')) throw err
  }
  await idb('readwrite', (s) => s.put(blob, id))
}

export async function getBlob(id, name = 'document') {
  try {
    const res = await apiFetch(`/api/files/${id}?name=${encodeURIComponent(name)}`)
    if (res.ok) return await res.blob()
  } catch {
    // fall through to the browser copy
  }
  return (await idb('readonly', (s) => s.get(id))) ?? null
}

export async function deleteBlob(id) {
  try {
    await apiFetch(`/api/files/${id}`, { method: 'DELETE' })
  } catch {
    // nothing to remove on the server
  }
  await idb('readwrite', (s) => s.delete(id)).catch(() => {})
}

export async function downloadBlob(id, name) {
  const blob = await getBlob(id, name)
  if (!blob) return false
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
  return true
}
