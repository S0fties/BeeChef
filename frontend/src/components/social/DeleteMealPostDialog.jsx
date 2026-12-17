import { useEffect } from 'react'
import { LoaderCircle, X } from 'lucide-react'

function DeleteMealPostDialog({ post, deleting, error, onCancel, onConfirm }) {
  useEffect(() => {
    if (deleting) return undefined
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onCancel()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [deleting, onCancel])

  return (
    <div
      className="fixed inset-0 z-30 flex items-end justify-center bg-[#17251c]/40 p-0 pb-[env(safe-area-inset-bottom)] backdrop-blur-[2px] sm:items-center sm:p-5"
      onClick={(event) => {
        if (event.target === event.currentTarget && !deleting) onCancel()
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-meal-title"
        className="w-full max-w-[420px] rounded-t-[28px] bg-white p-5 shadow-2xl sm:rounded-[28px] sm:p-7"
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id="delete-meal-title" className="m-0 text-xl font-bold text-[#253b2d]">
            Delete post?
          </h2>
          <button
            type="button"
            onClick={onCancel}
            disabled={deleting}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#777a72] transition hover:bg-[#f3f4ee] hover:text-[#253b2d] disabled:opacity-50"
            aria-label="Close delete post dialog"
          >
            <X aria-hidden="true" size={18} />
          </button>
        </div>

        <p className="mb-0 mt-3 text-sm leading-6 text-[#5f665c]">
          This will permanently remove your <span className="font-semibold text-[#253b2d]">{post.recipe.title}</span> post and its photos from the feed. Your recipe will not be deleted.
        </p>

        {error && (
          <p
            role="alert"
            className="mb-0 mt-4 rounded-xl bg-[#fff1ed] px-4 py-3 text-sm text-[#a33d2c]"
          >
            {error}
          </p>
        )}

        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={deleting}
            className="h-11 rounded-2xl px-4 text-sm font-semibold text-[#536453] transition hover:bg-[#f3f4ee] disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={deleting}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-2xl bg-[#b83b2a] px-5 text-sm font-semibold text-white transition hover:bg-[#992f21] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {deleting && (
              <LoaderCircle aria-hidden="true" size={16} className="animate-spin" />
            )}
            {deleting ? 'Deleting...' : 'Delete'}
          </button>
        </div>
      </section>
    </div>
  )
}

export default DeleteMealPostDialog
