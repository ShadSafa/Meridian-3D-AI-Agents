import { apiJson } from './lib/http'
import { PACK } from './pack'
import { applyEdits } from './pipelineEdits'

// The pipeline edits saved on the server (Pipeline tab → Edit) are laid over the pack before the app starts.
export const pipelineLog = { entries: [], versions: {} }

export async function loadPipelineEdits() {
  try {
    const edits = await apiJson('GET', '/api/pipelines')
    pipelineLog.entries = edits.log ?? []
    pipelineLog.versions = edits.versions ?? {}
    applyEdits(PACK, edits)
  } catch {
    // no server or no edits: the pack is used as it is
  }
}
