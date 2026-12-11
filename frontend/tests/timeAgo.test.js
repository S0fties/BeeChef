import { describe, expect, it } from 'vitest'
import { formatTimeAgo } from '../src/utils/timeAgo'

const NOW = new Date('2026-12-06T12:00:00')
const ago = (milliseconds) => new Date(NOW.getTime() - milliseconds).toISOString()

const SECOND = 1000
const MINUTE = 60 * SECOND
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

describe('formatTimeAgo', () => {
  it.each([
    [0, 'just now'],
    [59 * SECOND, 'just now'],
    [MINUTE, '1 min ago'],
    [15 * MINUTE, '15 min ago'],
    [59 * MINUTE, '59 min ago'],
    [HOUR, '1 h ago'],
    [23 * HOUR, '23 h ago'],
    [DAY, '1 d ago'],
    [6 * DAY, '6 d ago'],
  ])('shows %i ms ago as "%s"', (milliseconds, expected) => {
    expect(formatTimeAgo(ago(milliseconds), NOW)).toBe(expected)
  })

  it('shows the date for posts older than a week', () => {
    expect(formatTimeAgo('2026-11-20T12:00:00', NOW)).toBe('Nov 20')
  })

  it('adds the year for posts from an earlier year', () => {
    expect(formatTimeAgo('2025-11-20T12:00:00', NOW)).toBe('Nov 20, 2025')
  })

  it('treats a timestamp slightly in the future as just now', () => {
    expect(formatTimeAgo(ago(-30 * SECOND), NOW)).toBe('just now')
  })

  it('returns an empty string for a missing or invalid date', () => {
    expect(formatTimeAgo(undefined, NOW)).toBe('')
    expect(formatTimeAgo('not a date', NOW)).toBe('')
  })
})
