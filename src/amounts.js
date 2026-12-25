// One deal, one amount. A sale card holds the amount. Cards it opens (a proposal, an invoice, a second sale
// in another pipeline) are the same deal's next steps, so their value is shown for reference but never added to
// the totals, the won figure or anyone's credit again. A card counts only when it is in a sales pipeline and
// nothing above it (through `linkedFrom`) is a sales card too. Pure: the caller says which stages are sales stages.
export function amountHolders(deals, isSalesStage) {
  const byId = new Map(deals.map((d) => [d.id, d]))
  const salesAbove = (d) => {
    const seen = new Set([d.id])
    for (let p = byId.get(d.linkedFrom); p && !seen.has(p.id); p = byId.get(p.linkedFrom)) {
      if (isSalesStage(p.stage)) return p
      seen.add(p.id)
    }
    return undefined
  }
  const holders = new Set()
  const parents = new Map() // card id -> the sales card that holds its amount
  for (const d of deals) {
    if (!isSalesStage(d.stage)) continue
    const above = salesAbove(d)
    if (above) parents.set(d.id, above.id)
    else holders.add(d.id)
  }
  return { holders, parents }
}
