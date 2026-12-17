import { cloneElement, isValidElement, useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactElement, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import './Tooltip.css'

export type TipTone = 'latte' | 'sage' | 'mist' | 'rose'
type Placement = 'top' | 'bottom'

interface TooltipProps {
  /** 泡泡裡的文字 */
  content: ReactNode
  /** 觸發的元素；必須能 focus（按鈕、連結，或加 tabIndex={0}） */
  children: ReactElement<{ 'aria-describedby'?: string }>
  /** 框色，跟著所在區塊；預設奶茶 */
  tone?: TipTone
  /** 偏好方向；空間不夠時自動換邊 */
  placement?: Placement
  /** dark：只給「只有圖示」的按鈕，觸控裝置不顯示，名字靠 aria-label */
  variant?: 'light' | 'dark'
  /** 停多久才出現（ms） */
  delay?: number
  disabled?: boolean
  className?: string
}

const VIEWPORT_GAP = 16
const TOUCH_HIDE_MS = 2500

/**
 * B29 小提示：取代原生 title。
 * 滑過或鍵盤 focus 停 300ms 出現；離開、blur、Esc 消失。
 * 淺色版在觸控裝置點一下顯示，2.5 秒或點別處後消失。
 */
export function Tooltip({ content, children, tone = 'latte', placement = 'top', variant = 'light', delay = 300, disabled, className }: TooltipProps) {
  const id = useId()
  const anchorRef = useRef<HTMLSpanElement>(null)
  const tipRef = useRef<HTMLDivElement>(null)
  const timer = useRef<number | undefined>(undefined)
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ left: number; top: number; ax: number; placement: Placement } | null>(null)
  const dark = variant === 'dark'

  const clear = () => window.clearTimeout(timer.current)
  const show = useCallback((wait = delay) => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setOpen(true), wait)
  }, [delay])
  const hide = useCallback(() => {
    window.clearTimeout(timer.current)
    setOpen(false)
    setPos(null)
  }, [])

  useEffect(() => () => window.clearTimeout(timer.current), [])

  // 量好泡泡尺寸再定位：尾巴對準觸發元素中心，放不下就換邊
  useLayoutEffect(() => {
    if (!open) return
    const place = () => {
      const anchor = anchorRef.current?.getBoundingClientRect()
      const tip = tipRef.current
      if (!anchor || !tip) return
      const { width, height } = tip.getBoundingClientRect()
      const offset = dark ? 8 : 14
      const roomAbove = anchor.top - offset - height >= VIEWPORT_GAP / 2
      const roomBelow = anchor.bottom + offset + height <= window.innerHeight - VIEWPORT_GAP / 2
      const side: Placement = placement === 'top' ? (roomAbove || !roomBelow ? 'top' : 'bottom') : (roomBelow || !roomAbove ? 'bottom' : 'top')
      const center = anchor.left + anchor.width / 2
      const left = Math.min(Math.max(center - width / 2, VIEWPORT_GAP), window.innerWidth - VIEWPORT_GAP - width)
      const top = side === 'top' ? anchor.top - offset - height : anchor.bottom + offset
      const ax = Math.min(Math.max(center - left, 18), width - 18)
      setPos({ left, top, ax, placement: side })
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', hide, true)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', hide, true)
    }
  }, [open, placement, dark, hide, content])

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') hide() }
    const onDown = (event: PointerEvent) => { if (!anchorRef.current?.contains(event.target as Node)) hide() }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onDown)
    }
  }, [open, hide])

  if (disabled || content == null || content === '') return children

  const child = isValidElement(children)
    ? cloneElement(children, { 'aria-describedby': [children.props['aria-describedby'], open ? id : null].filter(Boolean).join(' ') || undefined })
    : children

  return (
    <span
      ref={anchorRef}
      className={`tip-anchor ${className ?? ''}`}
      onPointerEnter={(event) => { if (event.pointerType !== 'touch') show() }}
      onPointerLeave={(event) => { if (event.pointerType !== 'touch') hide() }}
      onPointerDown={(event) => {
        if (event.pointerType !== 'touch' || dark) return
        clear()
        setOpen(true)
        timer.current = window.setTimeout(hide, TOUCH_HIDE_MS)
      }}
      onFocus={(event) => {
        // 只有鍵盤 focus 才顯示（點擊造成的 focus 已由滑過處理）
        if ((event.target as HTMLElement).matches(':focus-visible')) show()
      }}
      onBlur={hide}
    >
      {child}
      {open && createPortal(
        <div
          ref={tipRef}
          id={id}
          role="tooltip"
          className="tip"
          data-tone={tone}
          data-variant={variant}
          data-placement={pos?.placement ?? placement}
          style={{ left: pos?.left ?? 0, top: pos?.top ?? 0, visibility: pos ? 'visible' : 'hidden', ['--ax' as string]: pos ? `${pos.ax}px` : '50%' }}
        >
          {content}
        </div>,
        document.body,
      )}
    </span>
  )
}
