import { render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import MealPostCard from '../src/components/social/MealPostCard.jsx'
import { api } from '../src/services/api'

vi.mock('../src/services/api', () => ({
  api: { fetchImage: vi.fn() },
}))

const basePost = {
  id: 7,
  title: 'Tomato pasta',
  description: 'A little olive oil and fresh herbs go a long way.',
  created_at: new Date(Date.now() - 2 * 60 * 1000).toISOString(),
  author: { id: 3, user_name: 'omar.kitchen', name: 'Omar', surname: 'Patel' },
  image_url: null,
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubGlobal('URL', {
    ...URL,
    createObjectURL: vi.fn(() => 'blob:meal-photo'),
    revokeObjectURL: vi.fn(),
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('MealPostCard', () => {
  it('shows the author, time, title and description', () => {
    render(<MealPostCard post={basePost} />)

    const card = screen.getByRole('article', { name: 'Tomato pasta' })
    expect(card).toHaveTextContent('Omar Patel')
    expect(card).toHaveTextContent('@omar.kitchen')
    expect(card).toHaveTextContent('2 min ago')
    expect(screen.getByRole('heading', { name: 'Tomato pasta' })).toBeInTheDocument()
    expect(card).toHaveTextContent('A little olive oil and fresh herbs go a long way.')
  })

  it('puts the full publish time on the time element', () => {
    render(<MealPostCard post={basePost} />)

    expect(screen.getByText('2 min ago')).toHaveAttribute('dateTime', basePost.created_at)
  })

  it('does not render a photo or request one when the post has none', () => {
    render(<MealPostCard post={{ ...basePost, description: null }} />)

    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    expect(api.fetchImage).not.toHaveBeenCalled()
  })

  it('loads the photo with the auth-aware client and shows it', async () => {
    const blob = new Blob(['png'], { type: 'image/png' })
    api.fetchImage.mockResolvedValue(blob)

    render(<MealPostCard post={{ ...basePost, image_url: '/api/v1/posts/7/image' }} />)

    const photo = await screen.findByRole('img', { name: 'Tomato pasta' })
    expect(photo).toHaveAttribute('src', 'blob:meal-photo')
    expect(api.fetchImage).toHaveBeenCalledWith('/api/v1/posts/7/image')
    expect(URL.createObjectURL).toHaveBeenCalledWith(blob)
  })

  it('shows a quiet placeholder when the photo cannot be loaded', async () => {
    api.fetchImage.mockRejectedValue(new Error('Network down'))

    render(<MealPostCard post={{ ...basePost, image_url: '/api/v1/posts/7/image' }} />)

    expect(await screen.findByText('Photo unavailable')).toBeInTheDocument()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Tomato pasta' })).toBeInTheDocument()
  })

  it('releases the photo memory when the card goes away', async () => {
    api.fetchImage.mockResolvedValue(new Blob(['png'], { type: 'image/png' }))

    const { unmount } = render(
      <MealPostCard post={{ ...basePost, image_url: '/api/v1/posts/7/image' }} />,
    )
    await screen.findByRole('img', { name: 'Tomato pasta' })
    unmount()

    await waitFor(() => {
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:meal-photo')
    })
  })
})
