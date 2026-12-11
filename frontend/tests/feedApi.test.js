import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, ApiError, setToken } from '../src/services/api'

const jsonResponse = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  json: () => Promise.resolve(body),
})

const lastCall = () => {
  const [url, options] = globalThis.fetch.mock.calls.at(-1)
  return { url, method: options.method, headers: options.headers }
}

beforeEach(() => {
  setToken('test-token')
  vi.stubGlobal('fetch', vi.fn())
})

afterEach(() => {
  setToken(null)
  vi.unstubAllGlobals()
})

describe('feed API', () => {
  it('loads the first page of the global feed', async () => {
    const page = { items: [{ id: 3, title: 'Pasta' }], next_before_id: null }
    fetch.mockResolvedValue(jsonResponse(200, page))

    await expect(api.listMealPosts()).resolves.toEqual(page)

    expect(lastCall()).toMatchObject({
      url: '/api/v1/posts',
      method: 'GET',
      headers: { Authorization: 'Bearer test-token' },
    })
  })

  it('asks for the page before a given post', async () => {
    fetch.mockResolvedValue(jsonResponse(200, { items: [], next_before_id: null }))

    await api.listMealPosts({ beforeId: 42, limit: 10 })

    expect(lastCall().url).toBe('/api/v1/posts?before_id=42&limit=10')
  })

  it('turns a failed feed request into an ApiError', async () => {
    fetch.mockResolvedValue(jsonResponse(500, { detail: 'Server error' }))

    const error = await api.listMealPosts().catch((caught) => caught)

    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(500)
    expect(error.message).toBe('Server error')
  })

  it('downloads a post photo with the auth header', async () => {
    const blob = new Blob(['png-bytes'], { type: 'image/png' })
    fetch.mockResolvedValue({ ok: true, status: 200, blob: () => Promise.resolve(blob) })

    await expect(api.fetchImage('/api/v1/posts/7/image')).resolves.toBe(blob)

    expect(lastCall()).toMatchObject({
      url: '/api/v1/posts/7/image',
      method: 'GET',
      headers: { Authorization: 'Bearer test-token' },
    })
  })

  it('rejects when a photo cannot be downloaded', async () => {
    fetch.mockResolvedValue({ ok: false, status: 404, blob: vi.fn() })

    const error = await api.fetchImage('/api/v1/posts/7/image').catch((caught) => caught)

    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(404)
  })
})

describe('publishing a meal', () => {
  const created = { id: 9, description: null }
  const recipeId = '6f1c1c1e-1111-4a4a-9b9b-000000000001'

  it('sends the recipe, caption and every photo as multipart form data', async () => {
    fetch.mockResolvedValue(jsonResponse(201, created))
    const first = new File(['png'], 'first.png', { type: 'image/png' })
    const second = new File(['jpg'], 'second.jpg', { type: 'image/jpeg' })

    await expect(
      api.publishMealPost({
        recipeId,
        description: 'Eggs, peppers, tomatoes.',
        images: [first, second],
      }),
    ).resolves.toEqual(created)

    const [url, options] = fetch.mock.calls.at(-1)
    expect(url).toBe('/api/v1/posts')
    expect(options.method).toBe('POST')
    // The browser must set the multipart boundary itself, so no Content-Type here.
    expect(options.headers).toEqual({ Authorization: 'Bearer test-token' })
    expect(options.body).toBeInstanceOf(FormData)
    expect(options.body.get('recipe_id')).toBe(recipeId)
    expect(options.body.get('description')).toBe('Eggs, peppers, tomatoes.')
    expect(options.body.getAll('images').map((file) => file.name)).toEqual([
      'first.png',
      'second.jpg',
    ])
    expect(options.body.has('household_id')).toBe(false)
  })

  it('leaves out an empty caption and sends no photo field without photos', async () => {
    fetch.mockResolvedValue(jsonResponse(201, created))

    await api.publishMealPost({ recipeId, description: '', images: [] })

    const body = fetch.mock.calls.at(-1)[1].body
    expect(body.get('recipe_id')).toBe(recipeId)
    expect(body.has('description')).toBe(false)
    expect(body.has('images')).toBe(false)
  })

  it('reports the server message when publishing fails', async () => {
    fetch.mockResolvedValue(
      jsonResponse(422, {
        detail: "One of the photos isn't suitable for BeeChef. Please choose another one.",
      }),
    )

    const error = await api.publishMealPost({ recipeId }).catch((caught) => caught)

    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(422)
    expect(error.message).toBe(
      "One of the photos isn't suitable for BeeChef. Please choose another one.",
    )
  })
})
