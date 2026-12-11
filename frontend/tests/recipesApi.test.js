import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchWithAuth } from '../src/api/inventory.js'
import {
  approveRecipe,
  fetchRecipes,
  formatTagLabel,
  generateRecipe,
  rejectRecipe,
} from '../src/api/recipes.js'

vi.mock('../src/api/inventory.js', () => ({ fetchWithAuth: vi.fn() }))

beforeEach(() => {
  vi.resetAllMocks()
  fetchWithAuth.mockResolvedValue([])
})

const calledUrl = () => fetchWithAuth.mock.calls[0][0]

describe('recipes API client', () => {
  it('asks for the in-progress list by status', async () => {
    await fetchRecipes({ onlyMine: true, statuses: ['suggested'] })

    expect(calledUrl()).toMatch(/\/api\/recipes\?status=suggested&only_mine=true$/)
  })

  it('asks for the history with tag filters', async () => {
    await fetchRecipes({ tags: ['vegan', 'quick'], matchAll: true, onlyMine: true, statuses: ['approved'] })

    const query = new URL(calledUrl(), 'http://x').searchParams
    expect(query.getAll('status')).toEqual(['approved'])
    expect(query.getAll('tags')).toEqual(['vegan', 'quick'])
    expect(query.get('match_all')).toBe('true')
    expect(query.get('only_mine')).toBe('true')
  })

  it('sends no query string when nothing is filtered', async () => {
    await fetchRecipes()

    expect(calledUrl()).toMatch(/\/api\/recipes$/)
  })

  it('posts the generation filters as JSON', async () => {
    const payload = { household_id: 1, diets: ['vegan'], servings: 4, max_prep_minutes: 30 }
    await generateRecipe(payload)

    const [url, options] = fetchWithAuth.mock.calls[0]
    expect(url).toMatch(/\/api\/recipes\/generate$/)
    expect(options.method).toBe('POST')
    expect(JSON.parse(options.body)).toEqual(payload)
  })

  it('approves and rejects through their own endpoints', async () => {
    await approveRecipe('abc')
    await rejectRecipe('abc')

    expect(fetchWithAuth.mock.calls[0]).toEqual([
      expect.stringMatching(/\/api\/recipes\/abc\/approve$/),
      { method: 'POST' },
    ])
    expect(fetchWithAuth.mock.calls[1][0]).toMatch(/\/api\/recipes\/abc\/reject$/)
  })

  it('formats tag values for display', () => {
    expect(formatTagLabel('gluten_free')).toBe('Gluten Free')
    expect(formatTagLabel('')).toBe('')
  })
})
