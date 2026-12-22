import { useEffect, useRef, useState } from 'react'
import { LoaderCircle, MessageCircle, SendHorizontal, X } from 'lucide-react'
import CommentItem from './CommentItem.jsx'
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock'
import { useComments } from '../../hooks/useComments'

// Same limit as the backend.
const COMMENT_MAX = 300
// The counter only shows up when the limit gets close.
const SHOW_COUNTER_FROM = 250

function CommentsSheet({ postId, onCountChange, onClose }) {
  const {
    comments,
    loading,
    loadError,
    retry,
    hasOlder,
    loadingOlder,
    loadOlder,
    sending,
    deletingId,
    error,
    add,
    remove,
  } = useComments(postId, onCountChange)
  const [text, setText] = useState('')
  const listRef = useRef(null)
  const closeRef = useRef(null)
  const body = text.trim()

  useBodyScrollLock(true)

  // The close button gets the focus, not the text box: on a phone that would
  // open the keyboard over the comments.
  useEffect(() => {
    const opener = document.activeElement
    closeRef.current?.focus({ preventScroll: true })
    return () => opener?.focus?.({ preventScroll: true })
  }, [])

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!body) return
    const saved = await add(body)
    if (!saved) return
    setText('')
    // The new comment is at the top.
    if (listRef.current) listRef.current.scrollTop = 0
  }

  const handleInputKeyDown = (event) => {
    // While an input method is composing, Enter only confirms the word.
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
    event.preventDefault()
    event.currentTarget.form.requestSubmit()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#17251c]/40 backdrop-blur-[2px] sm:items-center sm:p-5"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="comments-title"
        className="flex h-[min(80dvh,680px)] w-full max-w-[520px] flex-col overflow-hidden rounded-t-[28px] bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl sm:rounded-[28px] sm:pb-0"
      >
        <header className="flex items-center justify-between border-b border-[#eeece4] py-2 pl-5 pr-3">
          <h2 id="comments-title" className="m-0 text-lg font-bold text-[#253b2d]">
            Comments
          </h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close comments"
            className="flex h-11 w-11 items-center justify-center rounded-full text-[#697065] transition hover:bg-[#f2f4ee] hover:text-[#253b2d] focus-visible:outline-2 focus-visible:outline-[#36583b]"
          >
            <X aria-hidden="true" size={20} />
          </button>
        </header>

        <div ref={listRef} className="flex-1 overflow-y-auto overscroll-contain px-5 py-2">
          {loading && (
            <div className="flex justify-center py-10 text-[#52704d]">
              <LoaderCircle aria-label="Loading comments" size={22} className="animate-spin" />
            </div>
          )}

          {loadError && (
            <div className="py-8 text-center">
              <p
                role="alert"
                className="m-0 rounded-xl bg-[#fff1ed] px-4 py-3 text-sm text-[#a33d2c]"
              >
                {loadError}
              </p>
              <button
                type="button"
                onClick={retry}
                className="mt-3 h-10 rounded-xl border border-[#d8dfd2] bg-white px-4 text-sm font-semibold text-[#36583b] transition-colors hover:bg-[#edf2e8]"
              >
                Try again
              </button>
            </div>
          )}

          {!loading && !loadError && comments.length === 0 && (
            <div className="flex flex-col items-center py-12 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#edf2e8] text-[#456346]">
                <MessageCircle aria-hidden="true" size={22} />
              </div>
              <p className="m-0 mt-3 text-sm font-semibold text-[#2e4433]">No comments yet</p>
              <p className="m-0 mt-1 text-sm text-[#777a72]">Be the first to say something.</p>
            </div>
          )}

          {comments.length > 0 && (
            <ul className="m-0 list-none divide-y divide-[#f0f1ea] p-0">
              {comments.map((comment) => (
                <CommentItem
                  key={comment.id}
                  comment={comment}
                  deleting={deletingId === comment.id}
                  onDelete={remove}
                />
              ))}
            </ul>
          )}

          {hasOlder && (
            <div className="flex justify-center py-3">
              <button
                type="button"
                onClick={loadOlder}
                disabled={loadingOlder}
                className="flex h-10 items-center gap-2 rounded-xl border border-[#d8dfd2] bg-white px-4 text-sm font-semibold text-[#36583b] transition-colors hover:bg-[#edf2e8] disabled:cursor-wait disabled:opacity-60"
              >
                {loadingOlder && (
                  <LoaderCircle aria-hidden="true" size={15} className="animate-spin" />
                )}
                Show older comments
              </button>
            </div>
          )}
        </div>

        <form onSubmit={handleSubmit} className="border-t border-[#eeece4] px-4 py-3">
          {error && (
            <p
              role="alert"
              className="m-0 mb-2 rounded-xl bg-[#fff1ed] px-3 py-2 text-sm text-[#a33d2c]"
            >
              {error}
            </p>
          )}
          <div className="flex items-end gap-2">
            {/* 16px text: iPhones zoom the page in on smaller inputs. */}
            <textarea
              value={text}
              onChange={(event) => setText(event.target.value)}
              onKeyDown={handleInputKeyDown}
              maxLength={COMMENT_MAX}
              rows={1}
              enterKeyHint="send"
              aria-label="Add a comment"
              placeholder="Add a comment"
              className="field-sizing-content max-h-28 min-h-11 flex-1 resize-none rounded-2xl border border-[#dfe3d8] bg-[#fbfcf9] px-3 py-2.5 text-base leading-snug text-[#253b2d] outline-none placeholder:text-[#a0a49a] focus:border-[#6d8a64] focus:ring-2 focus:ring-[#dce7d4]"
            />
            <button
              type="submit"
              disabled={!body || sending}
              aria-label="Send comment"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#36583b] text-white transition hover:bg-[#29472f] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {sending ? (
                <LoaderCircle aria-hidden="true" size={18} className="animate-spin" />
              ) : (
                <SendHorizontal aria-hidden="true" size={18} />
              )}
            </button>
          </div>
          {text.length >= SHOW_COUNTER_FROM && (
            <p className="m-0 mt-1 text-right text-xs text-[#8b9086]">
              {text.length}/{COMMENT_MAX}
            </p>
          )}
        </form>
      </section>
    </div>
  )
}

export default CommentsSheet
