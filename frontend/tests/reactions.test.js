import { describe, expect, it } from 'vitest'
import { EMPTY_REACTIONS, nextReactions } from '../src/utils/reactions'

const counts = (like_count, dislike_count, my_reaction = null) => ({
  like_count,
  dislike_count,
  my_reaction,
})

describe('nextReactions', () => {
  it('adds a like when the user had no reaction', () => {
    expect(nextReactions(counts(3, 1), 'like')).toEqual(counts(4, 1, 'like'))
  })

  it('adds a dislike when the user had no reaction', () => {
    expect(nextReactions(counts(3, 1), 'dislike')).toEqual(counts(3, 2, 'dislike'))
  })

  it('takes the like back when the user likes again', () => {
    expect(nextReactions(counts(4, 1, 'like'), 'like')).toEqual(counts(3, 1))
  })

  it('takes the dislike back when the user dislikes again', () => {
    expect(nextReactions(counts(3, 2, 'dislike'), 'dislike')).toEqual(counts(3, 1))
  })

  it('moves a like to a dislike', () => {
    expect(nextReactions(counts(4, 1, 'like'), 'dislike')).toEqual(counts(3, 2, 'dislike'))
  })

  it('moves a dislike to a like', () => {
    expect(nextReactions(counts(3, 2, 'dislike'), 'like')).toEqual(counts(4, 1, 'like'))
  })

  it('never goes below zero', () => {
    expect(nextReactions(counts(0, 0, 'like'), 'like')).toEqual(counts(0, 0))
  })

  it('treats a post without reaction data as having none', () => {
    expect(nextReactions(undefined, 'like')).toEqual(counts(1, 0, 'like'))
    expect(EMPTY_REACTIONS).toEqual(counts(0, 0))
  })
})
