import { LoaderCircle, Trash2 } from 'lucide-react'

const buttonClass =
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50'
const secondaryButtonClass = `${buttonClass} border border-[#dfe3d8] bg-white text-[#36583b] hover:bg-[#f4f6f1]`

function ClearListDialog({ unboughtCount, onCancel, onConfirm, saving }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#16231b]/45 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onCancel()
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="clear-list-title"
        aria-describedby="clear-list-description"
        className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl sm:p-6"
      >
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#fff1ed] text-[#a33d2c]">
          <Trash2 size={20} aria-hidden="true" />
        </div>
        <h2 id="clear-list-title" className="mb-1 mt-4 text-lg font-bold text-[#253b2d]">
          Clear shopping list?
        </h2>
        <p id="clear-list-description" className="m-0 text-sm leading-6 text-[#697065]">
          You still have {unboughtCount} unbought item{unboughtCount === 1 ? '' : 's'} on this list.
          Clearing will remove all items without saving them to history.
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            className={secondaryButtonClass}
            disabled={saving}
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            type="button"
            className={`${buttonClass} bg-[#a33d2c] text-white hover:bg-[#873225]`}
            disabled={saving}
            onClick={onConfirm}
          >
            {saving ? (
              <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />
            ) : (
              <Trash2 size={16} aria-hidden="true" />
            )}
            Clear list
          </button>
        </div>
      </div>
    </div>
  )
}

export default ClearListDialog
