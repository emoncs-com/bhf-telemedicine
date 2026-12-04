import { demoApi } from './demo'
import { httpApi } from './http'

// No API URL at build time -> the self-contained demo (used for the GitHub Pages site).
export const api = import.meta.env.VITE_API_URL ? httpApi : demoApi
export const isDemo = api.mode === 'demo'
export { ApiError } from './error'
