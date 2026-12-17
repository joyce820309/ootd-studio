# 全站捲軸 — scrollbar-thin

狀態：使用者於 2026-12-17 核准（拇指先用預設「紙邊」、寬 10px）
草稿：./scrollbar-thin.html（工具列可切換拇指顏色、寬度，並和瀏覽器預設對照）
依據：docs/specs/components.md「設計基礎」「版面與無障礙」；src/styles/tokens.css；src/styles/base.css

## 目的與參考
目前全站用瀏覽器預設捲軸：灰色、偏粗，軌道是白色，在燕麥紙底上很突兀。
選購清單改成雙欄各自捲動（[../wishlist-scroll/split-pane.md](../wishlist-scroll/split-pane.md)）之後，畫面上會同時出現好幾條捲軸，更需要統一。

## 版面
- **軌道：透明。** 不另外指定顏色，所以在紙張（paper）、杏色清單欄（apricot）、卡片（card）、便利貼（sage-soft 等）、對話框上都會自動和背景同色。
- **拇指：** 預設「紙邊」`line-strong`，滑過或拖曳時變 `ink-3`。圓角膠囊，左右各留 2px 透明邊，看起來比實際寬度更細。最短 40px，太短的拇指不好抓。
- **寬度：** 建議整條 10px（拇指看起來約 6px）。草稿裡可以和 8px、12px 比較；8px 拇指只剩 4px，用觸控板還好，用滑鼠拖曳會比較難抓。
- **不顯示捲軸的地方：** 橫向 Chip 篩選列與照片滑動區維持隱藏（現有 `WishlistItemPage` 已這樣做），改成共用的 `.no-scrollbar` class。
- **手機：** iOS／Android 是浮動捲軸，不受影響，所以沒有做手機稿。
- **Firefox：** 只支援標準屬性。用 `scrollbar-width: thin`（約 8px）和 `scrollbar-color`，沒有 hover 加深。

## 對應到程式
- 檔案：`src/styles/base.css`。
  - 捲軸規則放在 `@layer base` 裡，元件的 utility（例如 `[scrollbar-width:none]`、`no-scrollbar`）才能蓋過它。
  - `.no-scrollbar` 放進 `@utility no-scrollbar`，Tailwind v4 才能當 class 用。
- 技術重點：
  - Chrome 121 起，元素只要設了標準的 `scrollbar-width`／`scrollbar-color`，就會忽略 `::-webkit-scrollbar`。所以標準屬性只放在 `@supports not selector(::-webkit-scrollbar)` 裡給 Firefox，Chrome／Edge／Safari 用 `::-webkit-scrollbar` 才能做到比 thin 更細。
  - 元件裡現有的 `[scrollbar-width:none]` 寫法照樣有效（none 在 Chrome 也會隱藏）。
- 共用元件：不需改元件；`WishlistItemPage.tsx` 的 `[scrollbar-width:none] [&::-webkit-scrollbar]:hidden` 之後可換成 `no-scrollbar`。
- Token：`line-strong`、`ink-3`（另兩個選項：`oat-edge`／`oat-deep`、`check-edge`／`ink-2`）。
- 實作時新增的檔案：無。

## 與現有樣式的差異
| 草稿值 | 用在哪裡 | 最接近的既有 token | 建議 |
| --- | --- | --- | --- |
| `--sb-thumb` | 捲軸拇指 | `line-strong` | 沿用既有 token；在 base.css 用 `var(--color-line-strong)`，不新增色彩 token |
| `--sb-thumb-hover` | 拇指滑過 | `ink-3` | 沿用既有 token |
| `--sb-size: 10px`、`--sb-gap: 2px` | 捲軸寬度與留白 | 無（尺寸） | 寫成 base.css 裡的區域變數即可，不放進 `@theme` |
| `--draft-toolbar` | 草稿工具列 | — | 只在草稿 |

`line-strong` 在紙底上的對比只有約 1.5:1。平常是「看得出有捲軸」的程度，要抓的時候 hover 變成 `ink-3`（約 5.3:1）。
如果覺得平常太淡，選項「深紙 `check-edge`」約 3.9:1，比較明顯但仍屬於紙色系。

## 需要同步的規格
- docs/specs/components.md「設計基礎」或「版面與無障礙」：加一條捲軸規則（軌道透明、拇指 token、寬度、`.no-scrollbar` 的使用時機）。

## 待決問題
- 拇指顏色選「紙邊（淡）」「燕麥（品牌色）」還是「深紙（明顯）」？
- 寬度 10px 可以嗎？

## 決策紀錄
- 2026-12-17：全站捲軸改為透明軌道＋紙色系細拇指（使用者提出需求）
- 2026-12-17：實作於 `src/styles/base.css`，拇指 `line-strong`／hover `ink-3`、寬 10px；新增 `no-scrollbar` utility；components.md 已同步（使用者核准實作）
