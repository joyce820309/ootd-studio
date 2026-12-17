# taste-skill（節錄）

- 來源：https://github.com/leonxlnx/taste-skill
- 版本：commit `952435f63acece7d2fcb4b4d3c1786c1c43603e0`（2026-11-27，tasteskill 2.5.1）
- 授權：MIT，見同目錄 `LICENSE`
- 下載日期：2026-12-17

## 收錄範圍

只收 layout-design 會參考的三份文件，原文未修改：

- `references/system.md` — 節奏、字級、色彩、圓角、表單、無障礙
- `references/cards.md` — 卡片與 panel 的層級
- `references/layout-v4.md` — 第 4 節「Equal edges and the grid」

刻意不收：`SKILL.md`（frontmatter 帶 Stop hook，會在每次回合結束執行 node 腳本，
且描述會讓它在任何「改版面」的請求自動觸發）、`assets/`、`scripts/`、`library/`
（共 39MB，行銷網站用的元件、背景、照片與檢查腳本）。

這裡只是參考資料，不是可觸發的 skill；不要把它移到 `.claude/skills/` 的第一層。

需要完整版時，各裝置執行 `npm run setup:taste`（`scripts/setup-taste-skill.mjs`）：
固定在上方 commit，安裝到 `.claude/skills/design-taste-frontend/`（已加入 `.gitignore`），
並在 frontmatter 加上 `disable-model-invocation: true`，只在手動輸入
`/design-taste-frontend` 時啟用。升級時兩邊的 commit 一起改。

## 更新方式

```bash
git clone --depth 1 https://github.com/leonxlnx/taste-skill.git /tmp/taste-skill
cp /tmp/taste-skill/skills/taste-skill/references/{system,cards,layout-v4}.md \
   .claude/skills/layout-design/vendor/taste-skill/references/
cp /tmp/taste-skill/LICENSE .claude/skills/layout-design/vendor/taste-skill/
```

更新後改上方 commit 與日期，並確認 layout-design `SKILL.md` 引用的章節仍存在。
