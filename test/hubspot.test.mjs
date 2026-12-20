import test from 'node:test'
import assert from 'node:assert/strict'
import { flattenStages, normalizeDeal, stageKind } from '../server/hubspot-map.js'
import { defaultStageMap, planImport } from '../src/hubspot.js'

const pipelines = [{ id: 'default', label: 'Sales Pipeline', displayOrder: 0, stages: [
  { id: 'closedlost', label: 'Closed lost', displayOrder: 6, metadata: { isClosed: 'true', probability: '0.0' } },
  { id: 'appointmentscheduled', label: 'Appointment scheduled', displayOrder: 0, metadata: { isClosed: 'false', probability: '0.2' } },
  { id: 'qualifiedtobuy', label: 'Qualified to buy', displayOrder: 1, metadata: { isClosed: 'false', probability: '0.4' } },
  { id: 'contractsent', label: 'Contract sent', displayOrder: 4, metadata: { isClosed: 'false', probability: '0.8' } },
  { id: 'closedwon', label: 'Closed won', displayOrder: 5, metadata: { isClosed: 'true', probability: '1.0' } },
] }]

test('stages are ordered and closed ones are won or lost', () => {
  const s = flattenStages(pipelines)
  assert.deepEqual(s.map((x) => x.id), ['appointmentscheduled', 'qualifiedtobuy', 'contractsent', 'closedwon', 'closedlost'])
  assert.deepEqual(s.map((x) => x.kind), ['open', 'open', 'open', 'won', 'lost'])
  assert.equal(stageKind({}), 'open')
})

test('a deal gets its company, contact, owner and stage', () => {
  const stages = new Map(flattenStages(pipelines).map((s) => [s.id, s]))
  const d = normalizeDeal(
    { id: '77', properties: { dealname: 'Azadea training', amount: '12500.50', dealstage: 'qualifiedtobuy', closedate: '2027-02-01T00:00:00Z', hubspot_owner_id: '9' }, associations: { companies: { results: [{ id: '5' }] }, contacts: { results: [{ id: '6' }] } } },
    { companies: new Map([['5', { properties: { name: 'Azadea' } }]]), contacts: new Map([['6', { properties: { firstname: 'Rita', lastname: 'Ortiz', email: 'rita@azadea.com', phone: '123' } }]]), owners: new Map([['9', { firstName: 'Sam', lastName: 'Lee' }]]), stages, link: (id) => `https://x/${id}` },
  )
  assert.deepEqual(d, { hubspotId: '77', title: 'Azadea training', company: 'Azadea', value: 12500.5, stageId: 'qualifiedtobuy', stageLabel: 'Qualified to buy', kind: 'open', owner: 'Sam Lee', contact: 'Rita Ortiz', email: 'rita@azadea.com', phone: '123', expectedClose: '2027-02-01', url: 'https://x/77' })
  const bare = normalizeDeal({ id: '1', properties: {} })
  assert.equal(bare.title, 'Untitled deal')
  assert.equal(bare.value, 0)
})

test('open stages map by name, otherwise to the first stage; closed stages are left out', () => {
  const hs = flattenStages(pipelines)
  const mine = [{ id: 'New', label: 'New enquiry', kind: 'open' }, { id: 'Qualified', label: 'Qualified to buy', kind: 'open' }, { id: 'Proposal', label: 'Proposal', kind: 'open' }, { id: 'Won', label: 'Won', kind: 'won' }, { id: 'Lost', label: 'Lost', kind: 'lost' }]
  const map = defaultStageMap(hs, mine)
  assert.deepEqual(map, { appointmentscheduled: 'New', qualifiedtobuy: 'Qualified', contractsent: 'New' })
})

test('an import adds open deals once and skips the rest', () => {
  const deals = [
    { hubspotId: '1', kind: 'open', stageId: 'a', title: 'One', company: 'Acme', value: 5 },
    { hubspotId: '2', kind: 'open', stageId: 'a', title: 'Two', company: '', value: 0 },
    { hubspotId: '3', kind: 'won', stageId: 'w', title: 'Three', company: 'X', value: 9 },
    { hubspotId: '4', kind: 'open', stageId: 'zz', title: 'Four', company: 'Y', value: 1 },
  ]
  const plan = planImport({ deals, existing: [{ hubspotId: '1' }], stageMap: { a: 'New' }, ownerId: 'nour' })
  assert.equal(plan.already, 1)
  assert.equal(plan.closed, 1)
  assert.equal(plan.unmapped, 1)
  assert.equal(plan.add.length, 1)
  assert.deepEqual([plan.add[0].title, plan.add[0].company, plan.add[0].stage, plan.add[0].ownerId, plan.add[0].source], ['Two', 'No company', 'New', 'nour', 'hubspot'])
})
