import { useState } from 'react'
import {
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Flame,
  GitFork,
  Globe,
  Heart,
  Layers,
  Lock,
  Pencil,
  Ruler,
  Trash2,
  X,
} from 'lucide-react'
import { formatTagLabel } from '../../api/recipes.js'

function formatDurationSeconds(sec) {
  if (typeof sec !== 'number' || Number.isNaN(sec) || sec <= 0) return null
  if (sec < 60) return `${sec}s`
  const mins = Math.floor(sec / 60)
  const rem = sec % 60
  return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`
}

function ModularRecipeCard({
  recipe,
  currentUserId = null,
  defaultExpanded = false,
  favoritePending = false,
  forkPending = false,
  onToggleFavorite,
  onFork,
  onUpdate,
  onDelete,
}) {
  const [expanded, setExpanded] = useState(Boolean(defaultExpanded))
  const [editing, setEditing] = useState(false)
  const [editTitle, setEditTitle] = useState(recipe.title || '')
  const [editPublic, setEditPublic] = useState(Boolean(recipe.is_public))
  const [saving, setSaving] = useState(false)

  const isOwner = currentUserId !== null && recipe.user_id === currentUserId
  const blocks = Array.isArray(recipe.blocks) ? recipe.blocks : []
  const tags = Array.isArray(recipe.tags) ? recipe.tags : []

  const handleSaveEdit = async (event) => {
    event.preventDefault()
    if (!onUpdate || !editTitle.trim()) return
    setSaving(true)
    try {
      await onUpdate(recipe.meal_id, {
        title: editTitle.trim(),
        is_public: editPublic,
      })
      setEditing(false)
    } finally {
      setSaving(false)
    }
  }

  return (
    <article
      data-testid={`modular-recipe-card-${recipe.meal_id}`}
      className="overflow-hidden rounded-2xl border border-[#e4e8de] bg-white shadow-2xs transition-shadow hover:shadow-sm"
    >
      <div className="p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="mb-2 flex flex-wrap items-center gap-2 text-[11px] font-semibold">
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 ${
                  recipe.is_public
                    ? 'border-[#cfe0c9] bg-[#e7f4ea] text-[#266838]'
                    : 'border-[#e2e8dc] bg-[#f7f9f4] text-[#5d6659]'
                }`}
              >
                {recipe.is_public ? (
                  <>
                    <Globe className="h-3 w-3" aria-hidden="true" />
                    Public
                  </>
                ) : (
                  <>
                    <Lock className="h-3 w-3" aria-hidden="true" />
                    Private
                  </>
                )}
              </span>

              {recipe.total_prep_minutes && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#e2e8dc] bg-[#f7f9f4] px-2.5 py-0.5 text-[#2e4433]">
                  <Clock className="h-3 w-3 text-[#5f7a61]" aria-hidden="true" />
                  {recipe.total_prep_minutes} min
                </span>
              )}

              <span className="inline-flex items-center gap-1 rounded-full border border-[#e2e8dc] bg-[#f7f9f4] px-2.5 py-0.5 text-[#2e4433]">
                <Layers className="h-3 w-3 text-[#5f7a61]" aria-hidden="true" />
                {blocks.length} {blocks.length === 1 ? 'block' : 'blocks'}
              </span>
            </div>

            {editing ? (
              <form onSubmit={handleSaveEdit} className="space-y-2.5">
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  aria-label="Edit recipe title"
                  className="w-full rounded-xl border border-[#cfd8c6] bg-[#fbfaf6] px-3 py-2 text-sm font-semibold text-[#253b2d] focus:border-[#36583b] focus:outline-none"
                />
                <label className="inline-flex items-center gap-2 text-xs font-medium text-[#4f5d50]">
                  <input
                    type="checkbox"
                    checked={editPublic}
                    onChange={(e) => setEditPublic(e.target.checked)}
                    className="h-4 w-4 accent-[#36583b]"
                  />
                  Share publicly so others can fork
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={saving || !editTitle.trim()}
                    className="inline-flex items-center gap-1 rounded-xl bg-[#36583b] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#2a462e] disabled:opacity-60"
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    {saving ? 'Saving...' : 'Save'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(false)
                      setEditTitle(recipe.title || '')
                      setEditPublic(Boolean(recipe.is_public))
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#d8dfd2] bg-white px-3 py-1.5 text-xs font-semibold text-[#4f5d50] hover:bg-[#f2f4ee]"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <h3 className="m-0 text-base font-bold text-[#253b2d]">{recipe.title}</h3>
            )}

            {tags.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-[#cfe0c9] bg-[#edf2e8] px-2.5 py-0.5 text-[11px] font-semibold text-[#36583b]"
                  >
                    {formatTagLabel(tag)}
                  </span>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[#d8dfd2] bg-white px-3 py-1.5 text-xs font-semibold text-[#36583b] transition-colors hover:bg-[#edf2e8]"
          >
            <span>{expanded ? 'Hide blocks' : 'Inspect blocks'}</span>
            {expanded ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>

        {expanded && (
          <div className="mt-4 space-y-3 border-t border-[#eef1ea] pt-4">
            {blocks.map((block) => {
              const steps = Array.isArray(block.steps) ? block.steps : []
              return (
                <div
                  key={block.block_id}
                  className={`rounded-xl border p-3.5 ${
                    block.is_assembly
                      ? 'border-[#cfe0c9] bg-[#f4f8f1]'
                      : 'border-[#e6ebe1] bg-[#fbfaf6]'
                  }`}
                >
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] font-semibold text-[#697065]">
                        #{block.block_id}
                      </span>
                      <h4 className="m-0 text-sm font-bold text-[#253b2d]">
                        {block.title}
                      </h4>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                        block.is_assembly
                          ? 'bg-[#36583b] text-white'
                          : 'border border-[#d8dfd2] bg-white text-[#4f5d50]'
                      }`}
                    >
                      {block.is_assembly ? 'Assembly Block' : 'Prep Block'}
                    </span>
                  </div>

                  <ol className="m-0 list-none space-y-2 p-0">
                    {steps.map((step) => {
                      const params = step.parameters || {}
                      const durationLabel = formatDurationSeconds(params.duration_sec)
                      const targetIngredients = Array.isArray(step.target_ingredients)
                        ? step.target_ingredients
                        : []
                      const targetBlocks = Array.isArray(params.target_block_ids)
                        ? params.target_block_ids
                        : []

                      return (
                        <li
                          key={`${block.block_id}-${step.step_order}`}
                          className="flex items-start gap-2.5 rounded-xl border border-[#e6ebe1] bg-white p-2.5"
                        >
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#36583b] text-xs font-bold text-white">
                            {step.step_order}
                          </span>
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                              <span className="rounded-md bg-[#edf2e8] px-2 py-0.5 font-bold uppercase tracking-wide text-[#253b2d]">
                                {String(step.action || '').replaceAll('_', ' ')}
                              </span>

                              {params.thickness_cm != null && (
                                <span className="inline-flex items-center gap-1 rounded-md border border-[#e2e8dc] bg-[#fbfaf6] px-2 py-0.5 font-medium text-[#4f5d50]">
                                  <Ruler className="h-3 w-3" aria-hidden="true" />
                                  {params.thickness_cm} cm
                                </span>
                              )}

                              {durationLabel && (
                                <span className="inline-flex items-center gap-1 rounded-md border border-[#e2e8dc] bg-[#fbfaf6] px-2 py-0.5 font-medium text-[#4f5d50]">
                                  <Clock className="h-3 w-3" aria-hidden="true" />
                                  {durationLabel}
                                </span>
                              )}

                              {params.heat_level && (
                                <span className="inline-flex items-center gap-1 rounded-md border border-[#ecd9a8] bg-[#fdf1d8] px-2 py-0.5 font-medium text-[#8a5a00]">
                                  <Flame className="h-3 w-3" aria-hidden="true" />
                                  {params.heat_level}
                                </span>
                              )}

                              {targetBlocks.length > 0 && (
                                <span className="rounded-md border border-[#cfe0c9] bg-[#e7f4ea] px-2 py-0.5 font-semibold text-[#266838]">
                                  Uses: {targetBlocks.join(', ')}
                                </span>
                              )}
                            </div>

                            <p className="m-0 text-sm leading-relaxed text-[#2e4433]">
                              {step.instruction_text}
                            </p>

                            {targetIngredients.length > 0 && (
                              <div className="flex flex-wrap gap-1">
                                {targetIngredients.map((ing) => (
                                  <span
                                    key={ing}
                                    className="rounded-full bg-[#f4f7ef] px-2 py-0.5 text-[11px] font-medium text-[#4f5d50]"
                                  >
                                    {ing}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </li>
                      )
                    })}
                  </ol>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#eef1ea] bg-[#fbfaf6] px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {onFork && (recipe.is_public || isOwner) && (
            <button
              type="button"
              disabled={forkPending}
              onClick={() => onFork(recipe)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#d8dfd2] bg-white px-3 py-1.5 text-xs font-semibold text-[#36583b] transition-colors hover:bg-[#edf2e8] disabled:opacity-60"
            >
              <GitFork className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{forkPending ? 'Forking...' : 'Fork recipe'}</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {onToggleFavorite && (
            <button
              type="button"
              disabled={favoritePending}
              aria-pressed={Boolean(recipe.is_favorite)}
              onClick={() => onToggleFavorite(recipe)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-60 ${
                recipe.is_favorite
                  ? 'border-[#f5c2c0] bg-[#fdf2f2] text-[#b42318] hover:bg-[#fdecea]'
                  : 'border-[#d8dfd2] bg-white text-[#4f5d50] hover:bg-[#f2f4ee]'
              }`}
            >
              <Heart
                className={`h-3.5 w-3.5 ${recipe.is_favorite ? 'fill-current' : ''}`}
                aria-hidden="true"
              />
              <span>{recipe.is_favorite ? 'Favorited' : 'Favorite'}</span>
            </button>
          )}

          {isOwner && onUpdate && !editing && (
            <button
              type="button"
              onClick={() => {
                setEditTitle(recipe.title || '')
                setEditPublic(Boolean(recipe.is_public))
                setEditing(true)
              }}
              className="inline-flex items-center gap-1 rounded-xl border border-[#d8dfd2] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#4f5d50] hover:bg-[#edf2e8] hover:text-[#253b2d]"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Edit</span>
            </button>
          )}

          {isOwner && onDelete && (
            <button
              type="button"
              onClick={() => onDelete(recipe)}
              className="inline-flex items-center gap-1 rounded-xl border border-[#f5c2c0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#b42318] hover:bg-[#fdf2f2]"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Delete</span>
            </button>
          )}
        </div>
      </div>
    </article>
  )
}

export default ModularRecipeCard
