import { useSyncExternalStore } from 'react'

/** 與 Tailwind md 斷點一致：寬度小於 768px 視為手機版面 */
const MOBILE_QUERY = '(max-width: 767px)'
/** 與 Tailwind lg 斷點一致：寬度 1024px 以上為桌機雙欄版面 */
const DESKTOP_QUERY = '(min-width: 1024px)'

function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query)
      list.addEventListener('change', onChange)
      return () => list.removeEventListener('change', onChange)
    },
    () => window.matchMedia(query).matches,
    () => false,
  )
}

export function useIsMobile() {
  return useMediaQuery(MOBILE_QUERY)
}

export function useIsDesktop() {
  return useMediaQuery(DESKTOP_QUERY)
}
