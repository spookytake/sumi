import { useEffect, useRef } from 'react'
import { Mic, Square } from 'lucide-react'
type Speech = {
  lang: string
  continuous: boolean
  start: () => void
  stop: () => void
  abort: () => void
  onend: () => void
  onerror: () => void
  onresult: (e: {
    resultIndex: number
    results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>
  }) => void
}
export default function Voice({
  recording,
  setRecording,
  append,
  disabled,
  notify,
}: {
  recording: boolean
  setRecording: (v: boolean) => void
  append: (s: string) => void
  disabled: boolean
  notify: (s: string) => void
}) {
  const ref = useRef<Speech | null>(null)
  useEffect(
    () => () => {
      const r = ref.current
      ref.current = null
      r?.abort()
    },
    [],
  )
  function start() {
    if (ref.current) {
      ref.current.stop()
      return
    }
    const w = window as Window & {
      SpeechRecognition?: new () => Speech
      webkitSpeechRecognition?: new () => Speech
    }
    const Engine = w.SpeechRecognition || w.webkitSpeechRecognition
    if (!Engine) {
      notify('Браузер не поддерживает диктовку')
      return
    }
    if (
      !confirm(
        'Браузер может отправлять звук своему сервису распознавания. Добавить диктовку в конец текста?',
      )
    )
      return
    try {
      const r = new Engine()
      ref.current = r
      r.lang = 'ru-RU'
      r.continuous = true
      r.onresult = (e) => {
        if (ref.current !== r) return
        for (let i = e.resultIndex; i < e.results.length; i++)
          if (e.results[i].isFinal) append(e.results[i][0].transcript.trim())
      }
      r.onend = () => {
        if (ref.current === r) {
          ref.current = null
          setRecording(false)
        }
      }
      r.onerror = () => {
        if (ref.current === r) {
          notify('Диктовка недоступна. Проверьте микрофон и сеть.')
          r.onend()
        }
      }
      setRecording(true)
      r.start()
    } catch {
      ref.current = null
      setRecording(false)
      notify('Не удалось начать диктовку')
    }
  }
  return (
    <button
      className="icon"
      disabled={disabled}
      title={recording ? 'Остановить диктовку' : 'Диктовать'}
      aria-pressed={recording}
      onClick={start}
    >
      {recording ? <Square /> : <Mic />}
    </button>
  )
}
