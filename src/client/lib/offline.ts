import type { Flashcard, ReviewInput } from '../services/types'
import { apiClient, ApiError } from './api'

type Snapshot = { owner: string; cards: Flashcard[]; pending: ReviewInput[] }

// One active account per device. Serialize changes in IndexedDB, including across tabs.
function update(change: (data: Snapshot | undefined) => Snapshot | undefined) {
 return new Promise<Snapshot | undefined>((resolve, reject) => {
  const request = indexedDB.open('relai-review', 1)
  request.onupgradeneeded = () => request.result.createObjectStore('review')
  request.onerror = () => reject(request.error)
  request.onsuccess = () => {
   const db = request.result
   const tx = db.transaction('review', 'readwrite')
   const store = tx.objectStore('review')
   const read = store.get('active')
   let next: Snapshot | undefined
   read.onsuccess = () => {
    next = change(read.result)
    if (!next) store.delete('active')
    else if (next !== read.result) store.put(next, 'active')
   }
   tx.oncomplete = () => resolve(next)
   tx.onabort = () => reject(tx.error)
   db.close()
  }
 })
}

export const snapshot = () => update(data => data)
const channel = typeof window !== 'undefined' && window.BroadcastChannel ? new window.BroadcastChannel('relai-review') : null
export function onAccountChange(reset: () => void) {
 channel?.addEventListener('message', reset)
 return () => channel?.removeEventListener('message', reset)
}

let active: string | null = null
// Authentication expired. Hide cached content but retain event IDs for the same account.
export function suspendOwner() {
 active = null
 return update(data => {
  if (!data?.cards.length) return data
  channel?.postMessage('clear')
  return { ...data, cards: [] }
 }).catch(() => undefined)
}

export function setOwner(owner: string | null) {
 active = owner
 return update(data => {
  if (owner && data?.owner === owner) return data
  if (data) channel?.postMessage('clear')
  return owner ? { owner, cards: [], pending: [] } : undefined
 }).then(() => { if (owner) return sync(owner) }).catch(() => {})
}

export function cacheCards(cards: Flashcard[]) {
 const owner = active
 if (!owner || cards.some(card => card.user_id !== owner)) return
 void update(data => data?.owner === owner
  ? { ...data, cards: cards.filter(card => card.card_type === 'vocabulary') } : data).catch(() => {})
}

export async function enqueue(owner: string, input: ReviewInput) {
 const result = await update(data => {
  if (data?.owner !== owner || !data.cards.some(card => card.id === input.card_id)) return data
  if (data.pending.some(item => item.client_event_id === input.client_event_id)) return data
  return { ...data, pending: [...data.pending, input] }
 })
 if (result?.owner !== owner || !result.pending.some(item => item.client_event_id === input.client_event_id)) throw new Error('Review unavailable')
 if (navigator.onLine && active === owner) void sync(owner).catch(() => {})
}

export function onReviewsSynced(refresh: () => void) {
 window.addEventListener('relai:reviews-synced', refresh)
 return () => window.removeEventListener('relai:reviews-synced', refresh)
}

async function sync(owner: string) {
 const data = await snapshot()
 if (data?.owner !== owner) return
 let uploaded = false
 for (const event of data.pending) {
  if (active !== owner || !navigator.onLine) break
  try {
   await apiClient.completeReview(event)
   uploaded = true
  }
  catch (error) {
   // A card deleted on another device cannot be reviewed.
   if (!(error instanceof ApiError && error.status === 404)) break
  }
  await update(current => current?.owner === owner
   ? { ...current, pending: current.pending.filter(item => item.client_event_id !== event.client_event_id) } : current)
 }
 if (uploaded && active === owner) window.dispatchEvent(new Event('relai:reviews-synced'))
}
