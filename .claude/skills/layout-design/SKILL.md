---
name: layout-design
description: Use only when the user explicitly asks to design or substantially redesign a page or component layout for ootd-studio (My Closet・OOTD Studio). Produces a standalone HTML draft and a notes file under drafts/<feature>/ in the B・OOTD 手帳 style, without touching application code.
metadata:
  owner: user
  maintenance: self
  status: draft v0.3
---

# ootd-studio 版面設計草稿

產出供討論的設計草稿。這個 skill **不改任何應用程式碼**（`src/`、`supabase/`、
`design/`、`docs/`、設定檔）。草稿放在 `drafts/`，進 git 控管，方便在不同裝置接著討論。

## 產出

每一個設計方案只寫兩個檔案：

- `drafts/<feature>/<design>.html`：可直接用瀏覽器打開的視覺草稿。
- `drafts/<feature>/<design>.md`：這份草稿的說明。

`<feature>` 用 kebab-case 英文（例：`wishlist-basket`、`diary-calendar`）。
`<design>` 命名方案（例：`layout-a`、`sheet-stepper`；手機稿加 `-m`，例 `layout-a-m`）。
新方案寫新的一組檔案；使用者沒要求就不要覆寫舊方案。開始前先看 `drafts/<feature>/`
有沒有之前的方案與說明檔（可能是在別台裝置畫的），接著原本的決策紀錄繼續。

`drafts/` 和 `design/` 不同：`design/` 是正式設計稿、只讀；`drafts/` 是討論中的草稿，
App 不可 import。草稿不自動 commit；使用者要求時用 `npm run commit -- "繁體中文摘要"`。

## 1. 了解頁面

- 確認功能、使用者想達成的事、畫面要呈現的資料。依序看：
  - 使用者的描述。
  - [CLAUDE.md](../../../CLAUDE.md) 規格索引中對應的 `docs/specs/*.md`（功能規則以規格為準）。
  - [docs/design-map.md](../../../docs/design-map.md) 找最接近的既有設計稿，讀 `design/` 的 HTML 原稿。
  - `src/types.ts` 的型別與 `src/data/sample.ts` 的示範資料。
- 用真實的欄位名稱與合理的值（衣物名稱、品牌、尺寸、價格），草稿上標明「示範資料」。
- 找最接近的既有頁面（`src/pages/`）及它使用的共用元件（`src/components/ui`、
  `src/components/layout`），讓草稿看起來屬於這個 App。
- 有重大未決問題時先問再畫：放在哪個既有頁面、哪些資料最重要、主要動作是什麼、要不要手機稿。

## 2. 設計原則

這是私人衣櫃 App，風格 B・OOTD 手帳：溫暖燕麥紙底、低彩度粉彩、微傾斜紙標籤、
紙膠帶、便利貼、透明色塊 multiply 疊加。要好掃讀、單手好操作、有手帳的手作感，但不雜亂。

規則來源的優先順序（衝突時前者勝）：

1. [docs/specs/components.md](../../../docs/specs/components.md)、對應功能規格、
   `src/styles/tokens.css`。
2. `design/` 的既有設計稿與 `src/pages/` 的既有頁面。
3. taste-skill 的參考文件（只當手藝參考，見下）。

### taste-skill 的用法

`vendor/taste-skill/references/`（本 skill 目錄內）**只當參考**：

- `system.md`：間距節奏、字級層級、對比、表單與無障礙的做法。
- `cards.md`：卡片與 panel 的層級（「兩層，不要三層」、圓角內外相套、不要盒中盒）。
- `layout-v4.md` 第 4 節：對齊的左右邊界、欄格、同一排等高。

不要套用它的行銷網站規則：一屏一區塊、hero、照片與 3D、shader、dealt moments、
導覽列規則、footer、head／og 標籤、finish gate 與 hooks。這個 skill 裡不執行 taste-skill
的任何腳本，也不自行呼叫 `/design-taste-frontend`。

完整版 taste-skill 是另一個獨立 skill（`npm run setup:taste` 安裝到
`.claude/skills/design-taste-frontend/`，不進 git，只能由使用者手動輸入
`/design-taste-frontend` 啟用）。適合 Landing（`/`）這類偏行銷的頁面；使用者手動叫用時
照它的規則走，但顏色、字體仍以 `tokens.css` 為準。

以下 taste-skill 規則與本專案衝突，**一律以本專案為準**：

| taste-skill | ootd-studio |
|---|---|
| 介面 90–95% 中性，最多一個強調色 | 燕麥、霧藍、玫瑰、鼠尾草四個主題色各有語意（見 `components.md`） |
| 不用紫色／薰衣草色 | 有 `lavender` token（尺寸表方格紙、紙膠帶），照用 |
| 不靠顏色強調、不放色塊在字後 | 透明色塊（wash）multiply 疊加是風格的一部分；文字放在實色或紙上 |
| 卡片靜止時無模糊陰影 | 紙張用 `shadow-paper`、`shadow-sticker` 等陰影 token |
| 不傾斜、不用裝飾 | 傾斜紙標籤、紙膠帶、便利貼墊紙照設計稿；便利貼本體不旋轉 |
| 最小字 13px | 正文至少 12px；`font-hd` 只用於 17px 以上 |
| 寬度 1440／1024／768／390 檢查 | 桌面 1440、手機 390 為主 |

## 3. 製作 HTML 草稿

- 單一自含檔案：inline `<style>` 與少量 inline `<script>`，不需 build，直接用瀏覽器打開。
  唯一允許的外部請求是 Google Fonts 字體連結（與 `design/` 原稿相同：Fredoka、
  LXGW Marker Gothic、Chiron GoRound TC、Nunito）。`<html lang="zh-Hant">`。
- **先放 token。** 從 `src/styles/tokens.css` 的 `@theme` 複製草稿需要的 CSS 變數
  到草稿 `:root`，加註解說明來源，名稱保持一致（`--color-paper`、`--radius-card`、
  `--shadow-paper`…）。全部樣式用 `var(--token)`。
- 版面寫法盡量對應 Tailwind v4 的工具類思維（flex／grid、gap、間距），class 名稱可用
  token 名（例 `.bg-paper`、`.rounded-card`），讓之後好轉成 Tailwind class。
- **草稿專用值。** 需要 token 沒有的值時，在 `:root` 最上方集中宣告一次，前綴
  `--draft-`（例 `--draft-basket-edge: #...;`），並註解為什麼需要。規則裡不可散落
  hex 或 `rgb()`；衣物資料本身的 `colorHex` 例外。
- 字體依 `components.md`：`font-hd` 不加粗、17px 以上；數字用 Nunito tabular；
  加 `*{font-synthesis-weight:none}`。
- 圖示：沿用 `src/components/ui/Icon.tsx` 的 `PATHS`（24×24 viewBox、
  `stroke="currentColor"`、stroke-width 1.75、round cap／join）。需要新圖示時用同樣
  筆觸畫，並在說明檔列為「新增圖示」。
- 共用元件照它們在 App 裡的長相畫：Button、Chip／StatusTag、Checkbox（B21）、
  Select、Combobox、DatePicker、StickyNote（B19）、PhotoColorTag、Toast 等，
  參考 `design/general/B-System.dc.html` 與元件原始碼。不要畫原生 `<select>`、
  `<input type="date">`、`<input type="color">`。
- 衣物圖片用色塊或簡單 SVG 剪影代替，不放外部圖片。
- 加一個固定的小工具列，可切換：
  - 桌面 1440／手機 390（以外框寬度模擬）；
  - 需要時切換狀態：正常／空狀態／載入中／錯誤／離線（參考 `design/general/B-States.dc.html`）。
- 介面文字用台灣繁體中文，語氣自然（「選購清單」、「採購籃」等沿用既有用語）。
- 檢查：1440 與 390 寬度不水平捲動、互動目標至少 44×44、鍵盤焦點看得到、
  只有圖示的按鈕有 `aria-label`、選取狀態不只靠顏色、`prefers-reduced-motion`、
  文字對比（`ink-3` 只給次要小字）。

## 4. 說明檔

`<design>.md` 使用以下結構：

```markdown
# <功能> — <design>

狀態：提案 | 使用者於 YYYY-MM-DD 核准
草稿：./<design>.html
依據：<docs/specs 檔案、design/ 原稿、src/types.ts 型別>

## 目的與參考
<頁面用途；參考的既有頁面與設計稿路徑>

## 版面
<區塊、層級、主要／次要動作、各種狀態；桌面與手機差異>

## 對應到程式
- 頁面／路由：<src/pages/XxxPage.tsx、路由>
- 共用元件：<各區塊會用的 components/ui、components/layout>
- 資料：<型別、src/lib/data.ts 的函式、示範模式要注意的地方>
- Token：<使用的 token>
- 實作時新增的檔案：<路徑 — 理由>

## 與現有樣式的差異
| 草稿值 | 用在哪裡 | 最接近的既有 token | 建議 |
| --- | --- | --- | --- |

## 需要同步的規格
- <docs/specs/*.md、docs/design-map.md 需要新增或修改的地方> | 無

## 待決問題
- <問題> | 無

## 決策紀錄
- YYYY-MM-DD：<決定>（提案 | 使用者核准）
```

## 5. 與現有樣式衝突

使用者想採用草稿，而草稿值和現有樣式不同（例如不同顏色）時，填「與現有樣式的差異」表，
每一列給一個建議：

**沿用既有 token（預設）。** 符合任一項就這樣建議：
- 既有 token 有相同語意（狀態、紙面、框線、文字層級、主題色用途），只是深淺不同；
- 差異只是個人偏好，會讓這頁和其他頁不一致；
- 只有這一頁會用到。

**在 `src/styles/tokens.css` 新增 token。** 以下全部成立才建議：
- 表達既有 token 沒涵蓋的新語意；
- 實際會用在不只一頁或一個共用元件；
- 符合 `tokens.css` 開頭的規則（實色／wash／deep 的用法、文字對比 ≥ 4.5:1）。

命名用語意（`--color-basket-soft`，不要 `--color-yellow-2`），加在 `@theme` 中相關區塊並寫
繁中註解，元件裡用 Tailwind class 或 `var(--...)`。元件裡不可寫死顏色，也不可在元件 CSS
重新定義全域 token。

寫出建議與理由，由使用者決定。新增 token 屬於應用程式碼變更，在實作階段才做，不在這個 skill 裡做。

## 6. 交付

回報兩個檔案路徑、參考的既有頁面／設計稿、主要待決問題，以及樣式差異的建議。
使用者核准後，更新說明檔的「狀態」與「決策紀錄」。

實作階段（使用者另外要求時才開始）：依 CLAUDE.md 規格索引更新對應 `docs/specs/*.md`
與 `docs/design-map.md`，再改程式，最後跑 `npm run build` 與 `npm run lint`。
未經使用者要求不 commit、不 push。
