import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { DeductionSummary, RecipeEditor } from '../src/components/recipes/RecipeReviewExtras.jsx'

const recipe = {
  meal_id: 'm1',
  title: 'Pancakes',
  ingredients: [
    { item_id: 1, name: 'Eggs', quantity: 2, unit: 'piece', missing: false },
    { item_id: 2, name: 'Flour', quantity: 200, unit: 'g', missing: false },
    { item_id: null, name: 'Salt', quantity: null, unit: null, missing: false },
  ],
}

describe('RecipeEditor (edit before approving)', () => {
  it('saves the edited title and amounts, without removed lines', async () => {
    const user = userEvent.setup()
    const onSave = vi.fn().mockResolvedValue(undefined)
    render(<RecipeEditor recipe={recipe} onSave={onSave} onCancel={vi.fn()} />)

    await user.clear(screen.getByLabelText('Title'))
    await user.type(screen.getByLabelText('Title'), 'Fluffy Pancakes')
    await user.clear(screen.getByLabelText('Quantity of Eggs'))
    await user.type(screen.getByLabelText('Quantity of Eggs'), '3')
    await user.selectOptions(screen.getByLabelText('Unit of Flour'), 'kg')
    await user.clear(screen.getByLabelText('Quantity of Flour'))
    await user.type(screen.getByLabelText('Quantity of Flour'), '0.25')
    await user.click(screen.getByRole('button', { name: 'Remove Salt' }))
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(onSave).toHaveBeenCalledWith({
      title: 'Fluffy Pancakes',
      ingredients: [
        { item_id: 1, name: 'Eggs', quantity: 3, unit: 'piece', missing: false },
        { item_id: 2, name: 'Flour', quantity: 0.25, unit: 'kg', missing: false },
      ],
    })
  })

  it('needs a title', async () => {
    const user = userEvent.setup()
    const onSave = vi.fn()
    render(<RecipeEditor recipe={recipe} onSave={onSave} onCancel={vi.fn()} />)

    await user.clear(screen.getByLabelText('Title'))
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(screen.getByRole('alert')).toHaveTextContent('The recipe needs a title.')
    expect(onSave).not.toHaveBeenCalled()
  })

  it('shows the error when saving fails', async () => {
    const user = userEvent.setup()
    const onSave = vi.fn().mockRejectedValue(new Error('This recipe has already been decided.'))
    render(<RecipeEditor recipe={recipe} onSave={onSave} onCancel={vi.fn()} />)

    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('already been decided')
  })
})

describe('DeductionSummary', () => {
  const line = (name, status, extra = {}) => ({
    item_id: 1, name, requested: 2, unit: 'piece', deducted: 2, remaining: 4, status, ...extra,
  })

  it('renders nothing without a result', () => {
    const { container } = render(<DeductionSummary result={null} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('explains what happened to each ingredient', () => {
    render(
      <DeductionSummary
        result={{
          already_processed: false,
          deductions: [
            line('Eggs', 'deducted'),
            line('Milk', 'deducted', { unit: 'ml', remaining: 0 }),
            line('Butter', 'partial', { unit: 'g' }),
            line('Salt', 'availability_only'),
            line('Water', 'untracked'),
            line('Basil', 'missing'),
          ],
        }}
      />,
    )

    expect(screen.getByText('Cooked! Your inventory was updated:')).toBeInTheDocument()
    expect(screen.getByText(/Eggs: −2 piece \(left: 4\)/)).toBeInTheDocument()
    expect(screen.getByText(/Milk: −2 ml \(used up, removed from inventory\)/)).toBeInTheDocument()
    expect(screen.getByText(/Butter: only 2 g was in stock/)).toBeInTheDocument()
    expect(screen.getByText(/Salt: tracked as available only/)).toBeInTheDocument()
    expect(screen.getByText(/Water: pantry staple/)).toBeInTheDocument()
    expect(screen.getByText(/Basil: bought separately/)).toBeInTheDocument()
  })

  it('says when an approval was already processed', () => {
    render(<DeductionSummary result={{ already_processed: true, deductions: [] }} />)

    expect(
      screen.getByText('This meal was already cooked. Nothing was deducted again.'),
    ).toBeInTheDocument()
  })
})
