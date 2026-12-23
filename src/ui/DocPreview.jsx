import { fmtMetric } from '../lib/stats'
import { docsAtStage } from '../docs/documents'
import { useStore } from '../store'

// Reads a filed document inside the app, from the text the rep wrote (file.spec), so it can be checked
// without downloading it. The downloaded file has the same words in the company's layout.
export default function DocPreview({ file }) {
  const spec = file?.spec
  if (!spec) return <p className="muted">This document has no readable text here. Download it to read it.</p>
  const cell = (t, c, i) => (t.money?.includes(i) && typeof c === 'number' ? fmtMetric(c) : String(c ?? ''))
  return (
    <article className="doc-preview" aria-label={`Text of ${spec.title ?? file.title}`}>
      <h4>{spec.title ?? file.title}</h4>
      {spec.subtitle && <p className="muted">{spec.subtitle}</p>}
      {spec.meta?.length > 0 && (
        <dl className="dp-meta">
          {spec.meta.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{String(v)}</dd>
            </div>
          ))}
        </dl>
      )}
      {(spec.sections ?? []).map((s, i) => (
        <section key={`${s.heading}-${i}`}>
          {s.heading && <h5>{s.heading}</h5>}
          {(s.paragraphs ?? []).map((p, k) => (
            <p key={k}>{p}</p>
          ))}
          {s.bullets?.length > 0 && (
            <ul>
              {s.bullets.map((b, k) => (
                <li key={k}>{b}</li>
              ))}
            </ul>
          )}
          {s.table && (
            <table>
              <thead>
                <tr>
                  {s.table.head.map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(s.table.rows ?? []).map((r, k) => (
                  <tr key={k}>
                    {r.map((c, j) => (
                      <td key={j}>{cell(s.table, c, j)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      ))}
    </article>
  )
}

// The documents made for a card at the step being approved (the ones held for approval, and any others filed there).
export function HeldDocs({ dealId, from }) {
  const deal = useStore((s) => s.deals.find((d) => d.id === dealId))
  const files = docsAtStage(deal, from)
  if (!files.length) return <p className="muted">No document was made at this step. The rep's note is all there is to read.</p>
  return files.map((f) => <DocPreview key={f.id} file={f} />)
}
