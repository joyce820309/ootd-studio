import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ItemImage } from '@/components/closet/ItemImage'
import { DestructiveActionDialog } from '@/components/ui/B10States'
import { Button, ButtonLink } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { Checkbox, CheckboxMark } from '@/components/ui/Checkbox'
import { FloatActions } from '@/components/ui/FloatActions'
import { Icon } from '@/components/ui/Icon'
import { MarkdownNote } from '@/components/ui/MarkdownNote'
import { MaterialMix } from '@/components/ui/MaterialMix'
import { OpenFullPageLink } from '@/components/wishlist/OpenFullPageLink'
import { WishItemMoreMenu } from '@/components/wishlist/WishItemMoreMenu'
import { materialMix, materialMixText } from '@/lib/materialMix'
import { LoadingState, PageState } from '@/components/ui/PageState'
import { Toast, type ToastMessage } from '@/components/ui/Toast'
import { BoughtDialog } from '@/components/wishlist/BoughtDialog'
import { BuyPickerEditor, BuySummary } from '@/components/wishlist/BuyPicker'
import { ShoppingBasket } from '@/components/wishlist/ShoppingBasket'
import { CompareSelectionDialog } from '@/components/wishlist/CompareSelectionDialog'
import { WishlistAiPanel } from '@/components/wishlist/WishlistAiPanel'
import { WishlistCompareMenu } from '@/components/wishlist/WishlistCompareMenu'
import { WishlistFilters } from '@/components/wishlist/WishlistFilters'
import { WishlistForm } from '@/components/wishlist/WishlistForm'
import { WishlistBar } from '@/components/wishlist/WishlistLayout'
import { WishIndexRail } from '@/components/wishlist/WishIndexRail'
import { WishSpread } from '@/components/wishlist/WishSpread'
import {
  createWishlistItem,
  createCompareWithItems,
  deleteWishlistItem,
  fetchAllWishlist,
  fetchClosetItems,
  fetchCompareGroups,
  fetchCompareGroupItems,
  fetchCompareMemberships,
  fetchProfileData,
  markWishlistBought,
  addWishlistItemsToCompare,
  removeWishlistItemFromCompare,
  setWishlistStatus,
  updateWishlistItem,
} from '@/lib/data'
import { SLOT_META, SLOTS } from '@/lib/slots'
import { FLAT_LABELS } from '@/lib/review'
import { formatStretch } from '@/lib/stretch'
import { useIsDesktop, useIsMobile } from '@/lib/useIsMobile'
import { useFillViewport, useListDetailNav, useOutOfView } from '@/lib/useListDetail'
import { useBasket } from '@/lib/useBasket'
import {
  ACTIVE_STATUSES,
  applyWishFacets,
  formatAddedDate,
  formatNT,
  garmentLengthName,
  garmentTypeOf,
  isActiveWish,
  normalizeFacets,
  PRIORITY_LABEL,
  totalPrice,
  typeKey,
  WISH_STATUS,
  WISH_TABS,
  wishInsights,
  type LookCell,
  type WishFacets,
} from '@/lib/wishlist'
import { buyQty, chosenSizeFor, effectiveBuyLines } from '@/lib/basket'
import { photoColorLabel } from '@/lib/wishColors'
import { defaultAiIncludes, flatMeasurementEntries, flatMeasurementText, type AiInclude } from '@/lib/wishlistAi'
import type { BodyMeasurement, BodyProfile, BuyLine, ClosetItem, CompareGroup, CompareGroupItem, GarmentLength, Slot, WishlistInput, WishlistItem, WishStatus } from '@/types'

type TabKey = WishStatus | 'all'
type Dialog = { kind: 'create' } | { kind: 'edit'; item: WishlistItem } | { kind: 'bought'; item: WishlistItem } | { kind: 'delete'; item: WishlistItem } | { kind: 'leaveBasket'; item: WishlistItem; next: 'considering' | 'dropped' } | null

const demoSuffix = (demo: boolean) => (demo ? '（示範模式，重新整理後會還原）' : '')

const isTabKey = (value: string | null): value is TabKey => !!value && WISH_TABS.some((t) => t.key === value)
const isPartKey = (value: string | null): value is Slot => !!value && SLOTS.some((s) => s.slot === value)
const isLengthKey = (value: string | null): value is GarmentLength => value === 'short' || value === 'mid' || value === 'long'

/** 讀網址的篩選；舊網址的單一 ?type=wide 會補上部位（只選一個部位時） */
function facetsFromParams(params: URLSearchParams): WishFacets {
  const list = (key: string) => (params.get(key) ?? '').split(',').map((value) => value.trim()).filter(Boolean)
  const parts = list('part').filter(isPartKey)
  const types = list('type').map((value) => (value.includes(':') || parts.length !== 1 ? value : typeKey(parts[0], value)))
  return normalizeFacets({ parts, types, lengths: list('length').filter(isLengthKey) })
}

/** 閱讀模式：條列（預設）／手帳；網址 ?view=book，並記住上次選的 */
type WishView = 'list' | 'book'
const VIEW_KEY = 'ootd.wishlist.view'
const readSavedView = (): WishView => {
  try { return window.localStorage.getItem(VIEW_KEY) === 'book' ? 'book' : 'list' } catch { return 'list' }
}
const saveView = (view: WishView) => {
  try { window.localStorage.setItem(VIEW_KEY, view) } catch { /* 無痕模式等情況：只是記住偏好，失敗就略過 */ }
}

const matchesTab = (item: WishlistItem, tab: TabKey) => (tab === 'all' ? item.status !== 'bought' : item.status === tab)
const partOf = (item: WishlistItem): Slot => item.primaryPart ?? item.slot

export function WishlistPage() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const tab: TabKey = isTabKey(params.get('status')) ? (params.get('status') as TabKey) : 'all'
  const searchQuery = params.get('q') ?? ''
  // 部位／類型／長度可多選，網址以逗號分隔：?part=bottom,top&type=bottom:wide&length=short,long
  const facets = useMemo(() => facetsFromParams(params), [params])
  const selectedParam = params.get('item')
  const isMobile = useIsMobile()
  const isDesktop = useIsDesktop()
  const viewParam = params.get('view')
  const [savedView, setSavedView] = useState<WishView>(readSavedView)
  const view: WishView = viewParam === 'book' || viewParam === 'list' ? viewParam : savedView

  const [items, setItems] = useState<WishlistItem[] | null>(null)
  const [closet, setCloset] = useState<ClosetItem[]>([])
  const [compareGroups, setCompareGroups] = useState<CompareGroup[]>([])
  const [compareMemberships, setCompareMemberships] = useState<Record<string, { groupId: string; groupName: string }[]>>({})
  const [compareLinks, setCompareLinks] = useState<CompareGroupItem[]>([])
  const [bodyData, setBodyData] = useState<{ body: BodyMeasurement | null; bodyProfile: BodyProfile | null; allowBody: boolean }>({ body: null, bodyProfile: null, allowBody: true })
  const [loadError, setLoadError] = useState<Error | null>(null)
  const [dialog, setDialog] = useState<Dialog>(null)
  const [selecting, setSelecting] = useState(() => params.get('select') === '1')
  const [selectedForAi, setSelectedForAi] = useState<Set<string>>(() => new Set())
  const [compareDialogOpen, setCompareDialogOpen] = useState(false)
  const [aiInclude, setAiInclude] = useState<Set<AiInclude>>(defaultAiIncludes)
  const [aiSheetOpen, setAiSheetOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState<ToastMessage | null>(null)
  const closeToast = useCallback(() => setToast(null), [])

  const load = useCallback(() => {
    return Promise.all([fetchAllWishlist(), fetchClosetItems(), fetchProfileData().catch(() => null), fetchCompareGroups().catch(() => []), fetchCompareMemberships().catch(() => ({})), fetchCompareGroupItems().catch(() => [])])
      .then(([wish, closetItems, profileData, groups, memberships, links]) => {
        setItems(wish)
        setCloset(closetItems)
        setCompareGroups(groups)
        setCompareMemberships(memberships)
        setCompareLinks(links)
        if (profileData) {
          const latest = [...profileData.measurements].sort((a, b) => b.measuredOn.localeCompare(a.measuredOn))[0] ?? null
          setBodyData({ body: latest, bodyProfile: profileData.bodyProfile, allowBody: profileData.profile.aiUseBodyData })
        }
      })
      .catch((error: unknown) => setLoadError(error instanceof Error ? error : new Error(String(error))))
  }, [])

  useEffect(() => { void load() }, [load])

  const retry = () => {
    setLoadError(null)
    void load()
  }

  // 採購籃（B23.3）：所有準備購買依比較分組
  const basketItems = useMemo(() => items ?? [], [items])
  const setBasketItems: Dispatch<SetStateAction<WishlistItem[]>> = useCallback((update) => setItems((current) => (current ? (typeof update === 'function' ? update(current) : update) : current)), [])
  const shopping = useBasket({ items: basketItems, setItems: setBasketItems, groups: compareGroups, links: compareLinks, setToast, reload: load })

  const updateParams = (next: { status?: TabKey; facets?: WishFacets; item?: string | null }, replace = false) => {
    const p = new URLSearchParams(params)
    if (next.status !== undefined) {
      if (next.status === 'all') p.delete('status')
      else p.set('status', next.status)
    }
    if (next.facets) {
      const entries: [string, string[]][] = [['part', next.facets.parts], ['type', next.facets.types], ['length', next.facets.lengths]]
      for (const [key, values] of entries) {
        if (values.length) p.set(key, values.join(','))
        else p.delete(key)
      }
    }
    if (next.item !== undefined) {
      if (next.item) p.set('item', next.item)
      else p.delete('item')
    }
    setParams(p, { replace })
  }

  // 搜尋框自己保存文字：注音／中文輸入法組字中不寫回網址，選字完成才寫，
  // 否則網址更新慢一拍把值寫回輸入框，會打斷組字，變成「ㄇㄚㄏㄨㄚ」這類符號
  const [searchDraft, setSearchDraft] = useState(searchQuery)
  const [syncedQuery, setSyncedQuery] = useState(searchQuery)
  const composingRef = useRef(false)
  if (searchQuery !== syncedQuery) {
    // 網址從別處改變（清除搜尋與篩選、上一頁）時同步回輸入框
    setSyncedQuery(searchQuery)
    setSearchDraft(searchQuery)
  }

  const updateSearch = (value: string) => {
    setSearchDraft(value)
    const next = new URLSearchParams(params)
    if (value) next.set('q', value)
    else next.delete('q')
    next.delete('item')
    setParams(next, { replace: true })
  }

  const counts = useMemo(() => {
    const result = Object.fromEntries(WISH_TABS.map((t) => [t.key, 0])) as Record<TabKey, number>
    for (const item of items ?? []) {
      result[item.status] += 1
      if (item.status !== 'bought') result.all += 1
    }
    return result
  }, [items])

  const active = useMemo(() => (items ?? []).filter(isActiveWish), [items])
  const activeTotal = active.reduce((sum, item) => sum + totalPrice(item), 0)

  // 篩選由上往下縮小：狀態 → 部位 → 類型；每一層的件數都以上一層的結果計算。
  const byStatus = useMemo(() => (items ?? []).filter((item) => matchesTab(item, tab)), [items, tab])
  const searchedItems = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase()
    if (!query) return byStatus
    return byStatus.filter((item) => [item.name, item.shop, item.brand, item.productCode, item.size, item.sizeNote, item.material, item.reason, item.url]
      .some((value) => value?.toLocaleLowerCase().includes(query)))
  }, [byStatus, searchQuery])
  const { partCounts, typeCounts, lengthCounts, visible } = useMemo(() => applyWishFacets(searchedItems, facets), [searchedItems, facets])

  const selectedAiItems = useMemo(() => (items ?? []).filter((item) => selectedForAi.has(item.id) && item.status !== 'bought'), [items, selectedForAi])
  const selectedVisibleCount = visible.filter((item) => selectedForAi.has(item.id)).length
  const allVisibleSelected = visible.length > 0 && selectedVisibleCount === visible.length
  const hiddenSelectedCount = selectedAiItems.length - selectedVisibleCount

  const toggleSelected = (id: string, on: boolean) =>
    setSelectedForAi((current) => {
      const next = new Set(current)
      if (on) next.add(id)
      else next.delete(id)
      return next
    })

  // 只作用在目前篩選出來的商品；部分選取時先全選，再點一次才全部取消。
  const toggleAllVisible = () =>
    setSelectedForAi((current) => {
      const next = new Set(current)
      for (const item of visible) {
        if (allVisibleSelected) next.delete(item.id)
        else next.add(item.id)
      }
      return next
    })

  const finishSelecting = () => {
    setSelecting(false)
    setAiSheetOpen(false)
    setCompareDialogOpen(false)
    const next = new URLSearchParams(params)
    next.delete('select')
    next.delete('action')
    setParams(next, { replace: true })
  }

  const startSelecting = () => {
    setSelecting(true)
    const next = new URLSearchParams(params)
    next.set('select', '1')
    // 選取模式只在條列模式提供：在手帳模式按「選取」時切回條列
    if (view === 'book') { next.delete('view'); setSavedView('list'); saveView('list') }
    setParams(next, { replace: true })
  }

  const changeView = (next: WishView) => {
    setSavedView(next)
    saveView(next)
    const p = new URLSearchParams(params)
    if (next === 'book') p.set('view', 'book')
    else p.delete('view')
    setParams(p, { replace: true })
  }

  const onAiCopied = ({ ok, count }: { ok: boolean; count: number }) =>
    setToast(ok ? { tone: 'success', text: `已複製 ${count} 件商品的整理文字，可以貼到 AI。` } : { tone: 'error', text: '瀏覽器沒有允許自動複製，請在預覽文字上全選後手動複製。' })

  // 桌面版沒有指定時預設選第一件；手機版只在有 ?item= 時顯示詳細。
  const selected = (items ?? []).find((item) => item.id === selectedParam) ?? visible[0] ?? null
  const insights = useMemo(() => (selected ? wishInsights(selected, closet) : null), [selected, closet])
  const insightsById = useMemo(() => Object.fromEntries(visible.map((item) => [item.id, wishInsights(item, closet)])), [visible, closet])

  const replaceItem = (item: WishlistItem) => setItems((list) => (list ?? []).map((entry) => (entry.id === item.id ? item : entry)))

  const run = async (action: () => Promise<void>) => {
    setSaving(true)
    try {
      await action()
    } catch (error) {
      setToast({ tone: 'error', text: error instanceof Error ? `沒有儲存成功：${error.message}` : '沒有儲存成功，請稍後再試。' })
    } finally {
      setSaving(false)
    }
  }

  const onCreate = (input: WishlistInput) =>
    run(async () => {
      const { item, demo } = await createWishlistItem(input)
      setItems((list) => [item, ...(list ?? [])])
      setDialog(null)
      updateParams({ status: matchesTab(item, tab) ? tab : 'all', item: item.id })
      setToast({ tone: 'success', text: `已加入選購清單${demoSuffix(demo)}` })
    })

  const onUpdate = (id: string, input: WishlistInput) =>
    run(async () => {
      const { item, demo } = await updateWishlistItem(id, input)
      replaceItem(item)
      setDialog(null)
      setToast({ tone: 'success', text: `已儲存變更${demoSuffix(demo)}` })
    })

  const onStatus = (item: WishlistItem, status: WishlistInput['status']) => {
    // 「準備購買」由預覽面板的購買明細選擇器（B28）按確定才寫入；還在採購籃裡卻要改狀態，先問要不要移出
    if (status === 'ready') return
    if (item.status === 'ready') { setDialog({ kind: 'leaveBasket', item, next: status }); return }
    return run(async () => {
      const { demo } = await setWishlistStatus(item.id, status)
      replaceItem({ ...item, status })
      setToast({ tone: 'success', text: `「${item.name}」改為${WISH_STATUS[status].label}${demoSuffix(demo)}` })
    })
  }

  const onCompareMembership = (item: WishlistItem, groupId: string, included: boolean) =>
    run(async () => {
      const currentMemberships = compareMemberships[item.id] ?? []
      const alreadyIncluded = currentMemberships.some((entry) => entry.groupId === groupId)
      if (included) await addWishlistItemsToCompare(groupId, [item.id])
      else await removeWishlistItemFromCompare(groupId, item.id)
      const group = compareGroups.find((entry) => entry.id === groupId)
      setCompareMemberships((current) => {
        const next = { ...current }
        const membership = current[item.id] ?? []
        next[item.id] = included
          ? [...membership.filter((entry) => entry.groupId !== groupId), { groupId, groupName: group?.name ?? '' }]
          : membership.filter((entry) => entry.groupId !== groupId)
        return next
      })
      const count = currentMemberships.length + (included && !alreadyIncluded ? 1 : !included && alreadyIncluded ? -1 : 0)
      setToast({ tone: 'success', text: included ? `已加入 ${count} 個比較。` : `已從比較移除，目前在 ${Math.max(0, count)} 個比較中。` })
    })

  const onCreateCompareFromItem = (item: WishlistItem) =>
    run(async () => {
      const part = item.primaryPart ?? item.slot
      const type = garmentTypeOf(item)
      const label = type ? garmentLengthName(type.id, item.garmentLength) ?? type.label : SLOT_META[part].label
      const { group, demo } = await createCompareWithItems(`${label} 1 件`, [item.id])
      setToast({ tone: 'success', text: `已建立「${group.name}」${demoSuffix(demo)}` })
      navigate(`/wishlist/compare/${group.id}`)
    })

  const onBought = (item: WishlistItem, purchase: { purchaseDate: string; paidPrice: number | null; colorFamilies: string[] }) =>
    run(async () => {
      const { itemIds, demo } = await markWishlistBought(item.id, purchase)
      replaceItem({ ...item, status: 'bought', boughtItemId: itemIds[0], boughtItemIds: itemIds })
        setSelectedForAi((current) => { const next = new Set(current); next.delete(item.id); return next })
      setDialog(null)
      setCloset((await fetchClosetItems().catch(() => null)) ?? closet)
      setToast({ tone: 'success', text: `已建立 ${itemIds.length} 件衣物，選購紀錄保留在「已購買」${demoSuffix(demo)}` })
    })

  const onDelete = (item: WishlistItem) =>
    run(async () => {
      const { demo } = await deleteWishlistItem(item.id)
      setItems((list) => (list ?? []).filter((entry) => entry.id !== item.id))
      setDialog(null)
      if (selectedParam === item.id) updateParams({ item: null }, true)
      setToast({ tone: 'success', text: `已刪除「${item.name}」${demoSuffix(demo)}` })
    })

  // 選取模式時手機不顯示詳細，只留列表、工具列與整理面板。
  const showDetailOnMobile = !selecting && !!selectedParam && !!selected
  const floatHidden = selecting || !!dialog || compareDialogOpen || aiSheetOpen || shopping.open
  const showAiAside = selecting && !isMobile

  // 桌機（≥1024）：清單欄與詳情欄各自捲動，工作區撐滿視窗剩下的高度
  const bodyRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLElement>(null)
  const hasItems = !!items && items.length > 0
  useFillViewport(bodyRef, hasItems)
  // 手帳模式只在桌機（≥1024）；選取模式固定條列
  const bookMode = view === 'book' && isDesktop && !selecting
  const visibleIds = useMemo(() => visible.map((item) => item.id), [visible])
  // 手帳的索引依部位分組，翻頁順序跟著索引
  const bookGroups = useMemo(() => SLOTS.map((slot) => ({ part: slot.slot, items: visible.filter((item) => partOf(item) === slot.slot) })).filter((group) => group.items.length > 0), [visible])
  const bookIds = useMemo(() => bookGroups.flatMap((group) => group.items.map((item) => item.id)), [bookGroups])
  const focusCard = (id: string) => listRef.current?.querySelector<HTMLElement>(`[data-wish-id="${CSS.escape(id)}"]`)
  const nav = useListDetailNav({
    ids: bookMode ? bookIds : visibleIds,
    horizontal: bookMode,
    currentId: selected?.id ?? null,
    enabled: hasItems && !selecting && !dialog && !compareDialogOpen && !shopping.open && !isMobile,
    listRef,
    onSelect: (id, { focus }) => {
      updateParams({ item: id }, true)
      const card = focusCard(id)
      card?.scrollIntoView({ block: 'nearest' })
      if (focus) card?.focus()
    },
  })
  const currentOutOfView = useOutOfView(listRef, selecting ? null : selected?.id ?? null, hasItems && !isMobile && !bookMode)
  // 切到手帳或資料載入完成時，索引捲到目前這件
  useEffect(() => {
    if (bookMode && selected) focusCard(selected.id)?.scrollIntoView({ block: 'nearest' })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 只在切換模式、資料載入完成時捲一次；之後換件由上下件自己捲
  }, [bookMode, hasItems])

  const noMatch = <PageState icon="wish" tone="oat" compact title={searchQuery ? '找不到符合的商品' : '沒有符合篩選的商品'} description={searchQuery ? `沒有符合「${searchQuery}」的選購商品，請試試名稱、店家、品牌或商品編號。` : '換個狀態、部位或類型看看，或把新的候選加進來。'} action={<Button variant="secondary" onClick={() => setParams(new URLSearchParams(view === 'book' ? { view: 'book' } : undefined), { replace: true })}>{searchQuery ? '清除搜尋與篩選' : '清除篩選'}</Button>} />
  const detailProps = selected && insights ? {
    item: selected,
    insights,
    busy: saving,
    compareGroups,
    compareGroupIds: (compareMemberships[selected.id] ?? []).map((entry) => entry.groupId),
    preferredSize: chosenSizeFor(selected.id, compareGroups, compareLinks),
    onBought: () => setDialog({ kind: 'bought', item: selected }),
    onStatus: (status: WishlistInput['status']) => void onStatus(selected, status),
    onPutInBasket: (lines: BuyLine[]) => shopping.putInBasket(selected, lines),
    onTakeOut: () => void shopping.takeOutOfBasket(selected),
    onCompareToggle: (groupId: string, included: boolean) => void onCompareMembership(selected, groupId, included),
    onNewCompare: () => void onCreateCompareFromItem(selected),
  } : null

  return (
    <div className={`wishlist-page flex flex-col gap-5 [--float-actions-bottom:calc(154px+env(safe-area-inset-bottom))] md:pb-20 lg:pb-0 ${selecting ? 'pb-44' : 'pb-24'}`}>
      <WishlistBar mobileHidden={showDetailOnMobile}>
        {isDesktop && items && items.length > 0 && !selecting && (
          <div role="group" aria-label="閱讀模式" className="inline-flex flex-none rounded-tile border-[1.5px] border-dashed border-line-strong p-[3px]">
            {([['list', 'list', '條列'], ['book', 'diary', '手帳']] as const).map(([key, icon, label]) => (
              <button key={key} type="button" aria-pressed={view === key} onClick={() => changeView(key)} title={`${label}模式`} className={`inline-flex min-h-9 min-w-10 items-center justify-center gap-1.5 rounded-[9px] border-0 px-2 text-[13px] xl:px-3 font-medium ${view === key ? 'bg-oat-soft text-oat-ink' : 'bg-transparent text-ink-2 hover:bg-tile'}`}>
                <Icon name={icon} size={18} />
                {/* 1024–1279 只留圖示，頁首才排得下一行 */}
                <span className="sr-only xl:not-sr-only">{label}</span>
              </button>
            ))}
          </div>
        )}
        {items && (
          <span className="font-num text-sm text-ink-2 tabular">
            進行中 {active.length} 件・預估合計 {formatNT(activeTotal)}
          </span>
        )}
        {items && items.length > 0 && (
          <search aria-label="搜尋選購清單" className="wishlist-page__search order-3 w-full md:order-none md:ml-auto md:w-auto md:flex-1 md:max-w-[360px]">
            <label htmlFor="wishlist-search" className="sr-only">搜尋商品名稱、店家、品牌、商品編號或備註</label>
            <span className="flex min-h-11 items-center gap-2 rounded-btn border-[1.5px] border-line-strong bg-card px-3 focus-within:border-mist-deep focus-within:ring-2 focus-within:ring-mist-soft">
              <Icon name="search" size={18} className="flex-none text-ink-3" />
              <input
                id="wishlist-search"
                type="search"
                name="q"
                value={searchDraft}
                onChange={(event) => {
                  if (composingRef.current || (event.nativeEvent as InputEvent).isComposing) setSearchDraft(event.target.value)
                  else updateSearch(event.target.value)
                }}
                onCompositionStart={() => { composingRef.current = true }}
                onCompositionEnd={(event) => {
                  composingRef.current = false
                  updateSearch(event.currentTarget.value)
                }}
                placeholder="搜尋名稱、店家、品牌或編號"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="search"
                className="min-w-0 flex-1 border-0 bg-transparent text-base text-ink outline-none placeholder:text-ink-3 [&::-webkit-search-cancel-button]:appearance-none"
              />
              {searchDraft && <button type="button" onClick={() => updateSearch('')} aria-label="清除搜尋" className="flex size-8 flex-none items-center justify-center rounded-full text-ink-2 hover:bg-tile"><Icon name="x" size={16} /></button>}
            </span>
          </search>
        )}
        <div className="wishlist-page__actions ml-auto flex items-center gap-2">
          {items && items.length > 0 && (
            <Button variant={selecting ? 'ghost' : 'secondary'} aria-pressed={selecting} className={selecting ? 'md:hidden' : ''} onClick={() => (selecting ? finishSelecting() : startSelecting())}>
              {selecting ? '完成' : <><Icon name="check" size={18} />選取</>}
            </Button>
          )}
          <Button variant="oat" className="hidden md:inline-flex" onClick={() => setDialog({ kind: 'create' })}>
            <Icon name="plus" size={18} />
            加入選購
          </Button>
        </div>
      </WishlistBar>

      {items && items.length > 0 && (
        <WishlistFilters
          className={showDetailOnMobile ? 'hidden md:flex' : 'flex'}
          status={tab}
          facets={facets}
          statusCounts={counts}
          partCounts={partCounts}
          typeCounts={typeCounts}
          lengthCounts={lengthCounts}
          onStatus={(status) => updateParams({ status, item: null }, true)}
          onFacets={(next) => updateParams({ facets: next, item: null }, true)}
        />
      )}

      {selecting && items && items.length > 0 && (
        <div role="toolbar" aria-label="選取" className="wishlist-select-bar fixed inset-x-3 bottom-[calc(72px+env(safe-area-inset-bottom)+12px)] z-20 flex items-center gap-1 rounded-[16px] bg-ink py-1.5 pr-1.5 pl-0.5 text-paper shadow-float md:sticky md:inset-x-auto md:top-2 md:bottom-auto md:z-10 md:rounded-card md:pr-2 md:pl-1 md:shadow-none">
          <Checkbox
            tone="dark"
            checked={allVisibleSelected}
            indeterminate={selectedVisibleCount > 0 && !allVisibleSelected}
            disabled={visible.length === 0}
            onCheckedChange={toggleAllVisible}
            label={`全選目前篩選的 ${visible.length} 件`}
          />
          <span className="min-w-0 text-[13px] leading-snug md:text-sm md:font-medium">
            全選{isMobile ? '' : '目前'} <b className="font-num tabular">{visible.length}</b> 件
            {isMobile && <span className="block text-[11px] opacity-75">已選 {selectedAiItems.length}</span>}
          </span>
          {!isMobile && (
            <>
              <span aria-hidden="true" className="mx-2.5 h-5 w-px bg-paper/30" />
              <span className="text-sm" aria-live="polite">
                已選 <b className="font-num tabular">{selectedAiItems.length}</b> 件
                {hiddenSelectedCount > 0 && <span className="text-xs opacity-75">（{hiddenSelectedCount} 件不在目前篩選中）</span>}
              </span>
              <Button type="button" variant="oat" disabled={!selectedAiItems.length} onClick={() => setCompareDialogOpen(true)}><Icon name="wish" size={17} />比較 {selectedAiItems.length} 件</Button>
              <button type="button" disabled={!selectedAiItems.length} onClick={() => setSelectedForAi(new Set())} className="h-11 rounded-btn bg-transparent px-2.5 text-[13px] font-medium text-mist-soft disabled:opacity-50">清除</button>
              <Button variant="ghost" className="ml-auto h-10 border-paper/40 text-paper hover:bg-ink-2" onClick={finishSelecting}>完成選取</Button>
            </>
          )}
          {isMobile && (
            <div className="ml-auto flex min-w-0 gap-1">
              <Button variant="secondary" className="h-10 min-w-0 px-2 text-xs" disabled={!selectedAiItems.length} onClick={() => setCompareDialogOpen(true)}>比較 {selectedAiItems.length}</Button>
              <Button variant="oat" className="h-10 min-w-0 px-2 text-xs" disabled={!selectedAiItems.length} onClick={() => setAiSheetOpen(true)}><Icon name="copy" size={16} />整理給 AI</Button>
            </div>
          )}
        </div>
      )}

      {!items && !loadError && <LoadingState label="正在整理選購清單…" />}
      {loadError && (
        <div role="alert">
          <PageState icon="alert" tone="rose" compact title="選購清單暫時打不開" description="資料讀取沒有成功，清單內容不會被更動。確認連線後可以再試一次。" action={<Button variant="secondary" onClick={retry}>重新載入</Button>} />
        </div>
      )}

      {items && items.length === 0 && (
        <PageState
          icon="wish"
          tone="rose"
          title="還沒有想買的東西"
          description="逛網拍看到猶豫的衣服，先貼上網址存起來，再和衣櫃裡的單品比比看。"
          action={<Button variant="primary" onClick={() => setDialog({ kind: 'create' })}><Icon name="plus" />加入第一件選購</Button>}
        />
      )}

      {items && items.length > 0 && (
        <div ref={bodyRef} className="wishlist-page__body flex flex-wrap items-start gap-6 lg:h-[calc(100dvh-var(--wl-body-top,0px)-16px)] lg:min-h-[420px] lg:flex-nowrap lg:items-stretch">
          {bookMode ? (visible.length === 0 ? <div className="min-w-0 flex-1">{noMatch}</div> : <>
            <WishIndexRail groups={bookGroups} currentId={selected?.id ?? null} railRef={listRef} onSelect={(id) => updateParams({ item: id }, !!selectedParam)} />
            {selected && detailProps && (
              <WishSpread
                itemId={selected.id}
                index={nav.index}
                total={nav.total}
                part={partOf(selected)}
                parts={bookGroups.map((group) => group.part)}
                onPrev={nav.prev}
                onNext={nav.next}
                onJumpPart={(part) => { const first = bookGroups.find((group) => group.part === part)?.items[0]; if (first) { updateParams({ item: first.id }, true); focusCard(first.id)?.scrollIntoView({ block: 'nearest' }) } }}
                left={<WishPhotos key={selected.id} item={selected} variant="page" />}
                right={
                  <div className="flex flex-col gap-5">
                    <div className="-mr-5 flex items-center justify-end gap-1">
                      <DetailTools item={selected} busy={saving} onEdit={() => setDialog({ kind: 'edit', item: selected })} onStatus={detailProps.onStatus} onDelete={() => setDialog({ kind: 'delete', item: selected })} />
                    </div>
                    <div className="-mt-2 flex min-w-0 flex-col gap-2.5"><WishInfo item={selected} /></div>
                    <WishDecision key={selected.id} {...detailProps} />
                  </div>
                }
              />
            )}
          </>) : <>
          <section ref={listRef} aria-label="商品列表" className={`wishlist-page__list ${showDetailOnMobile ? 'hidden md:flex' : 'flex'} relative min-w-0 flex-[1_1_360px] flex-col gap-3 md:max-w-[500px] lg:overflow-y-auto lg:overscroll-contain lg:p-1 lg:pb-6 lg:[&>*]:flex-none`}>
            {visible.length === 0 && noMatch}
            {visible.map((item) => (
              <WishCard
                key={item.id}
                item={item}
                current={!selecting && selected?.id === item.id}
                similar={insightsById[item.id]?.comparison.conclusion === 'very'}
                selecting={selecting}
                checked={item.status !== 'bought' && selectedForAi.has(item.id)}
                selectable={item.status !== 'bought'}
                onToggle={(on) => toggleSelected(item.id, on)}
                onSelect={() => updateParams({ item: item.id }, !!selectedParam)}
              />
            ))}
            {selecting && <p className="m-0 text-xs leading-[1.7] text-ink-2">選取模式下點整張卡片就是勾選；按「完成選取」回到一般模式，點卡片才會打開詳情。</p>}
            {currentOutOfView && selected && (
              <button
                type="button"
                onClick={() => focusCard(selected.id)?.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })}
                className="sticky bottom-1 z-10 mx-auto mt-auto hidden min-h-10 max-w-full items-center gap-1.5 rounded-full border-0 bg-ink px-4 text-[13px] text-paper shadow-float lg:inline-flex"
              >
                <Icon name={currentOutOfView === 'above' ? 'layerUp' : 'layerDown'} size={16} />
                回到目前這件：<span className="max-w-[220px] truncate font-medium">{selected.name}</span>
              </button>
            )}
          </section>

          {showAiAside && (
            <aside aria-labelledby="wishlist-ai-title" className="wishlist-page__ai-aside min-w-0 flex-[1_1_440px] rounded-card bg-card p-5 shadow-paper md:sticky md:top-16 md:max-w-[560px] lg:static lg:mb-1 lg:overflow-y-auto lg:overscroll-contain">
              <WishlistAiPanel
                items={selectedAiItems}
                closet={closet}
                body={bodyData.body}
                bodyProfile={bodyData.bodyProfile}
                allowBody={bodyData.allowBody}
                include={aiInclude}
                onIncludeChange={setAiInclude}
                onCopied={onAiCopied}
              />
            </aside>
          )}

          {!selecting && selected && detailProps && (
            <WishDetail
              key={selected.id}
              {...detailProps}
              className={showDetailOnMobile ? 'flex' : 'hidden md:flex'}
              pager={{ index: nav.index, total: nav.total, onPrev: nav.prev, onNext: nav.next }}
              onBack={() => updateParams({ item: null })}
              onEdit={() => setDialog({ kind: 'edit', item: selected })}
              onDelete={() => setDialog({ kind: 'delete', item: selected })}
            />
          )}
          </>}
        </div>
      )}

      {/* 手機：底部固定主要按鈕（選取模式改由選取工具列取代） */}
      {items && !showDetailOnMobile && !selecting && (
        <div className="fixed inset-x-0 bottom-[calc(72px+env(safe-area-inset-bottom))] z-20 border-t-[1.5px] border-dashed border-line-strong bg-paper p-3 md:hidden">
          <Button variant="oat" className="w-full" onClick={() => setDialog({ kind: 'create' })}>
            <Icon name="plus" />
            加入選購
          </Button>
        </div>
      )}

      {selecting && isMobile && aiSheetOpen && (
        <dialog
          ref={(element) => { if (element && !element.open) element.showModal() }}
          aria-labelledby="wishlist-ai-title"
          onClose={() => setAiSheetOpen(false)}
          onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close() }}
          className="wishlist-ai-sheet fixed inset-x-0 top-auto bottom-0 m-0 max-h-[88dvh] w-full max-w-none flex-col gap-3 overflow-y-auto rounded-t-[22px] border-0 bg-card px-4 pt-2 pb-7 text-ink shadow-sheet backdrop:bg-scrim open:flex"
        >
          <span aria-hidden="true" className="mx-auto h-1 w-10 flex-none rounded-sm bg-line-strong" />
          <WishlistAiPanel
            items={selectedAiItems}
            closet={closet}
            body={bodyData.body}
            bodyProfile={bodyData.bodyProfile}
            allowBody={bodyData.allowBody}
            include={aiInclude}
            onIncludeChange={setAiInclude}
            onCopied={(result) => { onAiCopied(result); if (result.ok) setAiSheetOpen(false) }}
            onClose={() => setAiSheetOpen(false)}
          />
        </dialog>
      )}

      {selecting && compareDialogOpen && <CompareSelectionDialog selectedItems={selectedAiItems} onClose={finishSelecting} onToast={(text) => setToast({ tone: 'success', text })} />}

      {(dialog?.kind === 'create' || dialog?.kind === 'edit') && (
        <WishlistForm
          key={dialog.kind === 'edit' ? dialog.item.id : 'new'}
          item={dialog.kind === 'edit' ? dialog.item : undefined}
          saving={saving}
          onCancel={() => setDialog(null)}
          onSubmit={(input) => void (dialog.kind === 'edit' ? onUpdate(dialog.item.id, input) : onCreate(input))}
          onDelete={dialog.kind === 'edit' ? () => setDialog({ kind: 'delete', item: dialog.item }) : undefined}
        />
      )}
      {dialog?.kind === 'bought' && <BoughtDialog key={dialog.item.id} item={dialog.item} saving={saving} onCancel={() => setDialog(null)} onConfirm={(purchase) => void onBought(dialog.item, purchase)} />}
      {dialog?.kind === 'leaveBasket' && (
        <DestructiveActionDialog
          title="要把它移出採購籃嗎？"
          description={`「${dialog.item.name}」目前在採購籃裡（${buyQty(effectiveBuyLines(dialog.item))} 件）。移出後件數和顏色會清空，狀態改為${WISH_STATUS[dialog.next].label}。`}
          confirmLabel="移出採購籃"
          cancelLabel="先不要"
          onCancel={() => setDialog(null)}
          onConfirm={() => { const { item, next } = dialog; setDialog(null); void shopping.takeOutOfBasket(item, next) }}
        />
      )}
      {dialog?.kind === 'delete' && (
        <DestructiveActionDialog
          title={`永久刪除「${dialog.item.name}」？`}
          description={
            dialog.item.status === 'bought'
              ? '只會刪除這筆選購紀錄與它的照片，已放進衣櫃的衣物不受影響。刪除後無法復原。'
              : '商品資料與照片會一起刪除，用到它的搭配會少一件。只是暫時不想買的話，可以改成「放棄購買」，資料會保留。'
          }
          confirmLabel="永久刪除"
          secondaryAction={isActiveWish(dialog.item) ? { label: '改成放棄購買', onClick: () => { const item = dialog.item; setDialog(null); void onStatus(item, 'dropped') } } : undefined}
          onCancel={() => setDialog(null)}
          onConfirm={() => void onDelete(dialog.item)}
        />
      )}
      <FloatActions hidden={floatHidden} basket={{ qty: shopping.basket.qty, onOpen: () => shopping.setOpen(true) }} />
      {shopping.open && <ShoppingBasket basket={shopping.basket} target={shopping.target} mobile={isMobile} saving={shopping.saving} onClose={() => shopping.setOpen(false)} onTarget={(value) => void shopping.changeTarget(value)} onAdjust={(item, lines) => shopping.putInBasket(item, lines)} onRemove={(item) => void shopping.takeOutOfBasket(item)} onBought={(input) => void shopping.markBought(input)} onCopied={(ok) => setToast(ok ? { tone: 'success', text: '採購清單已複製。' } : { tone: 'error', text: '無法複製，請再試一次。' })} />}
      <Toast message={toast} onClose={closeToast} />
    </div>
  )
}

function WishCard({
  item,
  current,
  similar,
  selecting,
  checked,
  selectable,
  onToggle,
  onSelect,
}: {
  item: WishlistItem
  current: boolean
  similar: boolean
  /** 選取模式：整張卡片就是勾選，不開詳情 */
  selecting: boolean
  checked: boolean
  selectable: boolean
  onToggle: (checked: boolean) => void
  onSelect: () => void
}) {
  const status = WISH_STATUS[item.status]
  const colorNames = item.colors?.map((color) => color.name).filter(Boolean).join('、')
  const meta = [item.brand ?? item.shop, item.size, colorNames ? `顏色 ${colorNames}` : null, item.priority ? `優先 ${PRIORITY_LABEL[item.priority]}` : null].filter(Boolean).join(' · ')
  const flatText = flatMeasurementText(item)
  const flatSummary = flatText ? `平放尺寸 ${flatText} cm` : null
  // 清單卡片只寫前兩種：「聚酯 85%・彈性 15%」
  const materialSummary = materialMixText(materialMix(item), { limit: 2, short: true })
  const type = garmentTypeOf(item)
  const typeLabel = type ? garmentLengthName(type.id, item.garmentLength) ?? type.label : null
  const partTag = `${SLOT_META[partOf(item)].label}${typeLabel ? `・${typeLabel}` : ''}`
  const cardBase = 'wish-card relative flex w-full gap-3.5 overflow-hidden rounded-card p-3 text-left text-ink'
  const content = (
    <>
      <span aria-hidden="true" className="wish-card__wash absolute -right-[18px] -bottom-[18px] size-16 rounded-[16px] mix-blend-multiply" style={{ background: SLOT_META[item.slot].wash, rotate: '12deg' }} />
      <span className="wish-card__thumb flex aspect-[4/5] w-[88px] flex-none items-center justify-center rounded-btn bg-rose-soft">
        <ItemImage name={item.name} cutoutUrl={item.cutoutUrl} shape={item.shape} colorHex={item.colorHex} className="h-[78%] w-[78%]" />
      </span>
      <span className="wish-card__info relative flex min-w-0 flex-1 flex-col justify-center gap-1.5">
        <span className="flex justify-between gap-2.5">
          <span className="min-w-0 text-[15px] font-medium">{item.name}</span>
          <span className="flex-none font-num text-[15px] font-bold tabular">{formatNT(item.price)}</span>
        </span>
        {meta && <span className="truncate text-xs text-ink-2">{meta}</span>}
        {materialSummary && <span className="truncate text-[11px] text-ink-2">{materialSummary}</span>}
        {flatSummary && <span className="line-clamp-2 text-[11px] leading-5 text-ink-2">{flatSummary}</span>}
        <span className="flex flex-wrap gap-1.5">
          <span className="inline-flex h-6 items-center rounded-full bg-oat-soft px-2.5 text-xs font-medium text-oat-ink">{partTag}</span>
          <span className={`inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium ${status.className}`}>
            <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
            {status.label}
          </span>
          {similar && isActiveWish(item) && <span className="inline-flex h-6 items-center rounded-full bg-rose-soft px-2.5 text-xs font-medium text-rose-ink">與現有單品相似</span>}
        </span>
      </span>
    </>
  )
  const dropped = item.status === 'dropped' ? 'opacity-70' : ''

  if (selecting) {
    return (
      <label className={`${cardBase} wish-card--select group/checkbox ${selectable ? 'cursor-pointer' : 'cursor-not-allowed opacity-65'} ${checked ? 'bg-card-selected shadow-[inset_0_0_0_2px_var(--color-ink)]' : 'bg-card shadow-paper'} ${dropped} has-[input:focus-visible]:outline-[2.5px] has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-mist-deep`}>
        <input type="checkbox" checked={checked} disabled={!selectable} onChange={(event) => onToggle(event.target.checked)} aria-label={`選取「${item.name}」`} className="sr-only" />
        <CheckboxMark checked={checked} disabled={!selectable} halo className="wish-card__check -ml-2 self-center md:absolute md:top-0 md:left-0 md:z-10 md:ml-0 md:self-auto" />
        {content}
      </label>
    )
  }

  return (
    <button
      type="button"
      onClick={onSelect}
      data-wish-id={item.id}
      aria-current={current ? 'true' : undefined}
      className={`${cardBase} bg-card ${current ? 'border-2 border-ink' : 'border-[1.5px] border-dashed border-line-strong hover:border-ink-3'} ${dropped}`}
    >
      {content}
    </button>
  )
}

type DecisionProps = {
  item: WishlistItem
  insights: ReturnType<typeof wishInsights>
  busy: boolean
  compareGroups: CompareGroup[]
  compareGroupIds: string[]
  onBought: () => void
  onStatus: (status: WishlistInput['status']) => void
  onPutInBasket: (lines: BuyLine[]) => Promise<boolean>
  onTakeOut: () => void
  preferredSize?: string
  onCompareToggle: (groupId: string, included: boolean) => void
  onNewCompare: () => void
}

function WishDetail({
  className,
  onBack,
  onEdit,
  onDelete,
  pager,
  ...decision
}: DecisionProps & {
  className: string
  onBack: () => void
  onEdit: () => void
  onDelete: () => void
  /** 桌機詳情頂部的上一件／下一件；index 為 -1 表示目前這件不在篩選結果中 */
  pager?: { index: number; total: number; onPrev?: () => void; onNext?: () => void }
}) {
  const { item, busy, onStatus } = decision

  return (
    <section aria-label="商品詳細" className={`${className} relative min-w-0 flex-[1.4_1_520px] flex-col gap-5 lg:overflow-y-auto lg:overscroll-contain lg:px-1 lg:pt-3 lg:pb-24 lg:[&>*]:flex-none`}>
      {/* 手機返回列 */}
      <div className="-mx-4 -mt-7 flex items-center gap-2 border-b-[1.5px] border-dashed border-line-strong px-2 py-2.5 md:hidden">
        <button type="button" onClick={onBack} aria-label="返回選購清單" className="flex size-11 items-center justify-center rounded-btn bg-transparent text-ink">
          <Icon name="back" />
        </button>
        <span className="min-w-0 flex-1 truncate font-hd text-lg">{item.name}</span>
        <OpenFullPageLink itemId={item.id} iconOnly />
        <WishItemMoreMenu item={item} disabled={busy} onDrop={() => onStatus('dropped')} onReconsider={() => onStatus('considering')} onDelete={onDelete} />
      </div>

      <div className="relative flex flex-col gap-5 rounded-[18px] bg-card p-4 shadow-paper sm:p-[22px]">
        {/* 手機沒有頂部固定列，紙膠帶貼在卡片上 */}
        <span aria-hidden="true" className="absolute -top-2.5 left-10 z-20 h-[22px] w-[84px] rounded-[2px] bg-rose-wash mix-blend-multiply md:hidden" style={{ rotate: '-4deg' }} />
        {/* 桌機頂部固定列：上方多一條 12px 紙底，捲動時遮住底下內容，紙膠帶也跟著固定在最上方 */}
        <div className="sticky top-0 z-10 -mx-4 -mt-7 hidden bg-paper pt-3 sm:-mx-[22px] sm:-mt-[34px] md:block lg:-top-3">
          <span aria-hidden="true" className="absolute top-0.5 left-10 z-10 h-[22px] w-[84px] rounded-[2px] bg-rose-wash mix-blend-multiply" style={{ rotate: '-4deg' }} />
          {/* 上一件／下一件；右側開完整頁面（新分頁）、編輯、⋯（放棄購買、刪除） */}
          <div className="flex items-center gap-1 rounded-t-[18px] border-b-[1.5px] border-dashed border-line-strong bg-card px-2 py-1.5">
            {pager && pager.total > 0 && (
              <div role="group" aria-label="切換商品" className="flex items-center">
                <button type="button" onClick={pager.onPrev} disabled={!pager.onPrev} aria-label="上一件（K）" title="上一件（K）" className="flex size-11 items-center justify-center rounded-btn bg-transparent text-ink-2 hover:bg-tile disabled:opacity-35 disabled:hover:bg-transparent">
                  <Icon name="down" size={20} className="rotate-180" />
                </button>
                <span aria-live="polite" className="min-w-14 text-center font-num text-[13px] text-ink-2 tabular">{pager.index >= 0 ? `${pager.index + 1} / ${pager.total}` : `— / ${pager.total}`}</span>
                <button type="button" onClick={pager.onNext} disabled={!pager.onNext} aria-label="下一件（J）" title="下一件（J）" className="flex size-11 items-center justify-center rounded-btn bg-transparent text-ink-2 hover:bg-tile disabled:opacity-35 disabled:hover:bg-transparent">
                  <Icon name="down" size={20} />
                </button>
              </div>
            )}
            <span className="flex-1" />
            <DetailTools item={item} busy={busy} onEdit={onEdit} onStatus={onStatus} onDelete={onDelete} />
          </div>
        </div>

        <div className="flex flex-wrap gap-[22px]">
          <WishPhotos item={item} variant="card" />
          <div className="flex min-w-0 flex-[1_1_240px] flex-col gap-2.5">
            <WishInfo item={item} />
          </div>
        </div>

        <WishDecision {...decision} />
      </div>

      {/* 手機：底部固定主要按鈕 */}
      <div className="fixed inset-x-0 bottom-[calc(72px+env(safe-area-inset-bottom))] z-20 grid grid-cols-[1fr_2fr] gap-2 border-t-[1.5px] border-dashed border-line-strong bg-paper p-3 md:hidden">
        {item.status === 'bought' ? (
          <>
            <span />
            {item.boughtItemId ? <ButtonLink to={`/closet/${item.boughtItemId}`} variant="primary">到衣櫃查看</ButtonLink> : <ButtonLink to="/closet" variant="primary">到衣櫃查看</ButtonLink>}
          </>
        ) : (
          <>
            <Button variant="secondary" disabled={busy} onClick={onEdit}>編輯</Button>
            {item.status === 'dropped' ? (
              <Button variant="primary" disabled={busy} onClick={() => onStatus('considering')}>重新考慮</Button>
            ) : (
              <Button variant="primary" disabled={busy} onClick={decision.onBought}><Icon name="check" />移至已購買</Button>
            )}
          </>
        )}
      </div>
    </section>
  )
}

/** 開完整頁面（新分頁）、編輯、⋯（放棄購買、刪除）：條列詳情頂部列與手帳右頁共用 */
function DetailTools({ item, busy, onEdit, onStatus, onDelete }: { item: WishlistItem; busy: boolean; onEdit: () => void; onStatus: (status: WishlistInput['status']) => void; onDelete: () => void }) {
  return (
    <>
      <OpenFullPageLink itemId={item.id} />
      {item.status !== 'bought' && <Button variant="secondary" disabled={busy} onClick={onEdit} aria-label={`編輯「${item.name}」`} className="h-10 px-3 text-[13px]"><Icon name="edit" size={16} />編輯</Button>}
      <WishItemMoreMenu item={item} disabled={busy} onDrop={() => onStatus('dropped')} onReconsider={() => onStatus('considering')} onDelete={onDelete} />
    </>
  )
}

/**
 * 商品照片＋縮圖＋放大檢視。
 * card＝條列詳情左側 200px；page＝手帳左頁，主圖依可用高度縮放（4:5），下方縮圖。
 */
function WishPhotos({ item, variant }: { item: WishlistItem; variant: 'card' | 'page' }) {
  const [selectedPhotoId, setSelectedPhotoId] = useState<string | null>(null)
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null)
  const lightboxRef = useRef<HTMLDialogElement>(null)
  const photos = item.photos ?? []
  const selectedPhoto = photos.find((photo) => photo.id === selectedPhotoId) ?? photos.find((photo) => photo.isCover) ?? photos[0]
  const displayedImageUrl = selectedPhoto?.url ?? item.cutoutUrl
  const lightboxSlides = [
    ...photos.filter((photo) => photo.url).map((photo) => ({ id: photo.id, url: photo.url!, colorFamily: photoColorLabel(photo.colorFamily) })),
    ...(item.cutoutUrl && !photos.some((photo) => photo.url === item.cutoutUrl) ? [{ id: `cutout-${item.id}`, url: item.cutoutUrl, colorFamily: undefined }] : []),
  ]
  const currentLightboxSlide = lightboxIndex === null ? null : lightboxSlides[lightboxIndex] ?? null

  useEffect(() => {
    const dialog = lightboxRef.current
    if (lightboxIndex !== null && dialog && !dialog.open) dialog.showModal()
  }, [lightboxIndex])

  function showLightboxImage(url: string) {
    const index = lightboxSlides.findIndex((photo) => photo.url === url)
    if (index >= 0) setLightboxIndex(index)
  }

  function moveLightboxImage(direction: -1 | 1) {
    setLightboxIndex((current) => current === null || lightboxSlides.length < 2 ? current : (current + direction + lightboxSlides.length) % lightboxSlides.length)
  }

  function handleLightboxKeyDown(event: React.KeyboardEvent<HTMLDialogElement>) {
    if (lightboxIndex === null || lightboxSlides.length < 2) return
    if (event.key === 'ArrowLeft') { event.preventDefault(); moveLightboxImage(-1) }
    else if (event.key === 'ArrowRight') { event.preventDefault(); moveLightboxImage(1) }
  }

  const image = displayedImageUrl
    ? <button type="button" onClick={() => showLightboxImage(displayedImageUrl)} aria-label="放大查看商品圖片" className="flex size-full cursor-zoom-in items-center justify-center rounded-card bg-transparent p-0 focus-visible:outline-2 focus-visible:outline-mist-deep"><img src={displayedImageUrl} alt={`${item.name}商品圖片，點擊放大`} className="size-full rounded-card object-contain" /></button>
    : <ItemImage name={item.name} shape={item.shape} colorHex={item.colorHex} className="h-[74%] w-[74%]" />
  const thumbs = photos.length > 1 && <div role="group" aria-label="商品圖片" className={variant === 'page' ? 'flex flex-none flex-wrap justify-center gap-2' : 'mt-2 flex flex-wrap gap-2'}>{photos.map((photo, index) => <button key={photo.id} type="button" aria-label={`查看第 ${index + 1} 張商品圖片${photoColorLabel(photo.colorFamily) ? `，${photoColorLabel(photo.colorFamily)}色` : ''}`} aria-pressed={selectedPhoto?.id === photo.id} onClick={() => setSelectedPhotoId(photo.id)} className={`relative size-12 overflow-hidden rounded-sm border-[1.5px] bg-paper ${selectedPhoto?.id === photo.id ? 'border-ink' : 'border-line'}`}>{photo.url && <img src={photo.url} alt="" className="size-full object-cover" loading="lazy" />}{photoColorLabel(photo.colorFamily) && <span className="absolute inset-x-0 bottom-0 truncate bg-card/90 px-0.5 text-[8px]">{photoColorLabel(photo.colorFamily)}</span>}</button>)}</div>
  const lightbox = (
    <dialog
      ref={lightboxRef}
      aria-label="商品圖片放大檢視"
      onClose={() => setLightboxIndex(null)}
      onKeyDown={handleLightboxKeyDown}
      className="fixed inset-0 m-0 hidden h-dvh max-h-none w-screen max-w-none items-center justify-center border-0 bg-transparent p-4 open:flex backdrop:bg-scrim"
    >
      {currentLightboxSlide && <div className="relative flex max-h-full max-w-full items-center justify-center">
        <img src={currentLightboxSlide.url} alt={`${item.name}${currentLightboxSlide.colorFamily ? `・${currentLightboxSlide.colorFamily}` : ''}商品圖片`} className="max-h-[calc(100dvh-5rem)] max-w-[calc(100vw-2rem)] object-contain" />
        {lightboxSlides.length > 1 && <>
          <button type="button" aria-label="上一張圖片" onClick={() => moveLightboxImage(-1)} className="absolute left-2 top-1/2 flex size-12 -translate-y-1/2 items-center justify-center rounded-full bg-card/95 text-ink shadow-float sm:-left-16"><Icon name="back" size={24} /></button>
          <button type="button" aria-label="下一張圖片" onClick={() => moveLightboxImage(1)} className="absolute right-2 top-1/2 flex size-12 -translate-y-1/2 items-center justify-center rounded-full bg-card/95 text-ink shadow-float sm:-right-16"><Icon name="next" size={24} /></button>
          <p aria-live="polite" className="absolute -bottom-12 left-1/2 m-0 -translate-x-1/2 rounded-full bg-card/95 px-3 py-1 text-sm text-ink">第 {lightboxIndex! + 1} 張／共 {lightboxSlides.length} 張</p>
        </>}
        <button type="button" autoFocus aria-label="關閉圖片放大檢視" onClick={() => lightboxRef.current?.close()} className="absolute -right-2 -top-2 flex size-11 items-center justify-center rounded-full bg-card text-ink shadow-float"><Icon name="x" /></button>
      </div>}
    </dialog>
  )

  if (variant === 'page') {
    return (
      <>
        {/* 主圖依左頁可用高度縮放：高度取 100% 容器高或 125% 容器寬（4:5）較小者 */}
        <div className="grid min-h-0 flex-1 place-items-center [container-type:size]">
          <div className="relative flex aspect-[4/5] h-[min(100cqh,125cqw)] items-center justify-center rounded-card bg-rose-soft shadow-paper">
            <span aria-hidden="true" className="absolute -top-2.5 left-[30px] z-10 h-[22px] w-[84px] rounded-[2px] bg-washi-mist mix-blend-multiply" style={{ rotate: '-4deg' }} />
            {image}
          </div>
        </div>
        {thumbs}
        {lightbox}
      </>
    )
  }

  return (
    <div className="mx-auto w-[200px] flex-none sm:mx-0">
      <div className="flex aspect-[4/5] items-center justify-center rounded-card border-[1.5px] border-dashed border-rose-edge bg-rose-soft">
        {image}
      </div>
      {thumbs}
      {lightbox}
    </div>
  )
}

/** 狀態、名稱、價格、商品資訊、尺寸備註、平放尺寸、材質、筆記與其他欄位（條列詳情右欄與手帳右頁共用） */
function WishInfo({ item }: { item: WishlistItem }) {
  const sizeEntries = flatMeasurementEntries(item)
  const status = WISH_STATUS[item.status]
  const added = formatAddedDate(item.createdAt)
  const facts = [item.brand ?? item.shop, item.size ? `預計尺寸 ${item.size}` : null, added ? `加入於 ${added}` : null].filter(Boolean).join('・')
  const extra = [
    item.shipping !== undefined ? ['運費', item.shipping === 0 ? '免運' : formatNT(item.shipping)] : null,
    item.brand && item.shop !== item.brand ? ['店家', item.shop] : null,
    item.returnPolicy ? ['退換貨', item.returnPolicy] : null,
    (item.colors?.length ? item.colors.map((color) => color.name).join('、') : item.colorName) ? ['顏色', item.colors?.map((color) => color.name).join('、') ?? item.colorName!] : null,
  ].filter((entry): entry is [string, string] => !!entry)

  return (
    <>
      <span className={`inline-flex h-6 items-center gap-1.5 self-start rounded-full px-2.5 text-xs font-medium ${status.className}`}>
        <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
        {status.label}
      </span>
      <h2 className="m-0 font-hd text-[28px] leading-[1.3]">{item.name}</h2>
      <div className="flex flex-wrap items-baseline gap-3">
        <span className="font-num text-[26px] font-bold tabular">{formatNT(item.price)}</span>
      </div>
      {facts && <span className="text-[13px] text-ink-2">{facts}</span>}
      {!!item.features?.length && <div role="group" aria-label="商品特徵" className="flex flex-wrap gap-1.5">{item.features.map((feature) => <span key={`${feature.dimension}-${feature.name}`} className="rounded-full bg-tile px-2.5 py-1 text-[11px] text-ink-2">{feature.name}</span>)}</div>}
      {item.url && (
        <a href={item.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-8 items-center gap-1 self-start text-[13px]">
          前往商品頁
          <span className="sr-only">（另開新視窗）</span>
          <svg viewBox="0 0 24 24" aria-hidden="true" className="size-3.5 fill-none stroke-current" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round"><path d="M7 17L17 7M9 7h8v8" /></svg>
        </a>
      )}
      {item.sizeNote && <div className="rounded-btn bg-mist-soft px-3.5 py-2.5 text-sm leading-[1.7] text-ink"><span className="mb-1 block text-xs font-medium text-ink-2">尺寸備註</span><MarkdownNote value={item.sizeNote} /></div>}
      {sizeEntries.length > 0 && <section aria-label="平放尺寸" className="space-y-2 rounded-btn bg-sage-soft p-3 text-sage-ink">
        <h3 className="m-0 text-xs font-medium">平放尺寸 <span className="font-normal">・cm・{SLOTS.find((slot) => slot.slot === (item.primaryPart ?? item.slot))?.label}</span></h3>
        <dl className="m-0 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {sizeEntries.map(([key, value]) => <div key={key} className="min-w-0 rounded-sm bg-card/75 px-2.5 py-2">
            <dt className="truncate text-[11px] text-ink-2">{FLAT_LABELS[key] ?? key}</dt>
            <dd className="m-0 font-num text-sm font-bold tabular text-ink">{formatStretch(value, item.flatStretch?.[key])}<span className="ml-1 text-[10px] font-normal text-ink-3">cm</span></dd>
          </div>)}
        </dl>
      </section>}
      {materialMix(item).parts.length > 0 && <section aria-label="材質" className="rounded-btn bg-paper p-3">
        <h3 className="m-0 mb-2 text-xs font-medium text-ink-2">材質 <span className="font-normal">・依比例</span></h3>
        <MaterialMix material={item.material} materialComposition={item.materialComposition} materialPercentages={item.materialPercentages} />
      </section>}
      {item.reason && <div className="mt-1 rounded-btn bg-paper px-3.5 py-2.5 text-sm leading-[1.7] text-ink"><MarkdownNote value={item.reason} /></div>}
      {extra.length > 0 && (
        <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[13px]">
          {extra.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-ink-2">{k}</dt>
              <dd className="m-0 min-w-0 text-ink">{v}</dd>
            </div>
          ))}
        </dl>
      )}
    </>
  )
}

/** 狀態切換、購買明細、衣櫃比對、穿搭建議與動作列（條列詳情與手帳右頁共用） */
function WishDecision({ item, insights, busy, compareGroups, compareGroupIds, onBought, onStatus, onPutInBasket, onTakeOut, preferredSize, onCompareToggle, onNewCompare }: DecisionProps) {
  // 購買明細選擇器（B28 B）：點「準備購買」後在狀態列下方展開，按確定才寫入
  const [picking, setPicking] = useState(false)
  const activeItem = isActiveWish(item)

  return (
    <>
    {activeItem && (
      <div role="group" aria-label="變更狀態" className="flex flex-wrap items-center gap-2">
        <span className="text-[13px] text-ink-2">狀態</span>
        {ACTIVE_STATUSES.map((s) => (
          <Chip key={s} selected={item.status === s || (s === 'ready' && picking)} disabled={busy} onClick={() => { if (s === 'ready') { setPicking(true); return } setPicking(false); if (item.status !== s) onStatus(s as WishlistInput['status']) }} className="h-11 md:h-9">
            {WISH_STATUS[s].label}
          </Chip>
        ))}
      </div>
    )}
    {picking
      ? <div className="rounded-card border-t-2 border-ink bg-card px-4 pt-3.5 pb-4 shadow-float"><BuyPickerEditor item={item} variant="strip" preferredSize={preferredSize} saving={busy} onCancel={() => setPicking(false)} onConfirm={(lines) => void onPutInBasket(lines).then((ok) => { if (ok) setPicking(false) })} /></div>
      : item.status === 'ready' && <BuySummary item={item} lines={effectiveBuyLines(item, preferredSize)} variant="strip" disabled={busy} onAdjust={() => setPicking(true)} onRemove={onTakeOut} />}

    <div className="grid grid-cols-3 gap-2.5">
      <div className="rounded-tile bg-sage-soft p-3.5 text-sage-ink">
        <span className="block font-num text-[28px] font-bold tabular">{insights.matchCount}</span>
        <span className="text-xs">件現有衣物能搭</span>
      </div>
      <div className="flex min-w-0 flex-col gap-1.5 rounded-tile bg-mist-soft p-3.5 text-mist-ink">
        <span className="text-[15px] font-bold sm:text-[17px]">{{ very: '很像', some: '有點像', not: '不太像', few: '依據較少' }[insights.comparison.conclusion]}</span>
        <span aria-hidden="true" className="flex gap-[3px]">
          {[0, 1, 2].map((i) => (
            <span key={i} className={`h-1.5 flex-1 rounded-[2px] ${i <= ['not', 'some', 'very'].indexOf(insights.comparison.conclusion) ? 'bg-mist-deep' : 'bg-mist'}`} />
          ))}
        </span>
        <span className="text-xs">{insights.closest ? `像：${insights.closest.name}` : `衣櫃裡沒有${insights.compareLabel}`}</span>
        {insights.closest && <span className="text-[11px] leading-4">{insights.comparison.shared.length ? `同：${insights.comparison.shared.join('、')}` : ''}{insights.comparison.different.length ? `${insights.comparison.shared.length ? '；' : ''}不同：${insights.comparison.different.join('、')}` : ''}</span>}
      </div>
      <div className="rounded-tile bg-oat-soft p-3.5 text-oat-ink">
        <span className="block font-num text-[28px] font-bold tabular">{insights.lookCount}</span>
        <span className="text-xs">套新穿搭可能</span>
      </div>
    </div>

    {insights.looks.length > 0 && item.status !== 'bought' && (
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="m-0 font-hd text-[19px]">如果買了，可以這樣穿</h3>
          <span className="text-xs text-ink-2">依衣櫃自動配對・參考用</span>
        </div>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(230px,1fr))] gap-3">
          {insights.looks.map((cells, index) => (
            <LookPreview key={index} cells={cells} title={`搭配 ${index + 1}`} />
          ))}
        </div>
      </div>
    )}

    {/* 桌面動作列 */}
    <div className="hidden flex-wrap items-center gap-2 border-t-[1.5px] border-dashed border-line-strong pt-4 md:flex">
      <DetailActions item={item} busy={busy} compareGroups={compareGroups} compareGroupIds={compareGroupIds} onBought={onBought} onStatus={onStatus} onCompareToggle={onCompareToggle} onNewCompare={onNewCompare} />
    </div>
    {activeItem && <span className="-mt-3.5 hidden text-xs text-ink-2 md:block">移至已購買時，名稱、圖片、品牌與尺寸都會帶過去，只需補購買日期與實付價格。</span>}

    {/* 手機：次要動作放內容底部 */}
    <div className="flex flex-col gap-2 border-t-[1.5px] border-dashed border-line-strong pt-4 md:hidden">
      {activeItem && <WishlistCompareMenu item={item} groups={compareGroups} groupIds={compareGroupIds} disabled={busy} onToggle={onCompareToggle} onCreate={onNewCompare} />}
    </div>
    </>
  )
}

function DetailActions({ item, busy, compareGroups, compareGroupIds, onBought, onStatus, onCompareToggle, onNewCompare }: { item: WishlistItem; busy: boolean; compareGroups: CompareGroup[]; compareGroupIds: string[]; onBought: () => void; onStatus: (status: WishlistInput['status']) => void; onCompareToggle: (groupId: string, included: boolean) => void; onNewCompare: () => void }) {
  if (item.status === 'bought') {
    return (
      <>
        <ButtonLink to={item.boughtItemId ? `/closet/${item.boughtItemId}` : '/closet'} variant="primary">到衣櫃查看</ButtonLink>
        <span className="text-xs text-ink-2">已購買的紀錄只保留查看，不能再編輯。</span>
      </>
    )
  }
  if (item.status === 'dropped') {
    return (
      <>
        <Button variant="primary" disabled={busy} onClick={() => onStatus('considering')}>重新考慮</Button>
      </>
    )
  }
  return (
    <>
      <Button variant="primary" disabled={busy} onClick={onBought}><Icon name="check" />移至已購買</Button>
      <WishlistCompareMenu item={item} groups={compareGroups} groupIds={compareGroupIds} disabled={busy} onToggle={onCompareToggle} onCreate={onNewCompare} />
    </>
  )
}

const AREA_BY_SLOT: Record<string, string> = { outer: 'side', bag: 'side', acc: 'side', top: 'top', bottom: 'bottom', shoes: 'shoes' }

function LookPreview({ cells, title }: { cells: LookCell[]; title: string }) {
  const hasSide = cells.some((cell) => AREA_BY_SLOT[cell.slot] === 'side')
  return (
    <div className="flex flex-col gap-2.5 rounded-card border-[1.5px] border-line p-3">
      <div
        className="grid h-[220px] gap-1.5"
        style={
          hasSide
            ? { gridTemplateColumns: '1fr 1.2fr', gridTemplateRows: '1fr 1fr .7fr', gridTemplateAreas: "'side top' 'side bottom' '. shoes'" }
            : { gridTemplateColumns: '1fr', gridTemplateRows: '1fr 1fr .7fr', gridTemplateAreas: "'top' 'bottom' 'shoes'" }
        }
      >
        {cells.map((cell) => (
          <div
            key={cell.slot}
            className={`relative flex items-center justify-center overflow-hidden rounded-btn bg-paper ${cell.isWish ? 'outline-2 -outline-offset-2 outline-dashed outline-rose-deep' : ''}`}
            style={{ gridArea: AREA_BY_SLOT[cell.slot] }}
          >
            <span aria-hidden="true" className="absolute inset-[12%] rounded-tile mix-blend-multiply" style={{ background: SLOT_META[cell.slot].wash }} />
            <ItemImage name={cell.name} cutoutUrl={cell.cutoutUrl} shape={cell.shape} colorHex={cell.colorHex} className="relative aspect-square h-[82%]" />
          </div>
        ))}
      </div>
      <span className="text-[13px] font-medium">{title}</span>
      <span className="-mt-1.5 text-xs text-ink-2">{cells.filter((c) => !c.isWish).map((c) => c.name).join('、')}</span>
    </div>
  )
}
