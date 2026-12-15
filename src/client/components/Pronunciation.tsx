import { useAccent } from '../lib/accent'
import { useEffect, useState } from 'react'
import { Volume2 } from 'lucide-react'

export function AccentSetting() {
 const [accent, change] = useAccent()
 return <fieldset className="mt-5 flex gap-4 text-sm">
  <legend className="mb-2">發音偏好（此裝置）</legend>
  {(['UK', 'US'] as const).map(value => <label key={value}>
   <input type="radio" name="accent" checked={accent === value} onChange={() => change(value)} /> {value === 'UK' ? '英式 UK' : '美式 US'}
  </label>)}
 </fieldset>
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
