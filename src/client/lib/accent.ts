import { useState } from 'react'

export function useAccent() {
 const [accent, setAccent] = useState<'UK' | 'US'>(() => {
  try { return localStorage.getItem('relai.accent') === 'US' ? 'US' : 'UK' } catch { return 'UK' }
 })
 function change(next: 'UK' | 'US') {
  setAccent(next)
  try { localStorage.setItem('relai.accent', next) } catch { /* Storage may be disabled. */ }
 }
 return [accent, change] as const
}
