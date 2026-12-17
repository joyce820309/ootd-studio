import type { ReactNode } from 'react'

/**
 * 文字欄位的行內格式（MarkdownNote、StickyNote 共用）：
 * - **粗體**（舊資料的 __粗體__ 也算粗體）
 * - *斜體*：星號內側不能是空白，所以行首「* 」仍是清單
 * - ++底線++（Markdown 沒有底線語法，沿用 markdown-it 的 ++ 寫法）
 * 可以互相包，例如 **++重點++**。
 */
const INLINE = /\*\*(.+?)\*\*|__(.+?)__|\+\+(.+?)\+\+|\*(?![\s*])(.+?)(?<![\s*])\*(?!\*)/g

export function renderInline(text: string, keyPrefix = ''): ReactNode[] {
  const parts: ReactNode[] = []
  let cursor = 0
  for (const match of text.matchAll(INLINE)) {
    const index = match.index
    if (index > cursor) parts.push(text.slice(cursor, index))
    const key = `${keyPrefix}${index}`
    const [, bold, boldAlt, underline, italic] = match
    if (bold ?? boldAlt) parts.push(<strong key={key} className="font-bold">{renderInline(bold ?? boldAlt, `${key}-`)}</strong>)
    else if (underline) parts.push(<u key={key} className="underline decoration-1 underline-offset-[3px]">{renderInline(underline, `${key}-`)}</u>)
    else parts.push(<em key={key} className="italic">{renderInline(italic, `${key}-`)}</em>)
    cursor = index + match[0].length
  }
  if (cursor < text.length) parts.push(text.slice(cursor))
  return parts
}

/** 輸入提示用的一句話 */
export const INLINE_FORMAT_HINT = '**粗體**、*斜體*、++底線++'
