import { Plus } from 'lucide-react'

// The "What did you cook today?" row that opens the share form.
function ShareMealPrompt({ onShare }) {
  return (
    <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-[#e4e8de] bg-white px-4 py-3">
      <p className="m-0 text-sm text-[#74796e]">What did you cook today?</p>
      <button
        type="button"
        onClick={onShare}
        className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[#36583b] px-4 text-sm font-semibold text-white transition hover:bg-[#29472f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#36583b]"
      >
        <Plus aria-hidden="true" size={17} />
        Share a meal
      </button>
    </div>
  )
}

export default ShareMealPrompt
