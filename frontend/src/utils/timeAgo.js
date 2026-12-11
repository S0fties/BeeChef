const MINUTE = 60 * 1000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const WEEK = 7 * DAY

// Short relative time for feed posts: "just now", "15 min ago", "3 h ago",
// "2 d ago", then a plain date once the post is older than a week.
export function formatTimeAgo(value, now = new Date()) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''

  // A clock that runs a bit ahead on the server should not produce "in 1 min".
  const elapsed = Math.max(0, now.getTime() - date.getTime())

  if (elapsed < MINUTE) return 'just now'
  if (elapsed < HOUR) return `${Math.floor(elapsed / MINUTE)} min ago`
  if (elapsed < DAY) return `${Math.floor(elapsed / HOUR)} h ago`
  if (elapsed < WEEK) return `${Math.floor(elapsed / DAY)} d ago`

  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(date.getFullYear() !== now.getFullYear() && { year: 'numeric' }),
  })
}
