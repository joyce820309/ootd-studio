import { useCallback, useEffect, useLayoutEffect, useState, type RefObject } from 'react'

/**
 * 清單＋詳情的工作區撐滿視窗剩下的高度：量出工作區到頁面頂端的距離，寫進 CSS 變數 --wl-body-top。
 * 上方的頁首、篩選、離線提示改變高度時重新量（觀察工作區前面的元素與共用頁首）。
 */
export function useFillViewport(ref: RefObject<HTMLElement | null>, enabled: boolean) {
  useLayoutEffect(() => {
    const element = ref.current
    if (!enabled || !element) return
    const update = () => {
      const top = element.getBoundingClientRect().top + window.scrollY
      element.style.setProperty('--wl-body-top', `${Math.round(top)}px`)
    }
    update()
    const observer = new ResizeObserver(update)
    const shellHeader = element.closest('.wishlist-shell')?.querySelector(':scope > header')
    if (shellHeader) observer.observe(shellHeader)
    for (const sibling of Array.from(element.parentElement?.children ?? [])) {
      if (sibling !== element) observer.observe(sibling)
    }
    window.addEventListener('resize', update)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', update)
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  })
}

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || !!target.closest('input, textarea, select, [role="combobox"], [role="menu"], dialog'))

/**
 * 上一件／下一件：J／K 任何地方都能用；焦點在清單卡片上時 ↑／↓ 也可以。
 * horizontal（手帳模式）時 ←／→ 任何地方都能翻頁。
 * 輸入框、選單、對話框裡不攔截；有修飾鍵時不處理。
 */
export function useListDetailNav({ ids, currentId, enabled, onSelect, listRef, horizontal = false }: {
  ids: string[]
  currentId: string | null
  enabled: boolean
  onSelect: (id: string, options: { focus: boolean }) => void
  listRef: RefObject<HTMLElement | null>
  horizontal?: boolean
}) {
  const index = currentId ? ids.indexOf(currentId) : -1
  const step = useCallback((delta: 1 | -1, focus = false) => {
    const next = index < 0 ? ids[0] : ids[Math.min(ids.length - 1, Math.max(0, index + delta))]
    if (next && next !== currentId) onSelect(next, { focus })
  }, [ids, index, currentId, onSelect])

  useEffect(() => {
    if (!enabled) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || isTyping(event.target)) return
      const inList = event.target instanceof Node && !!listRef.current?.contains(event.target)
      const key = event.key.toLowerCase()
      if (key === 'j' || (inList && event.key === 'ArrowDown')) { event.preventDefault(); step(1, inList) }
      else if (key === 'k' || (inList && event.key === 'ArrowUp')) { event.preventDefault(); step(-1, inList) }
      else if (horizontal && event.key === 'ArrowRight') { event.preventDefault(); step(1, inList) }
      else if (horizontal && event.key === 'ArrowLeft') { event.preventDefault(); step(-1, inList) }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [enabled, step, listRef, horizontal])

  return {
    index,
    total: ids.length,
    prev: index > 0 ? () => step(-1) : undefined,
    next: index >= 0 && index < ids.length - 1 ? () => step(1) : index < 0 && ids.length ? () => step(1) : undefined,
  }
}

/** 目前這件被捲出清單欄可視範圍時，回傳它在上方或下方（清單欄是自己捲動的容器時才會發生） */
export function useOutOfView(listRef: RefObject<HTMLElement | null>, currentId: string | null, enabled: boolean) {
  const [outOfView, setOutOfView] = useState<'above' | 'below' | null>(null)
  useEffect(() => {
    const list = listRef.current
    const card = currentId ? list?.querySelector(`[data-wish-id="${CSS.escape(currentId)}"]`) : null
    if (!enabled || !list || !card) { setOutOfView(null); return }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setOutOfView(null)
      else setOutOfView(entry.boundingClientRect.top < (entry.rootBounds?.top ?? 0) ? 'above' : 'below')
    }, { root: list, threshold: 0.6 })
    observer.observe(card)
    return () => observer.disconnect()
  }, [listRef, currentId, enabled])
  return outOfView
}
