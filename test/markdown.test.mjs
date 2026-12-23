import assert from 'node:assert/strict'
import test from 'node:test'
import { toMarkdown } from '../src/docs/markdown.js'

test('a document spec becomes small readable Markdown', () => {
  const md = toMarkdown({
    title: 'Scope and Approach Brief: Acme',
    subtitle: 'Org review',
    meta: [['Reference', 'PR-1'], ['Prepared by', 'Elias']],
    sections: [
      { heading: 'Governance', paragraphs: ['Steering committee. To be confirmed.'], bullets: ['Monthly review', 'RACI'] },
      { heading: 'Fees', table: { head: ['Item', 'Amount'], rows: [['Day rate | USD', 1200], ['Travel', 300]], money: [1] } },
    ],
  }, (n) => `$${n}`)
  assert.match(md, /^# Scope and Approach Brief: Acme\n/)
  assert.match(md, /- \*\*Reference:\*\* PR-1/)
  assert.match(md, /## Governance\n\nSteering committee/)
  assert.match(md, /- Monthly review\n- RACI/)
  assert.match(md, /\| Item \| Amount \|\n\| --- \| --- \|\n\| Day rate \\\| USD \| \$1200 \|/)
  assert.ok(md.length < 600)
})
