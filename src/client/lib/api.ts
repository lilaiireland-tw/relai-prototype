import { cardResponse, cardsResponse, imageJobAcceptedResponse, imageJobResponse, imageQuotaResponse, reviewResponse, settingsResponse, starterResponse, statsResponse, vocabularySaveResponse, type ImageJobAccepted } from './product-contract'
import type { CardFilter, CardPatch, EnglishLevel, ImageVocabularySelection, ReviewInput, Settings } from '../services/types'
export const API_BASE_PATH = '/relaiapp/api/v1'

// Only the existing Worker contract is exposed. Add paths when APIs exist.
type ApiPath = '/health' | '/auth/login' | '/auth/me' | '/auth/logout' | '/auth/change-password' |
 '/onboarding/level' | '/settings' | '/stats/summary' | '/reviews' | '/cards' | `/cards?${string}` | `/cards/${string}` |
 '/vocabulary/image-jobs' | '/vocabulary/image-jobs/quota' | `/vocabulary/image-jobs/${string}` |
 `/vocabulary/image-jobs/by-key/${string}` | '/vocabulary/save' | '/vocabulary/text'
export function apiUrl(path: ApiPath): string {
  return `${API_BASE_PATH}${path}`
}

export interface HealthResponse { status: 'ok' }
export interface AuthUser { id: string; username: string; display_name: string; role: string; must_change_password: boolean }
export interface AuthResponse { user: AuthUser }
export interface LoginInput { username: string; password: string }
export interface ChangePasswordInput { current_password: string; new_password: string }

function decodeAuth(value: unknown): AuthResponse {
  if (typeof value !== 'object' || value === null || !('user' in value)) throw new Error('Invalid user')
  const user = value.user
  if (typeof user !== 'object' || user === null ||
    !('id' in user) || typeof user.id !== 'string' ||
    !('username' in user) || typeof user.username !== 'string' ||
    !('display_name' in user) || typeof user.display_name !== 'string' ||
    !('role' in user) || typeof user.role !== 'string' ||
    !('must_change_password' in user) || typeof user.must_change_password !== 'boolean') throw new Error('Invalid user')
  return { user: { id: user.id, username: user.username, display_name: user.display_name, role: user.role,
    must_change_password: user.must_change_password } }
}
export class ApiError extends Error {
  constructor(
    public readonly kind: 'http' | 'network' | 'invalid-response',
    message: string,
    public readonly status?: number,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

export function createApiClient(transport: typeof fetch = (...args) => globalThis.fetch(...args)) {
  const unauthorizedListeners = new Set<() => void>()
  async function request(path: ApiPath, body?: object | FormData, method = body || path === '/auth/logout' ? 'POST' : 'GET', timeout = 10_000,
    extraHeaders: Record<string, string> = {}): Promise<Response> {
    let response: Response
    try {
      response = await transport(apiUrl(path), {
        method,
        mode: 'same-origin',
        // The browser exclusively manages the HttpOnly session cookie.
        credentials: 'same-origin',
        headers: { Accept: 'application/json', ...(body && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}), ...extraHeaders },
        ...(body ? { body: body instanceof FormData ? body : JSON.stringify(body) } : {}),
        cache: 'no-store',
        signal: AbortSignal.timeout(timeout),
      })
    } catch {
      throw new ApiError('network', '無法連線至服務，請稍後再試。')
    }
    if (!response.ok) {
      // me is resolved by its caller, which can discard stale bootstrap responses.
      // Incorrect current password also returns 401; it does not revoke the session.
      if (response.status === 401 && path !== '/auth/login' && path !== '/auth/me' && path !== '/auth/change-password') unauthorizedListeners.forEach(listener => listener())
      throw new ApiError('http', '服務暫時無法使用，請稍後再試。', response.status)
    }
    return response
  }
  async function getJson<T>(path: ApiPath, decode: (value: unknown) => T, body?: object | FormData, method?: string, timeout?: number,
    extraHeaders: Record<string, string> = {}): Promise<T> {
    const response = await request(path, body, method, timeout, extraHeaders)
    try {
      const value: unknown = await response.json()
      return decode(value)
    } catch {
      throw new ApiError('invalid-response', '服務回應格式不正確，請稍後再試。')
    }
  }

  return {
    selectLevel(english_level: EnglishLevel) {
      return getJson('/onboarding/level', value => starterResponse.parse(value), { english_level })
    },
    submitTextVocabulary(text: string) {
      return getJson('/vocabulary/text', value => vocabularySaveResponse.parse(value), { text }, 'POST', 150_000)
    },
    submitImageVocabulary(file: File, idempotencyKey: string): Promise<ImageJobAccepted> {
      const form = new FormData()
      form.append('image', file)
      return getJson('/vocabulary/image-jobs', value => imageJobAcceptedResponse.parse(value), form, 'POST', 15_000,
        { 'Idempotency-Key': idempotencyKey })
    },
    getImageQuota() {
      return getJson('/vocabulary/image-jobs/quota', value => imageQuotaResponse.parse(value))
    },
    getLatestImageJob() {
      return getJson('/vocabulary/image-jobs/latest', value => imageJobResponse.parse(value))
    },
    getCurrentImageJob() {
      return getJson('/vocabulary/image-jobs/current', value => imageJobResponse.parse(value))
    },
    abandonImageJob(id: string) {
      return getJson(`/vocabulary/image-jobs/${encodeURIComponent(id)}/abandon`, () => undefined, {}, 'POST')
    },
    getImageJob(id: string) {
      return getJson(`/vocabulary/image-jobs/${encodeURIComponent(id)}`, value => imageJobResponse.parse(value))
    },
    findImageJobByKey(key: string) {
      return getJson(`/vocabulary/image-jobs/by-key/${encodeURIComponent(key)}`, value => imageJobResponse.parse(value))
    },
    saveVocabulary(source_item_id: string, items: ImageVocabularySelection[]) {
      return getJson('/vocabulary/save', value => vocabularySaveResponse.parse(value), { source_item_id, items }, 'POST', 120_000)
    },
    getSettings() { return getJson('/settings', value => settingsResponse.parse(value).settings) },
    updateSettings(input: Partial<Settings>) {
      return getJson('/settings', value => settingsResponse.parse(value).settings, input, 'PATCH')
    },
    getStats() { return getJson('/stats/summary', value => statsResponse.parse(value)) },
    listCards(filter: CardFilter = 'all', cursor?: string) {
      const query = new URLSearchParams({ limit: '100' })
      if (filter === 'vocabulary' || filter === 'error_log') query.set('card_type', filter)
      if (filter === 'favorites' || filter === 'needs_review') query.set('card_type', 'vocabulary')
      if (filter === 'favorites') query.set('favorite', 'true')
      if (filter === 'needs_review') query.set('needs_review', 'true')
      if (cursor) query.set('cursor', cursor)
      return getJson(`/cards?${query}`, value => cardsResponse.parse(value))
    },
    updateCard(id: string, input: CardPatch) {
      return getJson(`/cards/${encodeURIComponent(id)}`, value => cardResponse.parse(value).card, input, 'PATCH')
    },
    setFavorite(id: string, favorite: boolean) {
      return getJson(`/cards/${encodeURIComponent(id)}/favorite`, value => cardResponse.parse(value).card, { favorite })
    },
    async deleteCard(id: string) { await request(`/cards/${encodeURIComponent(id)}`, undefined, 'DELETE') },
    completeReview(input: ReviewInput) { return getJson('/reviews', value => reviewResponse.parse(value), input) },
    onUnauthorized(listener: () => void) {
      unauthorizedListeners.add(listener)
      return () => { unauthorizedListeners.delete(listener) }
    },
    login(input: LoginInput): Promise<AuthResponse> { return getJson('/auth/login', decodeAuth, input) },
    changePassword(input: ChangePasswordInput): Promise<AuthResponse> { return getJson('/auth/change-password', decodeAuth, input) },
    me(): Promise<AuthResponse> { return getJson('/auth/me', decodeAuth) },
    async logout(): Promise<void> { await request('/auth/logout') },
    getHealth(): Promise<HealthResponse> {
      return getJson('/health', value => {
        if (typeof value !== 'object' || value === null || !('status' in value) || value.status !== 'ok') {
          throw new Error('Invalid health response')
        }
        return { status: 'ok' }
      })
    },
  }
}
export const apiClient = createApiClient()
