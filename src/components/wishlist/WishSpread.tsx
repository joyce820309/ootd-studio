import { Component, createRef, type CSSProperties, type ReactNode } from 'react'
import { SLOTS } from '@/lib/slots'
import type { Slot } from '@/types'
import './WishBook.css'

const RING_COUNT = 11
const FLIP_MS = 620

interface Props {
  itemId: string
  /** 目前這件在翻頁順序中的位置；-1 表示不在目前的篩選結果裡 */
  index: number
  total: number
  part: Slot
  /** 篩選結果中有東西的部位，其他索引貼變淡不能點 */
  parts: Slot[]
  left: ReactNode
  right: ReactNode
  onPrev?: () => void
  onNext?: () => void
  onJumpPart: (part: Slot) => void
}

type Snapshot =
  | { kind: 'fade' }
  | { kind: 'flip'; dir: 1 | -1; front: HTMLElement; frontScroll: number; turning: Box; under: HTMLElement; facing: Box }

interface Box { left: number; top: number; width: number; height: number }

const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const boxOf = (element: HTMLElement): Box => ({ left: element.offsetLeft, top: element.offsetTop, width: element.offsetWidth, height: element.offsetHeight })
const place = (element: HTMLElement, box: Box) => Object.assign(element.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` })

/** 複製一頁當翻頁動畫的紙：拿掉 id、對話框，整張不可互動 */
function clonePage(page: HTMLElement) {
  const copy = page.cloneNode(true) as HTMLElement
  copy.removeAttribute('id')
  copy.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'))
  copy.querySelectorAll('dialog').forEach((node) => node.remove())
  copy.inert = true
  return copy
}

/** 兩側露出的紙張厚度：翻到越後面，左邊越厚、右邊越薄（最多 4 層） */
function stack(layers: number, dir: 1 | -1) {
  if (layers <= 0) return 'none'
  return Array.from({ length: layers }, (_, k) => `${dir * (k + 1) * 2}px ${(k + 1) * 1.5}px 0 ${k % 2 ? 'var(--color-line)' : 'var(--color-apricot)'}`).join(', ')
}

/**
 * 手帳跨頁（drafts/wishlist-scroll/index-spread）：牛皮封面、兩頁內頁、中縫線圈、緞帶、右緣分類索引貼、頁角、頁碼。
 * 換件時一張紙繞中縫翻過去：更新前（getSnapshotBeforeUpdate）複製舊頁，更新後再複製新的對頁當背面。
 */
export class WishSpread extends Component<Props> {
  private book = createRef<HTMLDivElement>()
  private fx = createRef<HTMLDivElement>()
  private timer: number | undefined

  private page(side: 'left' | 'right') {
    return this.book.current?.querySelector<HTMLElement>(`:scope > [data-page="${side}"]`) ?? null
  }

  getSnapshotBeforeUpdate(prev: Props): Snapshot | null {
    if (prev.itemId === this.props.itemId) return null
    const left = this.page('left')
    const right = this.page('right')
    const dir = prev.index >= 0 && this.props.index >= 0 ? (Math.sign(this.props.index - prev.index) as 1 | -1 | 0) : 0
    if (!left || !right || !dir || reduceMotion()) return { kind: 'fade' }
    const turning = dir > 0 ? right : left
    const facing = dir > 0 ? left : right
    return { kind: 'flip', dir, front: clonePage(turning), frontScroll: dir > 0 ? right.scrollTop : 0, turning: boxOf(turning), under: clonePage(facing), facing: boxOf(facing) }
  }

  componentDidUpdate(prev: Props, _state: unknown, snapshot: Snapshot | null) {
    if (prev.itemId === this.props.itemId) return
    const right = this.page('right')
    if (right) right.scrollTop = 0
    const book = this.book.current
    const fx = this.fx.current
    if (!book || !fx || !snapshot) return
    // 翻頁中又換件：直接跳到結果，不疊兩張紙
    this.clearFx()
    if (snapshot.kind === 'fade') {
      book.classList.remove('is-fade')
      void book.offsetWidth
      book.classList.add('is-fade')
      return
    }
    const newFacing = this.page(snapshot.dir > 0 ? 'left' : 'right')
    if (!newFacing) return
    const under = document.createElement('div')
    under.className = 'wish-book__under'
    place(under, snapshot.facing)
    under.append(snapshot.under)

    const sheet = document.createElement('div')
    sheet.className = `wish-book__sheet ${snapshot.dir > 0 ? 'is-to-left' : 'is-to-right'}`
    place(sheet, snapshot.turning)
    const front = document.createElement('div')
    front.className = 'wish-book__face wish-book__face--front'
    front.append(snapshot.front)
    const back = document.createElement('div')
    back.className = 'wish-book__face wish-book__face--back'
    back.append(clonePage(newFacing))
    sheet.append(front, back)
    fx.append(under, sheet)
    snapshot.front.scrollTop = snapshot.frontScroll
    this.timer = window.setTimeout(() => this.clearFx(), FLIP_MS + 80)
  }

  componentWillUnmount() {
    window.clearTimeout(this.timer)
  }

  private clearFx() {
    window.clearTimeout(this.timer)
    this.fx.current?.replaceChildren()
  }

  render() {
    const { index, total, part, parts, left, right, onPrev, onNext, onJumpPart } = this.props
    const done = total > 1 && index >= 0 ? Math.round((index / (total - 1)) * 4) : 0
    const style = { '--wb-stack-l': stack(done, -1), '--wb-stack-r': stack(4 - done, 1) } as CSSProperties
    return (
      <div className="relative flex min-h-0 min-w-0 flex-[1.4_1_520px] pr-10 pb-3.5">
        <section ref={this.book} aria-label="候選詳情（手帳）" className="wish-book wish-book__cover relative min-w-0 flex-1" style={style}>
          <div data-page="left" className="wish-book__page wish-book__page--left flex flex-col gap-3 p-5 pb-[52px] xl:p-[26px] xl:pb-[52px]">{left}</div>
          <div aria-hidden="true" className="wish-book__spine">
            {Array.from({ length: RING_COUNT }, (_, i) => <i key={i} className="wish-book__ring" />)}
            <span className="wish-book__ribbon" />
          </div>
          <div data-page="right" tabIndex={-1} className="wish-book__page wish-book__page--right px-6 pt-4 pb-[72px] outline-none xl:px-9">{right}</div>

          {onPrev && <button type="button" onClick={onPrev} aria-label="上一頁（←）" title="上一頁（← 或 K）" className="wish-book__corner wish-book__corner--prev"><span>‹ 上一頁</span></button>}
          {onNext && <button type="button" onClick={onNext} aria-label="下一頁（→）" title="下一頁（→ 或 J）" className="wish-book__corner wish-book__corner--next"><span>下一頁 ›</span></button>}

          <nav aria-label="分類索引" className="wish-book__tabs">
            {SLOTS.filter((slot) => slot.slot !== 'shoes' || parts.includes('shoes')).map((slot) => (
              <button
                key={slot.slot}
                type="button"
                className="wish-book__tab"
                style={{ '--tab-soft': slot.soft, '--tab-solid': slot.solid } as CSSProperties}
                aria-current={part === slot.slot ? 'true' : undefined}
                disabled={!parts.includes(slot.slot)}
                onClick={() => onJumpPart(slot.slot)}
              >
                {slot.label}
              </button>
            ))}
          </nav>

          <p aria-live="polite" className="pointer-events-none absolute right-0 bottom-[5px] left-1/2 z-[3] m-0 text-center font-num text-xs leading-5 font-semibold tracking-[.5px] text-oat-ink tabular">
            {index >= 0 ? `第 ${index + 1} 頁・共 ${total} 頁` : `不在目前篩選・共 ${total} 頁`}
          </p>
          <div ref={this.fx} aria-hidden="true" className="wish-book__fx" />
        </section>
      </div>
    )
  }
}
