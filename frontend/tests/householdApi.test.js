import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, ApiError, setToken } from '../src/services/api'

const jsonResponse = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  json: () => Promise.resolve(body),
})

// A 204 has no body, so parsing it as JSON fails just like the real fetch does.
const noContentResponse = () => ({
  ok: true,
  status: 204,
  json: () => Promise.reject(new SyntaxError('Unexpected end of JSON input')),
})

const lastCall = () => {
  const [url, options] = globalThis.fetch.mock.calls.at(-1)
  return {
    url,
    method: options.method,
    headers: options.headers,
    body: options.body === undefined ? undefined : JSON.parse(options.body),
  }
}

beforeEach(() => {
  setToken('test-token')
  vi.stubGlobal('fetch', vi.fn())
})

afterEach(() => {
  setToken(null)
  vi.unstubAllGlobals()
})

describe('household API', () => {
  it('lists the households of the current user', async () => {
    const households = [{ id: 1, name: 'Flat', role: 'owner' }]
    fetch.mockResolvedValue(jsonResponse(200, households))

    await expect(api.listHouseholds()).resolves.toEqual(households)

    expect(lastCall()).toMatchObject({
      url: '/api/v1/households',
      method: 'GET',
      headers: { Authorization: 'Bearer test-token' },
    })
  })

  it('creates a household with the given name', async () => {
    const created = { id: 7, name: 'Softies House', role: 'owner' }
    fetch.mockResolvedValue(jsonResponse(201, created))

    await expect(api.createHousehold({ name: 'Softies House' })).resolves.toEqual(created)

    expect(lastCall()).toMatchObject({
      url: '/api/v1/households',
      method: 'POST',
      headers: {
        Authorization: 'Bearer test-token',
        'Content-Type': 'application/json',
      },
      body: { name: 'Softies House' },
    })
  })

  it('fetches a single household', async () => {
    fetch.mockResolvedValue(jsonResponse(200, { id: 3, name: 'Flat', role: 'member' }))

    await api.getHousehold(3)

    expect(lastCall()).toMatchObject({ url: '/api/v1/households/3', method: 'GET' })
  })

  it('renames a household with a partial update', async () => {
    const updated = { id: 3, name: 'New Name', role: 'owner' }
    fetch.mockResolvedValue(jsonResponse(200, updated))

    await expect(api.updateHousehold(3, { name: 'New Name' })).resolves.toEqual(updated)

    expect(lastCall()).toMatchObject({
      url: '/api/v1/households/3',
      method: 'PATCH',
      body: { name: 'New Name' },
    })
  })

  it('deletes a household and resolves with no content', async () => {
    fetch.mockResolvedValue(noContentResponse())

    await expect(api.deleteHousehold(3)).resolves.toBeNull()

    expect(lastCall()).toMatchObject({
      url: '/api/v1/households/3',
      method: 'DELETE',
      body: undefined,
    })
  })
})

describe('household members API', () => {
  it('lists the members of a household', async () => {
    const members = [
      { user_id: 1, user_name: 'alex', name: 'Alex', surname: 'Owner', role: 'owner' },
    ]
    fetch.mockResolvedValue(jsonResponse(200, members))

    await expect(api.listHouseholdMembers(3)).resolves.toEqual(members)

    expect(lastCall()).toMatchObject({
      url: '/api/v1/households/3/members',
      method: 'GET',
    })
  })

  it('removes a member from a household', async () => {
    fetch.mockResolvedValue(noContentResponse())

    await expect(api.removeHouseholdMember(3, 12)).resolves.toBeNull()

    expect(lastCall()).toMatchObject({
      url: '/api/v1/households/3/members/12',
      method: 'DELETE',
    })
  })

  it('leaves a household', async () => {
    fetch.mockResolvedValue(noContentResponse())

    await expect(api.leaveHousehold(3)).resolves.toBeNull()

    expect(lastCall()).toMatchObject({
      url: '/api/v1/households/3/members/me',
      method: 'DELETE',
    })
  })
})

describe('household invitations API', () => {
  it('invites a friend to a household', async () => {
    const invitation = { id: 5, household_id: 3, invitee_user_id: 12, status: 'pending' }
    fetch.mockResolvedValue(jsonResponse(201, invitation))

    await expect(api.inviteToHousehold(3, 12)).resolves.toEqual(invitation)

    expect(lastCall()).toMatchObject({
      url: '/api/v1/households/3/invitations',
      method: 'POST',
      body: { friend_user_id: 12 },
    })
  })

  it('lists and cancels the invitations a household sent', async () => {
    fetch.mockResolvedValue(jsonResponse(200, [{ id: 5, user_name: 'maya' }]))
    await expect(api.listSentInvitations(3)).resolves.toEqual([{ id: 5, user_name: 'maya' }])
    expect(lastCall()).toMatchObject({ url: '/api/v1/households/3/invitations', method: 'GET' })

    fetch.mockResolvedValue(noContentResponse())
    await expect(api.cancelInvitation(3, 5)).resolves.toBeNull()
    expect(lastCall()).toMatchObject({
      url: '/api/v1/households/3/invitations/5',
      method: 'DELETE',
    })
  })

  it('lists the invitations received by the current user', async () => {
    const invitations = [
      { id: 5, household_name: 'Flat', invited_by_user_name: 'alex', status: 'pending' },
    ]
    fetch.mockResolvedValue(jsonResponse(200, invitations))

    await expect(api.listInvitations()).resolves.toEqual(invitations)

    expect(lastCall()).toMatchObject({ url: '/api/v1/invitations', method: 'GET' })
  })

  it('accepts an invitation and resolves with the joined household', async () => {
    const household = { id: 3, name: 'Flat', role: 'member' }
    fetch.mockResolvedValue(jsonResponse(200, household))

    await expect(api.acceptInvitation(5)).resolves.toEqual(household)

    expect(lastCall()).toMatchObject({
      url: '/api/v1/invitations/5/accept',
      method: 'POST',
      body: undefined,
    })
  })

  it('declines an invitation', async () => {
    fetch.mockResolvedValue(noContentResponse())

    await expect(api.declineInvitation(5)).resolves.toBeNull()

    expect(lastCall()).toMatchObject({
      url: '/api/v1/invitations/5/decline',
      method: 'POST',
    })
  })
})

describe('household API errors', () => {
  it('surfaces the backend detail and status as an ApiError', async () => {
    fetch.mockResolvedValue(
      jsonResponse(403, { detail: 'Insufficient permissions in this household' }),
    )

    const error = await api.removeHouseholdMember(3, 12).catch((err) => err)

    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(403)
    expect(error.message).toBe('Insufficient permissions in this household')
  })

  it('formats validation errors returned for an invalid household name', async () => {
    fetch.mockResolvedValue(
      jsonResponse(400, {
        detail: [{ loc: ['body', 'name'], msg: 'String should have at least 1 character' }],
      }),
    )

    await expect(api.createHousehold({ name: '' })).rejects.toThrow(
      'name: String should have at least 1 character',
    )
  })
})
