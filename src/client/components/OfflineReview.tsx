import { useEffect, useRef, useState } from 'react'
import { enqueue, snapshot } from '../lib/offline'
import type { Flashcard } from '../services/types'
import CardContent from './CardContent'

export default function OfflineReview({ reconnect }: { reconnect: () => void }) {
 const [cards, setCards] = useState<Flashcard[]>([])
 const [index, setIndex] = useState(0)
 const [flipped, flip] = useState(false)
 const [message, setMessage] = useState('')
 const [busy, setBusy] = useState(false)
 const eventId = useRef('')
 const card = cards[index]
 useEffect(() => {
  void snapshot().then(data => setCards(data?.cards ?? [])).catch(() => setMessage('此裝置無法使用離線儲存。'))
 }, [])
 function move(step: number) {
  setIndex((index + step + cards.length) % cards.length)
  flip(false)
  eventId.current = ''
  setMessage('')
 }
 async function complete() {
  setBusy(true)
  try {
   eventId.current ||= crypto.randomUUID()
   await enqueue(card.user_id, { card_id: card.id, client_event_id: eventId.current, review_result: 'viewed' })
   setMessage('已儲存，連線後同步。')
  } catch { setMessage('無法儲存，請重新連線。') }
  finally { setBusy(false) }
 }
 return <main className="mx-auto max-w-lg space-y-4 p-5">
  <header className="flex justify-between"><h1 className="font-bold">離線複習</h1>
   <button type="button" className="text-irish-green" onClick={reconnect}>重新連線</button></header>
  {card ? <>
   <p>{index + 1} / {cards.length}</p>
   <CardContent card={card} flipped={flipped} />
   <div className="flex justify-between">
    <button disabled={busy} onClick={() => move(-1)}>上一張</button>
    <button disabled={busy} onClick={() => flip(!flipped)}>翻面</button>
    <button disabled={busy} onClick={() => move(1)}>下一張</button>
   </div>
   <button className="w-full rounded-xl bg-irish-green p-3 text-white disabled:opacity-50" disabled={busy || !flipped || !!message} onClick={() => void complete()}>完成複習</button>
  </> : <p>沒有可離線複習的單字。請先連線登入並載入字卡。</p>}
  <p role="status">{message}</p>
 </main>
}

