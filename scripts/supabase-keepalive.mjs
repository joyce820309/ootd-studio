// 用 anon key 查一次資料表，讓 Supabase 免費專案保持活躍；RLS 下未登入只會拿到空陣列。
const url = process.env.SUPABASE_URL
const anonKey = process.env.SUPABASE_ANON_KEY

if (!url || !anonKey) {
  console.error('缺少 SUPABASE_URL 或 SUPABASE_ANON_KEY')
  process.exit(1)
}

const res = await fetch(`${url.replace(/\/$/, '')}/rest/v1/profiles?select=id&limit=1`, {
  headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` },
})

if (!res.ok) {
  console.error(`Supabase 回應 ${res.status}：${await res.text()}`)
  process.exit(1)
}

console.log(`Supabase 保持活躍：${res.status}，回傳 ${(await res.json()).length} 筆`)
