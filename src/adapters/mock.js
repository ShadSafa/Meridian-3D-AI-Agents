// The built-in demo: the data already lives in the dashboard (and the
// simulation keeps it moving), so there is nothing to fetch or send.
import { getState } from '../store'

export const mockAdapter = {
  name: 'mock',
  getAgents: async () => getState().members,
  getTasks: async () => getState().deals,
  subscribe: () => () => {},
  command: async () => {},
}
