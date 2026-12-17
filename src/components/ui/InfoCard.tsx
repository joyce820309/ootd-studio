import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from './Icon'
import type { TipTone } from './Tooltip'
import './Tooltip.css'

interface InfoCardProps {
  /** 說明卡標題，例：為什麼是「有彈性・會貼身」 */
  title: string
  /** 內容；計算式可用 <span className="info-card__calc"> */
  children: ReactNode
  /** 框色，跟著所在區塊；預設奶茶 */
  tone?: TipTone
  /** ⓘ 按鈕的名字；預設「說明：{title}」 */
  label?: string
  /** 複製的純文字；預設＝標題＋內容文字 */
  copyText?: string
  className?: string
}

type Placement = 'top' | 'bottom'

const VIEWPORT_GAP = 16
const OPEN_EVENT = 'info-card:open'

/**
 * B29 說明卡：點 ⓘ 打開（不是滑過），可以釘住、複製。
 * 未釘住：再點 ⓘ、×、Esc、點外面、捲動、打開別張說明卡都會關。
 * 釘住：只有 × 能關；可以同時釘好幾張。釘選狀態不存資料庫。
 */
export function InfoCard({ title, children, tone = 'latte', label, copyText, className }: InfoCardProps) {
  const id = useId()
  const titleId = `${id}-title`
  const triggerRef = useRef<HTMLButtonElement>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const copiedTimer = useRef<number | undefined>(undefined)
  const [open, setOpen] = useState(false)
  const [pinned, setPinned] = useState(false)
  const [copied, setCopied] = useState(false)
  const [pos, setPos] = useState<{ left: number; top: number; ax: number; placement: Placement } | null>(null)
  const pinnedRef = useRef(pinned)
  useEffect(() => { pinnedRef.current = pinned }, [pinned])

  const close = useCallback((returnFocus = false) => {
    setOpen(false)
    setPinned(false)
    setPos(null)
    if (returnFocus) triggerRef.current?.focus()
  }, [])
  const closeUnpinned = useCallback(() => { if (!pinnedRef.current) close() }, [close])

  const toggle = () => {
    if (open) {
      close()
      return
    }
    window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: id }))
    setOpen(true)
  }

  useEffect(() => () => window.clearTimeout(copiedTimer.current), [])

  // 打開別張說明卡時，未釘住的這張關掉
  useEffect(() => {
    const onOther = (event: Event) => { if ((event as CustomEvent<string>).detail !== id) closeUnpinned() }
    window.addEventListener(OPEN_EVENT, onOther)
    return () => window.removeEventListener(OPEN_EVENT, onOther)
  }, [id, closeUnpinned])

  // 定位：預設在 ⓘ 下方、尾巴靠左對準 ⓘ；下方放不下就換到上方。用文件座標，釘住後跟著頁面捲動。
  useLayoutEffect(() => {
    if (!open) return
    const place = () => {
      const anchor = triggerRef.current?.getBoundingClientRect()
      const card = cardRef.current
      if (!anchor || !card) return
      const { width, height } = card.getBoundingClientRect()
      const offset = 16
      const roomBelow = anchor.bottom + offset + height <= window.innerHeight - VIEWPORT_GAP / 2
      const roomAbove = anchor.top - offset - height >= VIEWPORT_GAP / 2
      const side: Placement = roomBelow || !roomAbove ? 'bottom' : 'top'
      const center = anchor.left + anchor.width / 2
      const left = Math.min(Math.max(center - 43, VIEWPORT_GAP), window.innerWidth - VIEWPORT_GAP - width)
      const top = side === 'bottom' ? anchor.bottom + offset : anchor.top - offset - height
      const ax = Math.min(Math.max(center - left, 30), width - 30)
      setPos({ left: left + window.scrollX, top: top + window.scrollY, ax, placement: side })
    }
    place()
    cardRef.current?.focus({ preventScroll: true })
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || pinnedRef.current) return
      if (cardRef.current?.contains(document.activeElement) || triggerRef.current === document.activeElement) close(true)
    }
    const onDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (cardRef.current?.contains(target) || triggerRef.current?.contains(target)) return
      closeUnpinned()
    }
    const onScroll = (event: Event) => {
      if (cardRef.current?.contains(event.target as Node)) return
      closeUnpinned()
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onDown)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [open, close, closeUnpinned])

  const copy = async () => {
    const text = copyText ?? `${title}\n${bodyRef.current?.innerText.trim() ?? ''}`
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      window.clearTimeout(copiedTimer.current)
      copiedTimer.current = window.setTimeout(() => setCopied(false), 1500)
    } catch {
      // 剪貼簿被擋時，文字本身仍可用滑鼠選取
    }
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`info-trigger ${className ?? ''}`}
        aria-label={label ?? `說明：${title}`}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={toggle}
      >
        i
      </button>
      {open && createPortal(
        <div
          ref={cardRef}
          id={id}
          role="dialog"
          aria-labelledby={titleId}
          tabIndex={-1}
          className="info-card"
          data-tone={tone}
          data-pinned={pinned}
          data-placement={pos?.placement ?? 'bottom'}
          style={{ left: pos?.left ?? 0, top: pos?.top ?? 0, visibility: pos ? 'visible' : 'hidden', ['--ax' as string]: pos ? `${pos.ax}px` : '37px' }}
        >
          {pinned && <span className="info-card__tape" aria-hidden="true" />}
          <div className="info-card__head">
            <h4 id={titleId} className="info-card__title">{title}</h4>
            <span className="info-card__actions">
              {copied && <span className="info-card__copied" role="status">已複製</span>}
              <button type="button" className="info-card__btn" aria-label={copied ? '已複製' : '複製這段說明'} onClick={() => void copy()}>
                <Icon name={copied ? 'check' : 'copy'} size={17} />
              </button>
              <button type="button" className="info-card__btn" aria-pressed={pinned} aria-label={pinned ? '取消釘選' : '釘住這張說明'} onClick={() => setPinned((value) => !value)}>
                <Icon name="pin" size={17} />
              </button>
              <button type="button" className="info-card__btn" aria-label="關閉" onClick={() => close(true)}>
                <Icon name="x" size={17} />
              </button>
            </span>
          </div>
          <div ref={bodyRef} className="info-card__body">{children}</div>
        </div>,
        document.body,
      )}
    </>
  )
}
