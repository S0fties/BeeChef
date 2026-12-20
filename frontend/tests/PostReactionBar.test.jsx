import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import PostReactionBar from '../src/components/social/PostReactionBar.jsx'

const reactions = (like_count, dislike_count, my_reaction = null) => ({
  like_count,
  dislike_count,
  my_reaction,
})

const likeButton = () => screen.getByRole('button', { name: /^Like/ })
const dislikeButton = () => screen.getByRole('button', { name: /^Dislike/ })

describe('PostReactionBar', () => {
  it('shows both counts', () => {
    render(<PostReactionBar reactions={reactions(24, 1)} onReact={vi.fn()} />)

    expect(likeButton()).toHaveAccessibleName('Like 24')
    expect(dislikeButton()).toHaveAccessibleName('Dislike 1')
  })

  it('marks the viewer’s own reaction as pressed', () => {
    render(<PostReactionBar reactions={reactions(24, 1, 'like')} onReact={vi.fn()} />)

    expect(likeButton()).toHaveAttribute('aria-pressed', 'true')
    expect(dislikeButton()).toHaveAttribute('aria-pressed', 'false')
  })

  it('reports which reaction was clicked', async () => {
    const user = userEvent.setup()
    const onReact = vi.fn()
    render(<PostReactionBar reactions={reactions(0, 0)} onReact={onReact} />)

    await user.click(likeButton())
    await user.click(dislikeButton())

    expect(onReact.mock.calls).toEqual([['like'], ['dislike']])
  })

  it('locks the buttons while a reaction is being saved', () => {
    render(<PostReactionBar reactions={reactions(0, 0)} pending onReact={vi.fn()} />)

    expect(likeButton()).toBeDisabled()
    expect(dislikeButton()).toBeDisabled()
  })

  it('says when a reaction could not be saved', () => {
    render(<PostReactionBar reactions={reactions(0, 0)} failed onReact={vi.fn()} />)

    expect(screen.getByRole('alert')).toHaveTextContent(
      "Couldn't save your reaction. Please try again.",
    )
  })

  it('shows zero counts when the post has no reaction data', () => {
    render(<PostReactionBar onReact={vi.fn()} />)

    expect(likeButton()).toHaveAccessibleName('Like 0')
    expect(dislikeButton()).toHaveAccessibleName('Dislike 0')
  })
})
