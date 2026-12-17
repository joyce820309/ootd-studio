import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Icon } from '@/components/ui/Icon'
import { ItemImage } from '@/components/closet/ItemImage'
import { formatNT, totalPrice, WISH_STATUS } from '@/lib/wishlist'
import type { WishlistItem, WishStatus } from '@/types'

const STATUS_ORDER: Record<WishStatus, number> = { ready: 0, considering: 1, dropped: 2, bought: 3 }

/** 新增衣物：從選購清單挑一件已買到的商品，之後接「移至已購買」帶入衣櫃。 */
export function WishlistImportDialog({ items, onClose, onPick }: {
  items: WishlistItem[] | null
  onClose: () => void
  onPick: (item: WishlistItem) => void
}) {
  const uid = useId()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [query, setQuery] = useState('')

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
    return () => { if (dialog?.open) dialog.close() }
  }, [])

  const candidates = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase()
    return (items ?? [])
      .filter((item) => item.status !== 'bought')
      .filter((item) => !normalized || [item.name, item.shop, item.brand, item.productCode].some((value) => value?.toLocaleLowerCase().includes(normalized)))
      .sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status])
  }, [items, query])

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={`${uid}-title`}
      aria-describedby={`${uid}-desc`}
      onCancel={(event) => { event.preventDefault(); onClose() }}
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}
      className="wish-import-dialog m-0 mt-auto hidden max-h-[85dvh] w-full max-w-none flex-col gap-3 rounded-t-block bg-card p-0 text-ink shadow-sheet backdrop:bg-scrim open:flex sm:m-auto sm:max-w-lg sm:rounded-block sm:shadow-float"
    >
      <header className="wish-import-dialog__header flex items-start gap-2 px-5 pt-5">
        <div className="min-w-0 flex-1 space-y-1">
          <h2 id={`${uid}-title`} className="m-0 font-hd text-xl">從選購清單帶入</h2>
          <p id={`${uid}-desc`} className="m-0 text-sm leading-6 text-ink-2">選一件買到的商品；照片、尺寸、材質、特徵、通路與網址都會帶進衣櫃，選購紀錄會改為「已購買」。</p>
        </div>
        <button type="button" aria-label="關閉" onClick={onClose} className="flex size-11 flex-none items-center justify-center rounded-btn text-ink-2 hover:bg-tile"><Icon name="x" /></button>
      </header>
      <label className="wish-import-dialog__search mx-5 flex h-11 items-center gap-2 rounded-btn border-[1.5px] border-line bg-paper px-3 focus-within:border-mist-deep">
        <Icon name="search" size={16} className="flex-none text-ink-3" />
        <span className="sr-only">搜尋選購清單</span>
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="品名、通路、品牌或貨號" className="min-w-0 flex-1 bg-transparent text-sm outline-none" />
      </label>
      <div className="wish-import-dialog__list min-h-0 flex-1 overflow-y-auto px-3 pb-[calc(16px+env(safe-area-inset-bottom))] sm:pb-4">
        {items === null ? <p role="status" className="m-0 px-2 py-8 text-center text-sm text-ink-2">正在讀取選購清單…</p>
          : candidates.length === 0 ? <p className="m-0 px-2 py-8 text-center text-sm text-ink-2">{query.trim() ? '找不到符合的商品。' : '選購清單裡沒有還沒買的商品。'}</p>
            : <ul className="m-0 list-none space-y-1 p-0">{candidates.map((item) => <li key={item.id}>
              <button type="button" onClick={() => onPick(item)} className="wish-import-dialog__row flex w-full min-w-0 items-center gap-3 rounded-tile p-2 text-left hover:bg-tile">
                <span className="wish-import-dialog__thumb flex size-14 flex-none items-center justify-center overflow-hidden rounded-sm bg-tile p-1"><ItemImage name={item.name} cutoutUrl={item.cutoutUrl} shape={item.shape} colorHex={item.colorHex} className="size-full" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{item.name}</span>
                  <span className="block truncate text-xs text-ink-2">{[item.shop, item.brand].filter(Boolean).join('・') || '未填通路'}</span>
                </span>
                <span className="flex flex-none flex-col items-end gap-1">
                  <span className={`rounded-tag px-1.5 py-0.5 text-[11px] ${WISH_STATUS[item.status].className}`}>{WISH_STATUS[item.status].label}</span>
                  <span className="font-num text-xs tabular text-ink-2">{formatNT(totalPrice(item))}</span>
                </span>
              </button>
            </li>)}</ul>}
      </div>
    </dialog>
  )
}
