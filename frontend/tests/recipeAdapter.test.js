import { describe, expect, it } from 'vitest'
import { approvalStatusOf, toRecipeCardData } from '../src/utils/recipeAdapter.js'

const base = {
  meal_id: 'm1',
  title: 'Menemen',
  total_prep_minutes: 25,
  servings: 3,
  tags: ['vegetarian', 'gluten_free'],
  status: 'suggested',
  ingredients: [
    { item_id: 5, name: 'Eggs', quantity: 3, unit: 'piece', missing: false },
    { item_id: null, name: 'Salt', quantity: null, unit: null, missing: false },
    { item_id: null, name: 'Green pepper', quantity: 2, unit: 'piece', missing: true },
  ],
  required_appliances: ['Oven'],
  missing_appliances: ['Air fryer'],
  blocks: [
    {
      block_id: 'veg',
      title: 'Vegetables',
      is_assembly: false,
      steps: [
        { step_order: 1, action: 'chop', instruction_text: 'Chop the peppers.', parameters: {} },
        {
          step_order: 2,
          action: 'saute',
          instruction_text: 'Fry them.',
          parameters: { duration_sec: 300 },
        },
      ],
    },
    {
      block_id: 'eggs',
      title: 'Eggs',
      is_assembly: true,
      steps: [
        { step_order: 1, action: 'stir', instruction_text: 'Stir in the eggs.', parameters: {} },
      ],
    },
  ],
}

describe('toRecipeCardData', () => {
  it('maps the API recipe to the card fields', () => {
    const card = toRecipeCardData(base)

    expect(card).toMatchObject({
      id: 'm1',
      title: 'Menemen',
      total_time_minutes: 25,
      servings: 3,
      tags: ['Vegetarian', 'Gluten Free'],
    })
  })

  it('marks ingredients as in stock, pantry staples or missing while undecided', () => {
    const [eggs, salt, pepper] = toRecipeCardData(base).ingredients

    expect(eggs).toMatchObject({ name: 'Eggs', quantity: 3, unit: 'piece', is_available: true })
    expect(salt).toMatchObject({ unit: 'to taste', notes: 'Pantry staple' })
    expect(salt).not.toHaveProperty('is_available')
    expect(pepper).toMatchObject({ is_available: false, notes: 'Not in your storage: buy it first' })
  })

  it('does not infer stock availability for personal recipes', () => {
    const [tracked, untracked] = toRecipeCardData({
      ...base,
      is_personal: true,
    }).ingredients

    expect(tracked).not.toHaveProperty('is_available')
    expect(tracked).not.toHaveProperty('notes', 'Pantry staple')
    expect(untracked).not.toHaveProperty('is_available')
    expect(untracked).not.toHaveProperty('notes', 'Pantry staple')
  })

  it('labels personal recipes as personal instead of AI suggestions', () => {
    const card = toRecipeCardData({ ...base, is_personal: true })

    expect(card.is_ai_generated).toBe(false)
    expect(card.source_type).toBe('personal')
    expect(card.source_label).toBe('Personal Recipe')
  })

  it('shows appliances the household lacks as missing', () => {
    const appliances = toRecipeCardData(base).appliances

    expect(appliances).toEqual([
      { name: 'Oven', is_available: true },
      { name: 'Air fryer', is_available: false },
    ])
  })

  it('does not repeat a missing appliance that is also listed as required', () => {
    const recipe = { ...base, required_appliances: ['Oven'], missing_appliances: ['oven'] }

    expect(toRecipeCardData(recipe).appliances).toEqual([{ name: 'Oven', is_available: false }])
  })

  it('stops claiming stock once the recipe is decided', () => {
    const card = toRecipeCardData({ ...base, status: 'approved' })

    expect(card.ingredients[0]).not.toHaveProperty('is_available')
    expect(card.appliances[0]).toEqual({ name: 'Oven' })
  })

  it('flattens the blocks into steps and labels each block once', () => {
    const steps = toRecipeCardData(base).steps

    expect(steps.map((step) => step.title)).toEqual(['Vegetables', null, 'Eggs (final)'])
    expect(steps[1]).toMatchObject({ instruction: 'Fry them.', duration_minutes: 5 })
  })

  it('leaves servings out when the recipe has none', () => {
    expect(toRecipeCardData({ ...base, servings: null })).not.toHaveProperty('servings')
  })
})

describe('approvalStatusOf', () => {
  it('turns the review status into the card state', () => {
    expect(approvalStatusOf({ status: 'approved' })).toBe('approved')
    expect(approvalStatusOf({ status: 'rejected' })).toBe('rejected')
    expect(approvalStatusOf({ status: 'suggested' })).toBe('idle')
  })
})
