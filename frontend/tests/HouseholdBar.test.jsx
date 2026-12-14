import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import HouseholdBar from '../src/components/house/HouseholdBar.jsx'

vi.mock('framer-motion', async () => import('./helpers/mockFramerMotion.jsx'))

const alexsKitchen = { id: 1, name: "Alex's kitchen", role: 'owner' }
const familyKitchen = { id: 2, name: 'Family kitchen', role: 'owner' }
const weekendFlat = { id: 3, name: 'Weekend apartment', role: 'member' }
const households = [alexsKitchen, familyKitchen, weekendFlat]

function renderBar(props = {}) {
  const onSelect = vi.fn()
  const view = render(
    <MemoryRouter>
      <HouseholdBar
        households={households}
        activeHousehold={alexsKitchen}
        onSelect={onSelect}
        {...props}
      />
    </MemoryRouter>,
  )
  return { onSelect, ...view }
}

const selectorButton = () => screen.getByRole('button', { name: 'Choose household' })
const householdList = () => screen.getByRole('listbox', { name: 'Households' })

describe('HouseholdBar selector', () => {
  it('shows the active household on a collapsed selector', () => {
    renderBar()

    expect(selectorButton()).toHaveTextContent("Alex's kitchen")
    expect(selectorButton()).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('renders nothing when there is no active household', () => {
    const { container } = renderBar({ activeHousehold: null })

    expect(container).toBeEmptyDOMElement()
  })

  it('opens a panel listing the households with roles and marks the current one', async () => {
    const user = userEvent.setup()
    renderBar()

    await user.click(selectorButton())

    const panel = screen.getByRole('dialog', { name: 'Choose household' })
    expect(selectorButton()).toHaveAttribute('aria-expanded', 'true')
    expect(within(panel).getByText('Your houses')).toBeInTheDocument()
    expect(within(panel).getByText("Current: Alex's kitchen")).toBeInTheDocument()
    const options = within(householdList()).getAllByRole('option')
    expect(options).toHaveLength(3)
    expect(options[0]).toHaveAccessibleName(/Alex's kitchen/)
    expect(options[0]).toHaveAttribute('aria-selected', 'true')
    expect(options[0]).toHaveTextContent('Admin')
    expect(options[2]).toHaveTextContent('Weekend apartment')
    expect(options[2]).toHaveTextContent('Member')
    expect(options[2]).toHaveAttribute('aria-selected', 'false')
  })

  it('moves focus to the current household when the panel opens', async () => {
    const user = userEvent.setup()
    renderBar()

    await user.click(selectorButton())

    expect(within(householdList()).getAllByRole('option')[0]).toHaveFocus()
  })

  it('switches household and closes the panel', async () => {
    const user = userEvent.setup()
    const { onSelect } = renderBar()

    await user.click(selectorButton())
    await user.click(within(householdList()).getByRole('option', { name: /Weekend apartment/ }))

    expect(onSelect).toHaveBeenCalledWith(3)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('selects with the keyboard', async () => {
    const user = userEvent.setup()
    const { onSelect } = renderBar()

    await user.click(selectorButton())
    within(householdList()).getByRole('option', { name: /Family kitchen/ }).focus()
    await user.keyboard('{Enter}')

    expect(onSelect).toHaveBeenCalledWith(2)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('just closes the panel when the current household is picked again', async () => {
    const user = userEvent.setup()
    const { onSelect } = renderBar()

    await user.click(selectorButton())
    await user.click(within(householdList()).getByRole('option', { name: /Alex's kitchen/ }))

    expect(onSelect).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('closes the panel with Escape or a click on the blurred backdrop', async () => {
    const user = userEvent.setup()
    renderBar()

    await user.click(selectorButton())
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await user.click(selectorButton())
    await user.click(screen.getByTestId('grow-panel-backdrop'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
  
  it('can hide the management link, for use on the management page itself', async () => {
    const user = userEvent.setup()
    renderBar({ showManageLink: false })

    await user.click(selectorButton())

    expect(screen.queryByRole('link', { name: 'Create new house' })).not.toBeInTheDocument()
  })

  it('locks the selector while disabled', async () => {
    const user = userEvent.setup()
    renderBar({ disabled: true })

    expect(selectorButton()).toBeDisabled()
    await user.click(selectorButton())

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('works the same in the inline variant used on the My Houses page', async () => {
    const user = userEvent.setup()
    const { onSelect } = renderBar({ variant: 'inline' })

    await user.click(selectorButton())
    await user.click(within(householdList()).getByRole('option', { name: /Family kitchen/ }))

    expect(onSelect).toHaveBeenCalledWith(2)
  })

  it('no longer offers edit or delete, even to admins', () => {
    renderBar()

    expect(screen.queryByRole('button', { name: 'Edit household' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete household' })).not.toBeInTheDocument()
  })
})