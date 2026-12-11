import { describe, expect, it } from 'vitest'
import { toSharedRecipeCardData } from '../src/utils/sharedRecipeCard'

// A recipe as the posts API returns it: only the shareable fields.
const sharedRecipe = {
  meal_id: 'recipe-1',
  title: 'Tomato pasta',
  total_prep_minutes: 25,
  servings: 2,
  tags: ['quick'],
  ingredients: [{ name: 'tomato', quantity: 3, unit: 'piece' }],
  required_appliances: ['stove'],
  blocks: [
    {
      block_id: 'sauce',
      title: 'Tomato sauce',
      is_assembly: false,
      steps: [
        {
          step_order: 1,
          action: 'simmer',
          target_ingredients: ['tomato'],
          parameters: { duration_sec: 600 },
          instruction_text: 'Simmer the tomatoes for 10 minutes.',
        },
      ],
    },
  ],
}

describe('toSharedRecipeCardData', () => {
  it('builds RecipeCard data from a shared recipe', () => {
    const card = toSharedRecipeCardData(sharedRecipe)

    expect(card).toMatchObject({
      id: 'recipe-1',
      title: 'Tomato pasta',
      total_time_minutes: 25,
      servings: 2,
    })
    expect(card.steps[0].instruction).toBe('Simmer the tomatoes for 10 minutes.')
  })

  it("drops stock notes that describe the author's kitchen", () => {
    const card = toSharedRecipeCardData(sharedRecipe)

    expect(card.ingredients).toEqual([{ name: 'tomato', quantity: 3, unit: 'piece' }])
    expect(card.appliances).toEqual([{ name: 'stove' }])
  })

  it('uses the given photo as the card cover', () => {
    expect(toSharedRecipeCardData(sharedRecipe, 'blob:cover').image_url).toBe('blob:cover')
    expect(toSharedRecipeCardData(sharedRecipe, null)).not.toHaveProperty('image_url')
  })
})
