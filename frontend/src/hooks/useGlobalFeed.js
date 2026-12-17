import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../services/api'

const LOAD_ERROR = 'Could not load the feed.'
const LOAD_MORE_ERROR = 'Could not load more posts.'

/**
 * Loads the Global Feed page by page (newest first).
 *
 * Every first-page load gets a new id; responses that arrive after a newer
 * load has started are ignored, so a slow request can never overwrite fresh
 * data or switch off a loader that belongs to someone else.
 */
export function useGlobalFeed() {
  const [posts, setPosts] = useState([])
  const [nextBeforeId, setNextBeforeId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [loadingMore, setLoadingMore] = useState(false)
  const [loadMoreError, setLoadMoreError] = useState('')
  const loadId = useRef(0)

  const fetchFirstPage = useCallback(() => {
    const id = ++loadId.current
    api
      .listMealPosts()
      .then((page) => {
        if (loadId.current !== id) return
        setPosts(page.items)
        setNextBeforeId(page.next_before_id)
      })
      .catch((requestError) => {
        if (loadId.current === id) setError(requestError?.message || LOAD_ERROR)
      })
      .finally(() => {
        if (loadId.current === id) setLoading(false)
      })
  }, [])

  useEffect(() => {
    fetchFirstPage()
    return () => {
      loadId.current += 1
    }
  }, [fetchFirstPage])

  const reload = useCallback(() => {
    setLoading(true)
    setError('')
    setLoadingMore(false)
    setLoadMoreError('')
    fetchFirstPage()
  }, [fetchFirstPage])

  const loadMore = useCallback(() => {
    if (nextBeforeId == null || loadingMore) return

    const id = loadId.current
    setLoadingMore(true)
    setLoadMoreError('')
    api
      .listMealPosts({ beforeId: nextBeforeId })
      .then((page) => {
        if (loadId.current !== id) return
        setPosts((current) => [...current, ...page.items])
        setNextBeforeId(page.next_before_id)
      })
      .catch((requestError) => {
        if (loadId.current === id) {
          setLoadMoreError(requestError?.message || LOAD_MORE_ERROR)
        }
      })
      .finally(() => {
        if (loadId.current === id) setLoadingMore(false)
      })
  }, [nextBeforeId, loadingMore])

  // A fresh post is the newest one, so it goes on top without a refetch.
  // If the feed never loaded, a full reload brings the older posts in too.
  const addPublishedPost = useCallback(
    (post) => {
      if (error) {
        reload()
        return
      }
      setPosts((current) => [post, ...current.filter((item) => item.id !== post.id)])
    },
    [error, reload],
  )

  const updatePost = useCallback((updatedPost) => {
    setPosts((current) =>
      current.map((item) => (item.id === updatedPost.id ? updatedPost : item)),
    )
  }, [])

  const removePost = useCallback((postId) => {
    setPosts((current) => current.filter((item) => item.id !== postId))
  }, [])

  return {
    posts,
    loading,
    error,
    hasMore: nextBeforeId != null,
    loadingMore,
    loadMoreError,
    reload,
    loadMore,
    addPublishedPost,
    updatePost,
    removePost,
  }
}
