import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import PendingInvitations from '../src/components/house/PendingInvitations.jsx'
import { api } from '../src/services/api'

vi.mock('../src/services/api', () => ({
  api: {
    listInvitations: vi.fn(),
    acceptInvitation: vi.fn(),
    declineInvitation: vi.fn(),
  },
}))

const deferred = () => {
  let resolve
  const promise = new Promise((res) => {
    resolve = res
  })
  return { promise, resolve }
}

const flatInvitation = {
  id: 11,
  household_id: 3,
  household_name: 'Student Flat',
  invited_by_user_name: 'alex',
  status: 'pending',
  created_at: '2026-11-20T10:00:00Z',
}

const familyInvitation = {
  id: 12,
  household_id: 4,
  household_name: 'Family Home',
  invited_by_user_name: 'maya',
  status: 'pending',
  created_at: '2026-11-19T10:00:00Z',
}

const region = () => screen.getByRole('region', { name: 'Join a house' })
const invitationItem = (houseName) =>
  within(region()).getByRole('listitem', { name: houseName })

beforeEach(() => {
  vi.resetAllMocks()
})

describe('PendingInvitations', () => {
  it('shows a loader while invitations are being fetched', async () => {
    const pending = deferred()
    api.listInvitations.mockReturnValue(pending.promise)
    render(<PendingInvitations onJoined={vi.fn()} />)

    expect(screen.getByLabelText('Loading invitations')).toBeInTheDocument()

    pending.resolve([])
    await waitFor(() =>
      expect(screen.queryByLabelText('Loading invitations')).not.toBeInTheDocument(),
    )
  })

  it('lists every pending invitation with the house and who sent it', async () => {
    api.listInvitations.mockResolvedValue([flatInvitation, familyInvitation])
    render(<PendingInvitations onJoined={vi.fn()} />)

    expect(await screen.findByText('Student Flat')).toBeInTheDocument()
    expect(invitationItem('Student Flat')).toHaveTextContent('Invited by @alex')
    expect(invitationItem('Family Home')).toHaveTextContent('Invited by @maya')
    expect(within(region()).getAllByRole('listitem')).toHaveLength(2)
  })

  it('explains how to join when there are no invitations', async () => {
    api.listInvitations.mockResolvedValue([])
    render(<PendingInvitations onJoined={vi.fn()} />)

    expect(await screen.findByText('No pending invitations.')).toBeInTheDocument()
    expect(
      screen.getByText(/ask a friend who owns a house to invite you/i),
    ).toBeInTheDocument()
  })

  it('joins the house when an invitation is accepted', async () => {
    const user = userEvent.setup()
    const onJoined = vi.fn()
    const joined = { id: 3, name: 'Student Flat', role: 'member' }
    api.listInvitations.mockResolvedValue([flatInvitation, familyInvitation])
    api.acceptInvitation.mockResolvedValue(joined)
    render(<PendingInvitations onJoined={onJoined} />)

    await screen.findByText('Student Flat')
    await user.click(
      within(invitationItem('Student Flat')).getByRole('button', { name: 'Accept' }),
    )

    expect(api.acceptInvitation).toHaveBeenCalledWith(11)
    await waitFor(() => expect(onJoined).toHaveBeenCalledWith(joined))
    expect(screen.queryByText('Student Flat')).not.toBeInTheDocument()
    expect(screen.getByText('Family Home')).toBeInTheDocument()
  })

  it('removes a declined invitation without joining', async () => {
    const user = userEvent.setup()
    const onJoined = vi.fn()
    api.listInvitations.mockResolvedValue([flatInvitation])
    api.declineInvitation.mockResolvedValue(null)
    render(<PendingInvitations onJoined={onJoined} />)

    await screen.findByText('Student Flat')
    await user.click(
      within(invitationItem('Student Flat')).getByRole('button', { name: 'Decline' }),
    )

    expect(api.declineInvitation).toHaveBeenCalledWith(11)
    expect(await screen.findByText('No pending invitations.')).toBeInTheDocument()
    expect(onJoined).not.toHaveBeenCalled()
  })

  it('locks all responses while one invitation is being answered', async () => {
    const user = userEvent.setup()
    const pending = deferred()
    api.listInvitations.mockResolvedValue([flatInvitation, familyInvitation])
    api.acceptInvitation.mockReturnValue(pending.promise)
    render(<PendingInvitations onJoined={vi.fn()} />)

    await screen.findByText('Student Flat')
    await user.click(
      within(invitationItem('Student Flat')).getByRole('button', { name: 'Accept' }),
    )

    for (const button of within(region()).getAllByRole('button')) {
      expect(button).toBeDisabled()
    }

    pending.resolve({ id: 3, name: 'Student Flat', role: 'member' })
    await waitFor(() =>
      expect(
        within(invitationItem('Family Home')).getByRole('button', { name: 'Accept' }),
      ).toBeEnabled(),
    )
  })

  it('keeps the invitation and shows the error when answering fails', async () => {
    const user = userEvent.setup()
    const onJoined = vi.fn()
    api.listInvitations.mockResolvedValue([flatInvitation])
    api.acceptInvitation.mockRejectedValue(
      new Error('User is already a member of this household'),
    )
    render(<PendingInvitations onJoined={onJoined} />)

    await screen.findByText('Student Flat')
    await user.click(
      within(invitationItem('Student Flat')).getByRole('button', { name: 'Accept' }),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'User is already a member of this household',
    )
    expect(invitationItem('Student Flat')).toBeInTheDocument()
    expect(onJoined).not.toHaveBeenCalled()
  })

  it('shows an error when invitations cannot be loaded', async () => {
    api.listInvitations.mockRejectedValue(new Error(''))
    render(<PendingInvitations onJoined={vi.fn()} />)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not load invitations.',
    )
    expect(screen.queryByText('No pending invitations.')).not.toBeInTheDocument()
  })
})
