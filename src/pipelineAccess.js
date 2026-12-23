import { session } from './session'

// Pipelines can be edited by admins (or by anyone on a single-user install without login).
export const canEditPipelines = () => !session.auth || session.user?.role === 'admin'
