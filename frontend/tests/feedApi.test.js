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
  const created = { id: 9, title: 'Menemen' }

  it('sends the meal as multipart form data', async () => {
    fetch.mockResolvedValue(jsonResponse(201, created))
    const photo = new File(['png'], 'menemen.png', { type: 'image/png' })

    await expect(
      api.publishMealPost({
        householdId: 4,
        title: 'Menemen',
        description: 'Eggs, peppers, tomatoes.',
        image: photo,
      }),
    ).resolves.toEqual(created)

    const [url, options] = fetch.mock.calls.at(-1)
    expect(url).toBe('/api/v1/posts')
    expect(options.method).toBe('POST')
    expect(options.headers).toEqual({ Authorization: 'Bearer test-token' })
    // The browser must set the multipart boundary itself, so no Content-Type here.
    expect(options.body).toBeInstanceOf(FormData)
    expect(options.body.get('household_id')).toBe('4')
    expect(options.body.get('title')).toBe('Menemen')
    expect(options.body.get('description')).toBe('Eggs, peppers, tomatoes.')
    expect(options.body.get('image')).toBeInstanceOf(File)
    expect(options.body.get('image').name).toBe('menemen.png')
  })

  it('leaves out an empty description and a missing photo', async () => {
    fetch.mockResolvedValue(jsonResponse(201, created))

    await api.publishMealPost({ householdId: 4, title: 'Menemen', description: '' })

    const body = fetch.mock.calls.at(-1)[1].body
    expect(body.has('description')).toBe(false)
    expect(body.has('image')).toBe(false)
  })

  it('reports the server message when publishing fails', async () => {
    fetch.mockResolvedValue(jsonResponse(404, { detail: 'Household not found' }))

    const error = await api
      .publishMealPost({ householdId: 4, title: 'Menemen' })
      .catch((caught) => caught)

    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(404)
    expect(error.message).toBe('Household not found')
  })
})
