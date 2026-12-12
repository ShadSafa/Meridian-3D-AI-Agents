// Changes made in the dashboard (a person moves a card, an agent edits a task)
// are handed to whichever adapter is connected so they reach the client's own
// system. Changes that came FROM that system are never sent back.
let sink = null
export const setSink = (fn) => {
  sink = fn
}

const QUIET = new Set(['Sync', 'import', 'api'])
export const notify = (command, by) => {
  if (sink && !QUIET.has(by)) sink(command)
}
