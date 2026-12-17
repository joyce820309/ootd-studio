import { useEffect, useId, useRef, useState } from 'react'
import { Icon } from '@/components/ui/Icon'
import type { WishlistColor } from '@/types'
import './ColorNamesTip.css'

interface ColorNamesTipProps {
  itemId: string
  /** 照商品 colors 陣列順序（使用者自己排的），不重新排序 */
  colors: Pick<WishlistColor, 'id' | 'name' | 'hex' | 'favorite'>[]
  pinned: boolean
  onTogglePin: (itemId: string) => void
}

const UNNAMED = '未命名'
const colorLabel = (color: Pick<WishlistColor, 'name'>) => color.name.trim() || UNNAMED

/** 複製用純文字：「奶油白／可可棕／深咖啡／灰黑」 */
const colorNamesText = (colors: Pick<WishlistColor, 'name'>[]) => colors.map(colorLabel).join('／')

/**
 * B29 ④ 色名提示（比較頁 B23／BM20「顏色 › 可選」）
 * 「N 色＋色點」整塊是一個按鈕：
 * - 桌機滑過或 focus：霧藍框浮動泡泡，蓋在下方內容上；Esc 只關浮動泡泡
 * - 點擊／Enter／Space（手機點一下）：切換釘住，泡泡排進這一列並撐高
 * 釘住狀態由比較頁以 item id 管理，不放在元件裡。
 */
export function ColorNamesTip({ itemId, colors, pinned, onTogglePin }: ColorNamesTipProps) {
  const tipId = useId()
  const [hovered, setHovered] = useState(false)
  const [copied, setCopied] = useState(false)
  const copiedTimer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(copiedTimer.current), [])

  const floating = hovered && !pinned
  const aria = `顏色：${colors.map((color) => `${colorLabel(color)}${color.favorite ? '（最想要）' : ''}`).join('、')}`

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(colorNamesText(colors))
      setCopied(true)
      window.clearTimeout(copiedTimer.current)
      copiedTimer.current = window.setTimeout(() => setCopied(false), 1500)
    } catch {
      // 剪貼簿被擋時，色名文字本身仍可選取
    }
  }

  const list = colors.map((color, index) => (
    <span key={color.id || `${color.hex}-${index}`} className={`color-names__unit ${color.favorite ? 'is-favorite' : ''}`}>
      <i className="color-names__swatch" style={{ backgroundColor: color.hex }} aria-hidden="true" />
      <span className="color-names__name">{colorLabel(color)}</span>
      {!color.name.trim() && <small className="color-names__hex">{color.hex.toUpperCase()}</small>}
      {index < colors.length - 1 && <span className="color-names__slash" aria-hidden="true">／</span>}
    </span>
  ))

  return (
    <div
      className="color-names"
      onPointerEnter={(event) => { if (event.pointerType === 'mouse') setHovered(true) }}
      onPointerLeave={(event) => { if (event.pointerType === 'mouse') setHovered(false) }}
    >
      <button
        type="button"
        className="color-names__dots"
        aria-label={aria}
        aria-pressed={pinned}
        aria-describedby={floating ? tipId : undefined}
        onClick={() => { setHovered(false); onTogglePin(itemId) }}
        onFocus={(event) => { if (event.currentTarget.matches(':focus-visible')) setHovered(true) }}
        onBlur={() => setHovered(false)}
        onKeyDown={(event) => { if (event.key === 'Escape' && hovered) { event.stopPropagation(); setHovered(false) } }}
      >
        <b className="color-names__count tabular">{colors.length} 色</b>
        {colors.map((color, index) => <span key={color.id || `${color.hex}-${index}`} className={`color-names__dot ${color.favorite ? 'is-favorite' : ''}`} style={{ backgroundColor: color.hex }} aria-hidden="true" />)}
      </button>
      {floating && <div id={tipId} role="tooltip" className="color-names__bubble is-floating">{list}</div>}
      {pinned && (
        <div className="color-names__bubble is-pinned">
          {list}
          <button
            type="button"
            className="color-names__copy"
            aria-label={copied ? '已複製色名' : '複製色名'}
            onClick={(event) => { event.stopPropagation(); void copy() }}
          >
            <Icon name={copied ? 'check' : 'copy'} size={15} />
          </button>
        </div>
      )}
    </div>
  )
}
