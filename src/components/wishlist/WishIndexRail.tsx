import type { RefObject } from 'react'
import { ItemImage } from '@/components/closet/ItemImage'
import { SLOT_META } from '@/lib/slots'
import { formatNT, WISH_STATUS } from '@/lib/wishlist'
import type { Slot, WishlistItem, WishStatus } from '@/types'
import './WishBook.css'

/** 縮圖右上角狀態點：沿用狀態膠囊的文字色，已購買用燕麥邊色 */
const STATUS_DOT: Record<WishStatus, string> = {
  considering: 'var(--color-status-stored-fg)',
  ready: 'var(--color-status-ok-fg)',
  bought: 'var(--color-oat-edge)',
  dropped: 'var(--color-line-strong)',
}

export interface RailGroup { part: Slot; items: WishlistItem[] }

/** 名稱被截斷時才顯示全名小提示；小提示是 fixed 定位，放在名稱正下方 */
function markCut(button: HTMLElement) {
  const name = button.querySelector<HTMLElement>('[data-tile-name]')
  const cut = !!name && name.scrollWidth > name.clientWidth + 1
  button.dataset.cut = String(cut)
  if (!cut || !name) return
  const rect = name.getBoundingClientRect()
  button.style.setProperty('--tip-x', `${Math.round(rect.left - 4)}px`)
  button.style.setProperty('--tip-y', `${Math.round(rect.bottom + 10)}px`)
}

/**
 * 手帳模式左側的縮圖索引（drafts/wishlist-scroll/index-spread）：依部位分組、兩欄等寬縮圖，自己捲動。
 * 縮圖帶 data-wish-id，和條列模式共用上下件與「回到目前這件」。
 */
export function WishIndexRail({ groups, currentId, onSelect, railRef }: {
  groups: RailGroup[]
  currentId: string | null
  onSelect: (id: string) => void
  railRef: RefObject<HTMLElement | null>
}) {
  const statuses = (Object.keys(WISH_STATUS) as WishStatus[]).filter((status) => groups.some((group) => group.items.some((item) => item.status === status)))
  return (
    <nav ref={railRef} aria-label="候選索引" onScroll={(event) => { const hovered = event.currentTarget.querySelector<HTMLElement>('.wish-tile:hover, .wish-tile:focus-visible'); if (hovered) markCut(hovered) }} className="wish-rail relative min-h-0 w-[252px] flex-none overflow-y-auto overscroll-contain pt-1 pr-1.5 pb-6 pl-0.5">
      {statuses.length > 1 && (
        <p className="m-0 flex flex-wrap gap-x-3 gap-y-1 px-0.5 pt-1 pb-1.5 text-xs text-ink-2">
          {statuses.map((status) => (
            <span key={status} className="inline-flex items-center gap-[5px]">
              <span aria-hidden="true" className="size-2 rounded-full" style={{ background: STATUS_DOT[status] }} />
              {WISH_STATUS[status].label}
            </span>
          ))}
        </p>
      )}
      {groups.map((group) => (
        <section key={group.part} aria-label={SLOT_META[group.part].label} className="mb-3.5">
          <h2 className="wish-rail__h m-0 flex items-center gap-2 pt-2.5 pb-2 pl-0.5 text-[13px] font-medium">
            <span className="inline-flex h-[26px] items-center rounded-tag px-2.5 font-hd text-[17px] font-normal shadow-sticker" style={{ background: SLOT_META[group.part].soft, rotate: '-2deg' }}>{SLOT_META[group.part].label}</span>
            <span className="font-num text-xs text-ink-2 tabular">{group.items.length} 件</span>
          </h2>
          <ul className="wish-rail__tiles m-0 list-none p-0">
            {group.items.map((item) => (
              <li key={item.id} className="min-w-0">
                <button
                  type="button"
                  data-wish-id={item.id}
                  aria-current={item.id === currentId ? 'true' : undefined}
                  aria-label={`${item.name}，${formatNT(item.price)}，${WISH_STATUS[item.status].label}`}
                  onClick={() => onSelect(item.id)}
                  onPointerEnter={(event) => markCut(event.currentTarget)}
                  onFocus={(event) => markCut(event.currentTarget)}
                  className={`wish-tile relative flex w-full min-w-0 flex-col gap-[5px] border-0 bg-transparent p-0 text-left text-ink ${item.status === 'dropped' ? 'opacity-60' : ''}`}
                >
                  <span className="wish-tile__img relative grid aspect-[4/5] w-full place-items-center rounded-tile" style={{ background: SLOT_META[item.primaryPart ?? item.slot].soft }}>
                    <ItemImage name={item.name} cutoutUrl={item.cutoutUrl} shape={item.shape} colorHex={item.colorHex} className="h-[78%] w-[78%]" />
                    <span aria-hidden="true" className="absolute top-1.5 right-1.5 grid size-5 place-items-center rounded-full bg-card shadow-sticker">
                      <span className="size-2 rounded-full" style={{ background: STATUS_DOT[item.status] }} />
                    </span>
                  </span>
                  <span className="font-num text-[13px] font-bold tabular">{formatNT(item.price)}</span>
                  <span data-tile-name className="min-w-0 truncate text-xs leading-[1.45] text-ink-2">{item.name}</span>
                  <span aria-hidden="true" className="wish-tile__tip">{item.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </nav>
  )
}
