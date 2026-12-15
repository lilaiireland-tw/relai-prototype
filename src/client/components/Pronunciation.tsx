import { useEffect, useState } from 'react'
import { Volume2 } from 'lucide-react'

function useAccent() {
 const [accent, setAccent] = useState<'UK' | 'US'>(() => {
  try { return localStorage.getItem('relai.accent') === 'US' ? 'US' : 'UK' } catch { return 'UK' }
 })
 function change(next: 'UK' | 'US') {
  setAccent(next)
  try { localStorage.setItem('relai.accent', next) } catch { /* Storage may be disabled. */ }
 }
 return [accent, change] as const
}

export function AccentSetting() {
 const [accent, change] = useAccent()
 return <label className="mt-5 flex items-center justify-between text-sm">發音偏好（此裝置）
  <select className="rounded-lg bg-card-gray p-2" value={accent} onChange={event => change(event.target.value === 'US' ? 'US' : 'UK')}>
   <option value="UK">英式 UK</option><option value="US">美式 US</option>
  </select>
 </label>
}

export default function Pronunciation({ word, ipa }: { word: string; ipa: { UK: string; US: string } }) {
 const [accent] = useAccent()
 const lang = accent === 'UK' ? 'en-GB' : 'en-US'
 const [voice, setVoice] = useState<SpeechSynthesisVoice>()
 useEffect(() => {
  const synth = window.speechSynthesis
  if (!synth) return
  const load = () => setVoice(synth.getVoices().find(v => v.localService && v.lang.replace('_', '-').toLowerCase() === lang.toLowerCase()))
  load()
  synth.addEventListener('voiceschanged', load)
  return () => { synth.removeEventListener('voiceschanged', load); synth.cancel() }
 }, [lang, word])
 function play() {
  if (!voice) return
  const sound = new SpeechSynthesisUtterance(word)
  sound.lang = lang
  sound.voice = voice
  window.speechSynthesis.cancel()
  window.speechSynthesis.speak(sound)
 }
 return <div className="flex items-center gap-2 text-sm text-text-secondary">
  <span>{accent} {ipa[accent]}</span>
  {voice && <button type="button" onClick={play} aria-label={`播放 ${accent} 發音`} className="p-2 text-irish-green"><Volume2 size={20} /></button>}
 </div>
}
