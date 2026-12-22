import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../services/api'

const LOAD_ERROR = 'Could not load the comments.'
const ADD_ERROR = 'Could not send your comment. Please try again.'
const DELETE_ERROR = 'Could not delete the comment. Please try again.'

/**
 * The comments of one post, newest first.
 *
 * onCountChange(change) is called with +1 or -1 after a comment is saved or
 * deleted, so the post can show the new number.
 */
export function useComments(postId, onCountChange) {
  const [comments, setComments] = useState([])
  const [nextBeforeId, setNextBeforeId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [loadingOlder, setLoadingOlder] = useState(false)
  const [sending, setSending] = useState(false)
  const [deletingId, setDeletingId] = useState(null)
  const [error, setError] = useState('')
  // Bumped by "Try again" to load the first page once more.
  const [attempt, setAttempt] = useState(0)
  // A ref is updated at once, so pressing Enter twice sends one comment.
  const busy = useRef(false)

  useEffect(() => {
    let active = true
    api
      .listComments(postId)
      .then((page) => {
        if (!active) return
        setComments(page.items)
        setNextBeforeId(page.next_before_id)
      })
      .catch((requestError) => {
        if (active) setLoadError(requestError?.message || LOAD_ERROR)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [postId, attempt])

  const retry = useCallback(() => {
    setLoading(true)
    setLoadError('')
    setAttempt((current) => current + 1)
  }, [])

  const loadOlder = async () => {
    if (nextBeforeId == null || loadingOlder) return
    setLoadingOlder(true)
    setError('')
    try {
      const page = await api.listComments(postId, { beforeId: nextBeforeId })
      setComments((current) => [...current, ...page.items])
      setNextBeforeId(page.next_before_id)
    } catch (requestError) {
      setError(requestError?.message || LOAD_ERROR)
    } finally {
      setLoadingOlder(false)
    }
  }

  /** Resolves to true when the comment was saved. */
  const add = async (body) => {
    if (busy.current) return false
    busy.current = true
    setSending(true)
    setError('')
    try {
      const saved = await api.addComment(postId, body)
      setComments((current) => [saved, ...current])
      onCountChange?.(1)
      return true
    } catch (requestError) {
      setError(requestError?.message || ADD_ERROR)
      return false
    } finally {
      busy.current = false
      setSending(false)
    }
  }

  const remove = async (commentId) => {
    setDeletingId(commentId)
    setError('')
    try {
      await api.deleteComment(postId, commentId)
      setComments((current) => current.filter((item) => item.id !== commentId))
      onCountChange?.(-1)
    } catch (requestError) {
      setError(requestError?.message || DELETE_ERROR)
    } finally {
      setDeletingId(null)
    }
  }

  return {
    comments,
    loading,
    loadError,
    retry,
    hasOlder: nextBeforeId != null,
    loadingOlder,
    loadOlder,
    sending,
    deletingId,
    error,
    add,
    remove,
  }
}
