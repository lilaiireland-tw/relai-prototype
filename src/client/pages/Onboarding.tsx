import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { Sparkles } from 'lucide-react'
import { useProductSession } from '../components/ProductSession'
import { clientData } from '../services/data'
import { ENGLISH_LEVELS, type EnglishLevel } from '../services/types'
import { useAuthSession } from '../components/AuthSession'

const LEVEL_INFO: Record<EnglishLevel, { label: string; description: string }> = {
 A1: { label: '入門', description: '掌握日常基礎詞彙與簡單問候' },
 A2: { label: '基礎', description: '應付生活對話與常見情境表達' },
 B1: { label: '進階', description: '理解工作、旅遊與一般新聞內容' },
 B2: { label: '流利', description: '自然表達觀點並閱讀較長文章' },
}

export default function Onboarding() {
 const { settings, setSettings } = useProductSession()
 const { logout } = useAuthSession()
 const navigate = useNavigate()
 const [level, setLevel] = useState<EnglishLevel | ''>('')
 const [busy, setBusy] = useState(false)
 const [error, setError] = useState('')
 if (settings.english_level !== null) return <Navigate to="/home" replace />
 async function submit(event: FormEvent) {
  event.preventDefault()
  if (!level || busy) return
  setBusy(true); setError('')
  try {
   const result = await clientData.selectLevel(level)
   setSettings({ ...settings, english_level: result.english_level })
   void navigate('/home', { replace: true })
  } catch { setError('暫時無法建立起始單字卡，請稍後重試。') }
  finally { setBusy(false) }
 }
 return <main className="flex flex-1 flex-col px-8 pb-10 pt-10">
  <div className="flex items-center gap-2 text-irish-green">
   <Sparkles size={18} />
   <span className="text-xs font-semibold tracking-wide">步驟 1 · 個人化設定</span>
  </div>
  <h1 className="mt-3 text-2xl font-semibold text-text-primary">選擇你的英文級別</h1>
  <p className="mt-3 text-sm leading-relaxed text-text-secondary">選擇 A1、A2、B1 或 B2，儲存你的學習級別，並取得 20 張精選 CEFR-J 單字卡。進入首頁後會帶你快速了解主要功能。</p>
  <form onSubmit={submit} className="mt-8 flex flex-col gap-4">
   <fieldset disabled={busy} className="grid grid-cols-1 gap-3"><legend className="mb-3 text-sm font-medium text-text-primary">英文級別</legend>
    {ENGLISH_LEVELS.map(value => {
     const selected = level === value
     const info = LEVEL_INFO[value]
     return <label key={value} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-4 transition-colors ${selected ? 'border-irish-green bg-irish-green/5' : 'border-gray-200 bg-card-gray hover:border-gray-300'}`}>
      <input type="radio" name="english_level" value={value} checked={selected} onChange={() => setLevel(value)} required className="h-4 w-4 accent-irish-green" />
      <span className="flex flex-col">
       <span className="text-sm font-semibold text-text-primary">{value} · {info.label}</span>
       <span className="mt-0.5 text-xs text-text-secondary">{info.description}</span>
      </span>
     </label>
    })}
   </fieldset>
   {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
   <button disabled={!level || busy} className="h-12 rounded-xl bg-irish-green font-semibold text-white transition-colors hover:bg-irish-green-dark disabled:opacity-60">{busy ? '正在為你準備 20 張起始單字卡…' : '開始使用'}</button>
  </form>
  <button type="button" onClick={() => void logout()} className="mt-6 text-sm text-text-secondary hover:text-text-primary">登出</button>
 </main>
}
