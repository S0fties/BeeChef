import { getToken } from '../services/api.js'
import { API_V1_BASE, getStoredToken } from './inventory.js'

const BASE = `${API_V1_BASE}/user-pp`

function authHeader() {
  const token = getToken() || getStoredToken()
  return token ? { Authorization: `Bearer ${token}` } : {}
}

async function throwResponseError(response) {
  const data = await response.json().catch(() => null)
  const detail =
    typeof data?.detail === 'string'
      ? data.detail
      : Array.isArray(data?.detail)
        ? data.detail.map((err) => err.msg).join(', ')
        : `Request failed with status ${response.status}`
  const error = new Error(detail)
  error.status = response.status
  throw error
}

async function fetchPhotoBlob(url) {
  const response = await fetch(url, {
    method: 'GET',
    headers: authHeader(),
  })
  if (!response.ok) {
    await throwResponseError(response)
  }
  return response.blob()
}

export const get_my_photo = () => fetchPhotoBlob(BASE)

export const get_user_photo = (user_id) =>
  fetchPhotoBlob(`${BASE}/${encodeURIComponent(user_id)}`)

export async function add_photo(photo) {
  const body = photo instanceof FormData ? photo : new FormData()
  if (!(photo instanceof FormData)) {
    body.append('photo', photo)
  }

  // No Content-Type header: the browser sets the multipart boundary itself.
  const response = await fetch(BASE, {
    method: 'POST',
    headers: authHeader(),
    body,
  })
  if (!response.ok) {
    await throwResponseError(response)
  }
  return response.json()
}
