// fetch for the Meridian server's /api. The custom header is required for
// every change request once login is on (it keeps other sites from using the
// session cookie).
export const apiFetch = (url, options = {}) =>
  fetch(url, { credentials: 'same-origin', ...options, headers: { 'x-mhq': '1', ...options.headers } })

export async function apiJson(method, url, body) {
  const res = await apiFetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw Object.assign(new Error(data.error ?? `Request failed (${res.status})`), { status: res.status, data })
  return data
}
