import { useCallback, useRef, useState } from 'react'
import { api } from '../services/api'
import { EMPTY_REACTIONS, nextReactions } from '../utils/reactions'

/**
 * Likes and dislikes with an optimistic update.
 *
 * The new counts are shown straight away through applyReactions(postId,
 * reactions), then replaced by the server's answer, which may include other
 * people's reactions. If saving fails the old counts come back and the post
 * is reported in failedPostId. While a post is saving, further clicks on it
 * are ignored, so a double click sends one request.
 */
export function usePostReactions(applyReactions) {
  // A ref is updated at once; state alone would let a quick second click
  // through before the next render.
  const saving = useRef(new Set())
  const [pendingIds, setPendingIds] = useState(() => new Set())
  const [failedPostId, setFailedPostId] = useState(null)

  const setPending = (postId, isPending) => {
    if (isPending) saving.current.add(postId)
    else saving.current.delete(postId)
    setPendingIds(new Set(saving.current))
  }

  const react = useCallback(
    async (post, clicked) => {
      if (saving.current.has(post.id)) return

      const before = post.reactions ?? EMPTY_REACTIONS
      const takingBack = before.my_reaction === clicked
      setPending(post.id, true)
      setFailedPostId(null)
      applyReactions(post.id, nextReactions(before, clicked))
      try {
        const saved = takingBack
          ? await api.removePostReaction(post.id)
          : await api.setPostReaction(post.id, clicked)
        applyReactions(post.id, saved)
      } catch {
        applyReactions(post.id, before)
        setFailedPostId(post.id)
      } finally {
        setPending(post.id, false)
      }
    },
    [applyReactions],
  )

  return { react, pendingIds, failedPostId }
}
