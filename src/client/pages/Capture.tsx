import { ApiError } from '../lib/api'
import { useState } from 'react'
import { clientData } from '../services/data'
import { Link } from 'react-router'
import { ArrowLeft } from 'lucide-react'
import BottomNav from '../components/BottomNav'
import ImageVocabularyCapture from '../components/ImageVocabularyCapture'

export default function Capture() {
 const [text, setText] = useState('')
 const [busy, setBusy] = useState(false)
 const [message, setMessage] = useState('')
 async function submit() {
  if (!text.trim() || busy) return
  setBusy(true)
  setMessage('')
  try {
   const { cards, results } = await clientData.submitTextVocabulary(text.trim())
   if (cards.length) {
    setText('')
    setMessage(`已新增 ${cards.length} 張單字卡。`)
   } else if (results.some(result => result.status === 'not_saved')) setMessage('建立失敗，請稍後再試。')
   else setMessage('沒有可新增的單字，請確認是否已收藏或提供更多英文語境。')
  } catch (error) {
   setMessage(error instanceof ApiError && error.status === 429
    ? '今天的 10 次文字辨識已用完，愛爾蘭時間午夜重設。' : '無法確認結果，請先查看單字庫。')
  }
  finally { setBusy(false) }
 }
 return <div className="flex flex-1 flex-col">
  <header className="flex items-center justify-between px-4 pt-6">
   <Link to="/home" aria-label="返回首頁" className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-card-gray"><ArrowLeft size={20} /></Link>
   <h1 className="text-base font-bold text-text-primary">AI 辨識</h1>
   <span className="h-10 w-10" />
  </header>
  <main className="flex-1 overflow-y-auto px-5 pb-6 pt-4">
   <p className="text-sm leading-relaxed text-text-secondary">拍下或上傳包含英文的圖片，AI 會自動選字並建立單字卡，讓你直接開始學習。</p>
   <ImageVocabularyCapture />
   <section className="mt-6 border-t pt-5">
    <label className="text-sm font-bold">輸入英文文字
     <textarea value={text} onChange={event => setText(event.target.value)} disabled={busy} maxLength={2000}
      className="mt-2 block w-full rounded-xl border p-3 font-normal" rows={4} placeholder="貼上英文單字或句子（最多 2,000 字）" />
    </label>
    <button type="button" className="mt-3 w-full rounded-xl bg-irish-green p-3 text-white disabled:opacity-50"
     disabled={busy || !/[a-z]/i.test(text)} onClick={() => void submit()}>{busy ? '正在建立…' : '從文字建立單字卡'}</button>
    {message && <p role="status" className="mt-3 text-sm">{message} <Link className="text-irish-green underline" to="/vocabulary">查看單字庫</Link></p>}
   </section>
  </main>
  <BottomNav />
 </div>
}
