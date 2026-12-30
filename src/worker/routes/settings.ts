import { Hono } from 'hono'
import { z } from 'zod'
import type { AuthEnv } from '../auth/types'
import { requireAuth, requirePasswordChanged } from '../middleware/auth'
import { createRepositories } from '../persistence'
import { ENGLISH_LEVELS } from '../persistence/starter-pack'
import { invalidInput, localDate, parseJson, previousDate } from './product-utils'

const REVIEW_STREAK_PAGE_SIZE = 100
const REVIEW_STREAK_MAX_PAGES = 50
const MAX_TIMEZONE_SYNC_ATTEMPTS = 3

async function recomputeStreakForTimezone(
  reviewEvents: ReturnType<typeof createRepositories>['reviewEvents'],
  userId: string,
  targetTimezone: string,
): Promise<{ streakDays: number; lastActiveDate: string | null }> {
  let cursor: string | undefined
  let lastActiveDate: string | null = null
  let currentDay: string | null = null
  let expectedPrior: string | null = null
  let streakDays = 0

  for (let page = 0; page < REVIEW_STREAK_MAX_PAGES; page++) {
    const timestamps = await reviewEvents.recentTimestampsDesc(userId, REVIEW_STREAK_PAGE_SIZE, cursor)
    if (timestamps.length === 0) break
    for (const timestamp of timestamps) {
      const day = localDate(new Date(timestamp), targetTimezone)
      if (lastActiveDate === null) {
        lastActiveDate = day
        currentDay = day
        expectedPrior = previousDate(day)
        streakDays = 1
        continue
      }
      if (day === currentDay) continue
      if (day === expectedPrior) {
        streakDays += 1
        currentDay = day
        expectedPrior = previousDate(day)
        continue
      }
      return { streakDays, lastActiveDate }
    }
    if (timestamps.length < REVIEW_STREAK_PAGE_SIZE) break
    cursor = timestamps[timestamps.length - 1]
  }
  return { streakDays, lastActiveDate }
}

const timezone = z.string().min(1).max(100).refine(value => {
  try { new Intl.DateTimeFormat('en', { timeZone: value }); return true } catch { return false }
})
const patchInput = z.strictObject({
  daily_goal: z.number().int().min(1).max(100).optional(),
  timezone: timezone.optional(), english_level: z.enum(ENGLISH_LEVELS).optional(),
}).refine(value => Object.keys(value).length > 0)

export const settings = new Hono<AuthEnv>()
settings.use('*', requireAuth, requirePasswordChanged)
settings.use('*', async (c, next) => { c.header('Cache-Control', 'no-store'); await next() })

settings.get('/', async (c) => {
  const row = await createRepositories(c.env.DB).userSettings.getOrCreate(c.get('user').id,
    'UTC', new Date().toISOString())
  return c.json({ settings: row })
})

settings.patch('/', async (c) => {
  const input = patchInput.safeParse(await parseJson(c.req.raw))
  if (!input.success) return c.json(invalidInput, 400)
  const repos = createRepositories(c.env.DB)
  const userId = c.get('user').id
  const at = new Date().toISOString()
  const current = await repos.userSettings.getOrCreate(userId, 'UTC', at)
  if (input.data.english_level && current.english_level === null) {
    return c.json({ error: { code: 'INITIAL_LEVEL_REQUIRED', message: 'Choose an initial level during onboarding.' } }, 409)
  }
  if (input.data.timezone && input.data.timezone !== current.timezone) {
    for (let attempt = 0; attempt < MAX_TIMEZONE_SYNC_ATTEMPTS; attempt++) {
      const statsSnapshot = await repos.userStats.getOrCreate(userId, at)
      const { streakDays, lastActiveDate } = await recomputeStreakForTimezone(
        repos.reviewEvents, userId, input.data.timezone,
      )
      const result = await repos.userSettings.updateWithStats(
        userId,
        input.data,
        { streakDays, lastActiveDate, expectedTotalReviews: statsSnapshot.total_reviews },
        at,
      )
      if (result.status === 'updated') return c.json({ settings: result.settings })
    }
    return c.json({ error: { code: 'SETTINGS_CONFLICT', message: 'Settings update conflicted with concurrent activity.' } }, 409)
  }
  const row = await repos.userSettings.update(userId, input.data, at)
  return c.json({ settings: row })
})
