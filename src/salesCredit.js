// Cards that finished in a sales pipeline before it counted toward the sales totals have no credit yet.
// Credits each one once (the owner's sales and wins), and marks the card so it is never credited again.
// isWon(stage): a finished stage of a sales pipeline. mainWon: the main pipeline's won stage, whose cards were always credited.
export function creditLateWins(members, deals, { isWon, mainWon }) {
  const add = {}
  const next = deals.map((d) => {
    if (!isWon(d.stage) || d.stage === mainWon || d.winCredit != null || (d.attendees?.length ?? 0) > 0) return d
    const value = Number(d.value) || 0
    add[d.ownerId] = { sales: (add[d.ownerId]?.sales ?? 0) + value, deals: (add[d.ownerId]?.deals ?? 0) + 1 }
    return { ...d, winCredit: value }
  })
  if (!Object.keys(add).length) return { members, deals }
  return { members: members.map((m) => (add[m.id] ? { ...m, sales: (m.sales ?? 0) + add[m.id].sales, deals: (m.deals ?? 0) + add[m.id].deals } : m)), deals: next }
}
