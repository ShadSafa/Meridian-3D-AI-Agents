// Reads deals, companies, contacts and owners from HubSpot (read only).
// The private-app token stays here on the server (HUBSPOT_TOKEN in .env); the browser only talks to /api/hubspot/*.
//   HUBSPOT_TOKEN       the private app's access token
//   HUBSPOT_API_BASE    default https://api.hubapi.com (the same for every region, EU included)
//   HUBSPOT_PORTAL_ID   optional: with HUBSPOT_APP_URL it makes each deal link back to HubSpot
//   HUBSPOT_APP_URL     default https://app.hubspot.com (EU accounts: https://app-eu1.hubspot.com)
import { flattenStages, normalizeDeal } from './hubspot-map.js'

const TOKEN = () => process.env.HUBSPOT_TOKEN ?? ''
const BASE = () => (process.env.HUBSPOT_API_BASE ?? 'https://api.hubapi.com').replace(/\/+$/, '')
const MAX_DEALS = 500
const TIMEOUT = 15_000

export const hubspotInfo = () => ({ configured: Boolean(TOKEN()) })

const fail = (status, message) => Object.assign(new Error(message), { status })

async function hs(method, path, body) {
  if (!TOKEN()) throw fail(404, 'HubSpot is not connected. Set HUBSPOT_TOKEN in the server .env (see docs/HUBSPOT.md).')
  let res
  try {
    res = await fetch(`${BASE()}${path}`, {
      method,
      headers: { authorization: `Bearer ${TOKEN()}`, accept: 'application/json', ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT),
    })
  } catch {
    throw fail(502, 'HubSpot did not answer.')
  }
  if (res.ok) return res.status === 204 ? {} : res.json().catch(() => ({}))
  const data = await res.json().catch(() => ({}))
  const scopes = data?.errors?.[0]?.context?.requiredScopes
  if (res.status === 401) throw fail(502, 'HubSpot rejected the token. Check HUBSPOT_TOKEN.')
  if (res.status === 403) throw fail(502, `The HubSpot private app is missing a permission${scopes?.length ? ` (${scopes.join(', ')})` : ''}. Add it in HubSpot, then try again.`)
  if (res.status === 429) throw fail(502, 'HubSpot is rate limiting this account. Try again in a minute.')
  throw fail(502, `HubSpot answered ${res.status}.`)
}

// Checks that the token works and can read deals.
export async function hubspotCheck() {
  const r = await hs('GET', '/crm/v3/objects/deals?limit=1')
  return { ok: true, sample: (r.results ?? []).length }
}

const chunk = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, (i + 1) * n))

async function batch(type, ids, properties) {
  const map = new Map()
  for (const part of chunk([...new Set(ids)], 100)) {
    const r = await hs('POST', `/crm/v3/objects/${type}/batch/read`, { properties, inputs: part.map((id) => ({ id })) })
    for (const rec of r.results ?? []) map.set(String(rec.id), rec)
  }
  return map
}

// Deals (up to 500) with company, contact and owner, plus the stages found. Nothing is changed in HubSpot.
export async function fetchDeals() {
  const pipelines = await hs('GET', '/crm/v3/pipelines/deals')
  const stageList = flattenStages(pipelines.results ?? [])
  const stages = new Map(stageList.map((s) => [s.id, s]))

  const raw = []
  let after = ''
  while (raw.length < MAX_DEALS) {
    const r = await hs('GET', `/crm/v3/objects/deals?limit=100&properties=dealname,amount,dealstage,closedate,hubspot_owner_id&associations=companies,contacts${after ? `&after=${encodeURIComponent(after)}` : ''}`)
    raw.push(...(r.results ?? []))
    after = r.paging?.next?.after ?? ''
    if (!after) break
  }
  const deals = raw.slice(0, MAX_DEALS)

  const first = (d, type) => d.associations?.[type]?.results?.[0]?.id
  const [companies, contacts] = await Promise.all([
    batch('companies', deals.map((d) => first(d, 'companies')).filter(Boolean), ['name', 'domain']),
    batch('contacts', deals.map((d) => first(d, 'contacts')).filter(Boolean), ['firstname', 'lastname', 'email', 'phone']),
  ])
  // Owners are optional: a private app without the owners permission still imports deals.
  const owners = new Map()
  let ownersNote = ''
  try {
    const r = await hs('GET', '/crm/v3/owners?limit=100')
    for (const o of r.results ?? []) owners.set(String(o.id), o)
  } catch (err) {
    ownersNote = err.message
  }
  const portal = process.env.HUBSPOT_PORTAL_ID ?? ''
  const app = (process.env.HUBSPOT_APP_URL ?? 'https://app.hubspot.com').replace(/\/+$/, '')
  const link = (id) => (portal ? `${app}/contacts/${portal}/record/0-3/${id}` : '')
  return {
    deals: deals.map((d) => normalizeDeal(d, { companies, contacts, owners, stages, link })),
    stages: stageList,
    truncated: Boolean(after),
    ownersNote,
  }
}
