import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { COMMON_UNITS } from '../../api/inventory.js'

// Small pieces shown under a RecipeCard during review:
// - RecipeEditor: edit the title and ingredient amounts before approving (UC review A1)
// - DeductionSummary: what an approval took out of the inventory

const fieldClass =
  'rounded-lg border border-[#d8dfd2] bg-[#fafbf8] px-2 py-1 text-sm text-[#253b2d] focus:border-[#36583b] focus:outline-none'
const buttonBase =
  'inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50'

export function RecipeEditor({ recipe, onSave, onCancel }) {
  const [title, setTitle] = useState(recipe.title || '')
  const [lines, setLines] = useState(() => recipe.ingredients ?? [])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const editLine = (index, patch) =>
    setLines((prev) => prev.map((line, i) => (i === index ? { ...line, ...patch } : line)))
  const removeLine = (index) => setLines((prev) => prev.filter((_, i) => i !== index))

  const handleSave = async () => {
    if (!title.trim()) {
      setError('The recipe needs a title.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await onSave({
        title: title.trim(),
        ingredients: lines.map((line) => ({
          ...line,
          quantity: line.quantity === '' || line.quantity == null ? null : Number(line.quantity),
          unit: line.unit || null,
        })),
      })
    } catch (err) {
      setError(err?.message || 'Could not save the recipe. Nothing was changed.')
      setSaving(false)
    }
  }

  return (
    <section
      aria-label={`Edit ${recipe.title}`}
      className="rounded-2xl border border-[#e6ebe1] bg-white p-4"
    >
      <h3 className="m-0 text-sm font-bold text-[#253b2d]">Edit before cooking</h3>

      {error && (
        <p role="alert" className="m-0 mt-3 rounded-xl bg-[#fdf2f2] px-3 py-2 text-sm text-[#b42318]">
          {error}
        </p>
      )}

      <label className="mt-3 block text-xs font-semibold text-[#5d6659]">
        Title
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className={`${fieldClass} mt-1 w-full`}
        />
      </label>

      <ul className="m-0 mt-3 list-none space-y-2 p-0">
        {lines.map((line, index) => (
          <li key={`${line.item_id ?? 'staple'}-${index}`} className="flex flex-wrap items-center gap-2 text-sm">
            <span className="min-w-0 flex-1 font-medium text-[#253b2d]">
              {line.name}
              {line.missing ? (
                <span className="ml-1 text-xs font-normal text-[#a52a2a]">(missing, to buy)</span>
              ) : (
                line.item_id == null && (
                  <span className="ml-1 text-xs font-normal text-[#697065]">(pantry staple)</span>
                )
              )}
            </span>
            <input
              type="number"
              min="0"
              step="any"
              aria-label={`Quantity of ${line.name}`}
              value={line.quantity ?? ''}
              onChange={(e) => editLine(index, { quantity: e.target.value })}
              className={`${fieldClass} w-24`}
            />
            <select
              aria-label={`Unit of ${line.name}`}
              value={line.unit ?? ''}
              onChange={(e) => editLine(index, { unit: e.target.value })}
              className={fieldClass}
            >
              <option value="">unit</option>
              {COMMON_UNITS.map((unit) => (
                <option key={unit} value={unit}>
                  {unit}
                </option>
              ))}
            </select>
            <button
              type="button"
              aria-label={`Remove ${line.name}`}
              onClick={() => removeLine(index)}
              className="rounded-lg p-1 text-[#7a8075] hover:bg-[#f2f5ee]"
            >
              <Trash2 size={16} />
            </button>
          </li>
        ))}
      </ul>

      <div className="mt-4 flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className={`${buttonBase} border border-[#d8dfd2] bg-white text-[#36583b] hover:bg-[#f2f5ee]`}
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className={`${buttonBase} bg-[#36583b] text-white hover:bg-[#2a462e]`}
        >
          {saving ? 'Saving…' : 'Save changes'}
        </button>
      </div>
    </section>
  )
}

const DEDUCTION_TEXT = {
  deducted: (d) =>
    d.remaining === 0
      ? `−${d.deducted} ${d.unit ?? ''} (used up, removed from inventory)`
      : `−${d.deducted} ${d.unit ?? ''} (left: ${d.remaining ?? '—'})`,
  partial: (d) =>
    `only ${d.deducted} ${d.unit ?? ''} was in stock (used up, removed from inventory)`,
  not_in_inventory: () => 'not in your inventory',
  availability_only: () => 'tracked as available only, unchanged',
  untracked: () => 'pantry staple, not tracked',
  missing: () => 'bought separately, not in storage',
}

export function DeductionSummary({ result }) {
  if (!result) return null
  return (
    <div role="status" className="rounded-2xl border border-[#dce4d5] bg-[#f4f7f0] px-4 py-3 text-sm text-[#253b2d]">
      <p className="m-0 font-semibold">
        {result.already_processed
          ? 'This meal was already cooked. Nothing was deducted again.'
          : 'Cooked! Your inventory was updated:'}
      </p>
      {result.deductions?.length > 0 && (
        <ul className="m-0 mt-1 list-disc pl-5">
          {result.deductions.map((d, i) => (
            <li key={`${d.item_id ?? 'staple'}-${i}`}>
              {d.name}: {(DEDUCTION_TEXT[d.status] ?? DEDUCTION_TEXT.untracked)(d)}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
