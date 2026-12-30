import { mutate, type PersistenceDatabase } from './d1'
import type { UserSettingsRow } from './types'

const columns = 'user_id, daily_goal, timezone, english_level, created_at, updated_at'
type SettingsPatch = Partial<Pick<UserSettingsRow, 'daily_goal' | 'timezone' | 'english_level'>>

export function createUserSettingsRepository(db: PersistenceDatabase) {
  const find = (userId: string): Promise<UserSettingsRow | null> =>
    db.prepare(`SELECT ${columns} FROM user_settings WHERE user_id = ?`).bind(userId).first<UserSettingsRow>()
  return {
    find,
    async getOrCreate(userId: string, timezone: string, at: string): Promise<UserSettingsRow> {
      await mutate(db.prepare(`INSERT INTO user_settings (user_id, timezone, created_at, updated_at)
        VALUES (?, ?, ?, ?) ON CONFLICT(user_id) DO NOTHING`).bind(userId, timezone, at, at))
      const row = await find(userId)
      if (!row) throw new Error('Persistence settings default failed.')
      return row
    },
    async update(userId: string, patch: SettingsPatch, updatedAt: string): Promise<UserSettingsRow | null> {
      const fields = (['daily_goal', 'timezone', 'english_level'] as const).filter(key => patch[key] !== undefined)
      if (fields.length === 0) throw new Error('Empty settings update.')
      const row = await db.prepare(`UPDATE user_settings SET ${fields.map(key => `${key} = ?`).join(', ')},
        updated_at = ? WHERE user_id = ? RETURNING ${columns}`)
        .bind(...fields.map(key => patch[key]!), updatedAt, userId).first<UserSettingsRow>()
      return row
    },
    async updateWithStats(
      userId: string,
      patch: SettingsPatch,
      stats: { streakDays: number; lastActiveDate: string | null; expectedTotalReviews: number },
      updatedAt: string,
    ): Promise<{ status: 'updated'; settings: UserSettingsRow } | { status: 'conflict' }> {
      if (!db.batch) throw new Error('D1 batch is required for timezone settings update.')
      const fields = (['daily_goal', 'timezone', 'english_level'] as const).filter(key => patch[key] !== undefined)
      if (fields.length === 0) throw new Error('Empty settings update.')
      const statements = [
        db.prepare(`UPDATE user_stats
          SET streak_days = ?, longest_streak = MAX(longest_streak, ?), last_active_date = ?, updated_at = ?
          WHERE user_id = ? AND total_reviews = ?`)
          .bind(stats.streakDays, stats.streakDays, stats.lastActiveDate, updatedAt, userId, stats.expectedTotalReviews),
        db.prepare(`UPDATE user_settings
          SET ${fields.map(key => `${key} = ?`).join(', ')}, updated_at = ?
          WHERE user_id = ? AND changes() = 1`)
          .bind(...fields.map(key => patch[key]!), updatedAt, userId),
      ]
      const results = await db.batch(statements)
      if (results.length !== statements.length || results.some(result => !result.success)) {
        throw new Error('Settings timezone update batch failed.')
      }
      if (results[0].meta.changes === 0 || results[1].meta.changes === 0) {
        return { status: 'conflict' }
      }
      const row = await find(userId)
      if (!row) throw new Error('Persistence settings update failed.')
      return { status: 'updated', settings: row }
    },
  }
}
