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

  it('reads, adds and deletes comments of a post', async () => {
    fetch.mockResolvedValue(jsonResponse(200, { items: [], next_before_id: null }))

    await api.listComments(7, { beforeId: 40 })
    expect(lastCall()).toMatchObject({
      url: '/api/v1/posts/7/comments?before_id=40',
      method: 'GET',
    })

    await api.addComment(7, 'Looks great!')
    expect(lastCall()).toMatchObject({ url: '/api/v1/posts/7/comments', method: 'POST' })
    expect(JSON.parse(fetch.mock.calls.at(-1)[1].body)).toEqual({ body: 'Looks great!' })

    await api.deleteComment(7, 12)
    expect(lastCall()).toMatchObject({ url: '/api/v1/posts/7/comments/12', method: 'DELETE' })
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

describe('friends feed API', () => {
  it('loads the friends feed, with paging when asked', async () => {
    const page = { items: [], next_before_id: null }
    fetch.mockResolvedValue(jsonResponse(200, page))

    await expect(api.listFriendsMealPosts()).resolves.toEqual(page)
    expect(lastCall()).toMatchObject({
      url: '/api/v1/posts/friends',
      method: 'GET',
      headers: { Authorization: 'Bearer test-token' },
    })

    await api.listFriendsMealPosts({ beforeId: 42 })
    expect(lastCall().url).toBe('/api/v1/posts/friends?before_id=42')
  })
})

describe('my posts API', () => {
  it('lists the user\'s own posts, with paging when asked', async () => {
    const page = { items: [], next_before_id: null }
    fetch.mockResolvedValue(jsonResponse(200, page))

    await expect(api.listMyMealPosts()).resolves.toEqual(page)
    expect(lastCall().url).toBe('/api/v1/posts/mine')

    await api.listMyMealPosts({ beforeId: 9 })
    expect(lastCall().url).toBe('/api/v1/posts/mine?before_id=9')
  })

  it('counts the user\'s own posts', async () => {
    fetch.mockResolvedValue(jsonResponse(200, { count: 7 }))

    await expect(api.countMyMealPosts()).resolves.toEqual({ count: 7 })
    expect(lastCall()).toMatchObject({ url: '/api/v1/posts/mine/count', method: 'GET' })
  })
})

describe('post reactions API', () => {
  const summary = { like_count: 1, dislike_count: 0, my_reaction: 'like' }

  it('sets a reaction with PUT', async () => {
    fetch.mockResolvedValue(jsonResponse(200, summary))

    await expect(api.setPostReaction(7, 'like')).resolves.toEqual(summary)

    const [url, options] = fetch.mock.calls.at(-1)
    expect(url).toBe('/api/v1/posts/7/reaction')
    expect(options.method).toBe('PUT')
    expect(JSON.parse(options.body)).toEqual({ reaction: 'like' })
  })

  it('removes a reaction with DELETE', async () => {
    fetch.mockResolvedValue(jsonResponse(200, { ...summary, like_count: 0, my_reaction: null }))

    await api.removePostReaction(7)

    expect(lastCall()).toMatchObject({ url: '/api/v1/posts/7/reaction', method: 'DELETE' })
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

describe('editing and deleting a meal post', () => {
  it('sends caption, removed image ids, and new photos as multipart PATCH', async () => {
    const updated = { id: 7, description: 'Updated', image_urls: [] }
    fetch.mockResolvedValue(jsonResponse(200, updated))
    const photo = new File(['png'], 'new.png', { type: 'image/png' })

    await expect(
      api.updateMealPost(7, {
        description: 'Updated',
        removeImageIds: [11, 12],
        images: [photo],
      }),
    ).resolves.toEqual(updated)

    const [url, options] = fetch.mock.calls.at(-1)
    expect(url).toBe('/api/v1/posts/7')
    expect(options.method).toBe('PATCH')
    expect(options.headers).toEqual({ Authorization: 'Bearer test-token' })
    expect(options.body).toBeInstanceOf(FormData)
    expect(options.body.get('description')).toBe('Updated')
    expect(options.body.getAll('remove_image_ids')).toEqual(['11', '12'])
    expect(options.body.getAll('images').map((f) => f.name)).toEqual(['new.png'])
  })

  it('sends DELETE for removing a post', async () => {
    fetch.mockResolvedValue({
      ok: true,
      status: 204,
      json: () => Promise.reject(new SyntaxError('No content')),
    })

    await expect(api.deleteMealPost(7)).resolves.toBeNull()

    expect(lastCall()).toMatchObject({
      url: '/api/v1/posts/7',
      method: 'DELETE',
      headers: { Authorization: 'Bearer test-token' },
    })
  })
})
