export async function registerServiceWorker({ swUrl = '/sw.js', scope = '/' } = {}) {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null
  }
  try {
    return await navigator.serviceWorker.register(swUrl, { scope })
  } catch {
    return null
  }
}

export function initServiceWorker() {
  if (import.meta.env.MODE === 'test' || typeof window === 'undefined') {
    return
  }
  if (document.readyState === 'complete') {
    registerServiceWorker()
    return
  }
  window.addEventListener('load', () => {
    registerServiceWorker()
  })
}
