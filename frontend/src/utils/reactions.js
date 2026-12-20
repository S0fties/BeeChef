export const EMPTY_REACTIONS = Object.freeze({
  like_count: 0,
  dislike_count: 0,
  my_reaction: null,
})

const COUNT_KEY = { like: 'like_count', dislike: 'dislike_count' }

// What a post's reactions become after the user clicks `clicked`: clicking
// your current reaction takes it back, clicking the other one switches it.
// Used to update the screen before the server answers.
export function nextReactions(current, clicked) {
  const before = current ?? EMPTY_REACTIONS
  const next = { ...before }

  if (before.my_reaction) {
    const key = COUNT_KEY[before.my_reaction]
    next[key] = Math.max(0, next[key] - 1)
  }
  if (before.my_reaction === clicked) {
    next.my_reaction = null
  } else {
    next[COUNT_KEY[clicked]] += 1
    next.my_reaction = clicked
  }
  return next
}
