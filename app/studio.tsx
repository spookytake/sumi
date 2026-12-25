'use client'

import { useEffect, useRef, useState } from 'react'
import {
  ArrowDownToLine,
  History,
  BookmarkPlus,
  Share2,
  FileDown,
  Printer,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  CircleAlert,
  CircleHelp,
  Clipboard,
  ClipboardCheck,
  FileText,
  FileUp,
  LoaderCircle,
  Moon,
  Plus,
  RotateCw,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  X,
} from 'lucide-react'
import {
  markdown,
  locate,
  MAX_LENGTH,
  type Result,
  asText,
  sample,
  discussion,
  extended,
} from '../lib/meeting'
import Notes from './notes'

import Voice from './voice'
type Entry = { text: string; result: Result; date: string }
type Dialog = 'history' | 'help' | 'reset' | 'replace' | null

export default function Studio({
  preview,
  provider,
}: {
  preview: boolean
  provider: string | null
}) {
  const [drag, setDrag] = useState(false)
  const [language, setLanguage] = useState('ru')
  const [text, setText] = useState('')
  const [result, setResult] = useState<Result | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [validation, setValidation] = useState('')
  const [dark, setDark] = useState(false)
  const [dialog, setDialog] = useState<Dialog>(null)
  const [toast, setToast] = useState('')
  const [menu, setMenu] = useState(false)
  const editor = useRef<HTMLTextAreaElement>(null)
  const output = useRef<HTMLElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const popup = useRef<HTMLDialogElement>(null)
  const picker = useRef<HTMLDivElement>(null)
  const pending = useRef('')
  const controller = useRef<AbortController | null>(null)
  const messageTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [recording, setRecording] = useState(false)
  const locked = busy || recording
  const [active, select] = useState(-1)
  const [undo, setUndo] = useState<{ text: string; result: Result | null } | null>(null)
  const [saved, setSaved] = useState<Entry[]>([])
  const source = useRef<HTMLDivElement>(null)
  const range = locate(text, result?.tasks[active]?.quote ?? '')
  useEffect(() => {
    const box = source.current,
      mark = box?.querySelector('mark')
    if (box && mark) box.scrollTop = mark.offsetTop - box.clientHeight / 2 + mark.offsetHeight / 2
  }, [active, result])
  useEffect(() => {
    try {
      const list = JSON.parse(localStorage.getItem('sumi-saved') || '[]')
      if (Array.isArray(list)) setSaved(list)
    } catch {}
  }, [])
  function store(list: Entry[]) {
    try {
      localStorage.setItem('sumi-saved', JSON.stringify(list))
      setSaved(list)
      return true
    } catch {
      notify('Не удалось записать историю')
      return false
    }
  }
  function restore(entry: { text: string; result: Result | null }) {
    edit(entry.text)
    setResult(entry.result)
    setDialog(null)
    setUndo(null)
  }
  async function share() {
    if (!result) return
    if (!navigator.share) return copy()
    try {
      await navigator.share({ text: asText(result) })
    } catch (e) {
      if ((e as Error).name !== 'AbortError') notify('Не удалось поделиться')
    }
  }
  const over = text.length > MAX_LENGTH

  useEffect(() => {
    try {
      setDark(localStorage.getItem('sumi-theme') === 'ink')
    } catch {}
    function outside(e: PointerEvent) {
      if (!picker.current?.contains(e.target as Node)) setMenu(false)
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') setMenu(false)
      if (e.key === 'F1') {
        e.preventDefault()
        if (!document.querySelector('dialog[open]')) setDialog('help')
      }
      if (e.altKey && e.code === 'KeyO' && !document.querySelector('dialog[open]')) {
        e.preventDefault()
        file.current?.click()
      }
    }
    window.addEventListener('pointerdown', outside)
    window.addEventListener('keydown', escape)
    return () => {
      window.removeEventListener('pointerdown', outside)
      window.removeEventListener('keydown', escape)
      controller.current?.abort()
      if (messageTimer.current) clearTimeout(messageTimer.current)
    }
  }, [])
  useEffect(() => {
    if (dialog) popup.current?.showModal()
    else popup.current?.close()
  }, [dialog])
  function toggleTheme() {
    try {
      localStorage.setItem('sumi-theme', dark ? 'paper' : 'ink')
    } catch {}
    setDark(!dark)
  }
  function notify(message: string) {
    if (messageTimer.current) clearTimeout(messageTimer.current)
    setToast(message)
    messageTimer.current = setTimeout(() => setToast(''), 2600)
  }
  function edit(value: string) {
    select(-1)
    setUndo(null)
    setValidation('')
    setError('')
    setText(value)
    setResult(null)
  }
  function replace(value: string, confirm = true) {
    setMenu(false)
    if (confirm && text.trim() && text !== value) {
      pending.current = value
      setDialog(value ? 'replace' : 'reset')
      return
    }
    edit(value)
    if (!value && text) setUndo({ text, result })
    setDialog(null)
    requestAnimationFrame(() => {
      editor.current?.focus()
      editor.current?.setSelectionRange(0, 0)
    })
  }
  async function upload(f?: File) {
    if (!f || locked) return
    if (!f.name.toLowerCase().endsWith('.txt')) {
      setValidation('Подойдёт текстовый файл .txt в кодировке UTF-8.')
      return
    }
    if (f.size > MAX_LENGTH * 4) {
      setValidation('Файл слишком большой. Выберите текст до 24 000 символов.')
      return
    }
    try {
      const content = new TextDecoder('utf-8', { fatal: true }).decode(await f.arrayBuffer())
      if (!content.trim()) {
        setValidation('Файл пуст. Выберите другой или вставьте текст.')
        return
      }
      if (!controller.current) replace(content)
    } catch {
      setValidation('Не удалось прочитать файл. Сохраните его в UTF-8.')
    }
  }
  async function run() {
    if (controller.current || recording) return
    select(-1)
    setMenu(false)
    if (!text.trim() || over) {
      setValidation(
        over
          ? 'Сократите расшифровку до 24 000 символов.'
          : 'Сначала вставьте текст встречи или выберите пример.',
      )
      editor.current?.focus()
      return
    }
    const request = new AbortController()
    controller.current = request
    setBusy(true)
    setError('')
    setValidation('')
    setResult(null)
    if (matchMedia('(max-width: 760px)').matches)
      output.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
    const timer = setTimeout(() => request.abort('timeout'), 55000)
    try {
      const response = await fetch('/api/summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, language }),
        signal: request.signal,
      })
      const data = await response.json().catch(() => null)
      if (!response.ok || !data?.summary || !Array.isArray(data.tasks)) {
        setError(data?.error || 'Сервис временно недоступен. Попробуйте ещё раз.')
        return
      }
      setResult(data)
    } catch {
      if (!request.signal.aborted)
        setError('Проверьте подключение к интернету и попробуйте ещё раз.')
      if (request.signal.reason === 'timeout') setError('Не дождались ответа. Попробуйте ещё раз.')
    } finally {
      clearTimeout(timer)
      controller.current = null
      setBusy(false)
    }
  }
  async function copy() {
    if (!result) return
    try {
      await navigator.clipboard.writeText(asText(result))
      notify('Итоги скопированы')
    } catch {
      notify('Буфер обмена недоступен. Скачайте текст.')
    }
  }
  function download(md = false) {
    if (!result) return
    const url = URL.createObjectURL(
      new Blob([md ? markdown(result) : asText(result)], { type: 'text/plain;charset=utf-8' }),
    )
    const a = document.createElement('a')
    a.href = url
    a.download = 'Sumi — итоги встречи.' + (md ? 'md' : 'txt')
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  }
  return (
    <div className={'page' + (dark ? ' dark' : '') + (text.trim() ? ' working' : '')}>
      <header>
        <div className="wrap bar">
          <div className="brand">
            <img src="/mark.svg" width="38" height="38" alt="" />
            Sumi
          </div>
          <nav>
            <button
              className="icon"
              disabled={locked}
              title="История"
              onClick={() => setDialog('history')}
            >
              <History />
            </button>
            {undo && !text && <button onClick={() => restore(undo)}>Вернуть</button>}
            {text.trim() && (
              <button
                className="new"
                aria-label="Новая встреча"
                disabled={locked}
                onClick={() => replace('')}
              >
                <Plus />
                Новая встреча
              </button>
            )}
            <button
              className="help"
              aria-label="Как это работает"
              onClick={() => setDialog('help')}
            >
              <CircleHelp />
              <span>Как это работает</span>
            </button>
            <span className="divider" />
            <button
              className="icon"
              aria-label={dark ? 'Светлая тема' : 'Тёмная тема'}
              title="Сменить тему"
              onClick={toggleTheme}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
          </nav>
        </div>
      </header>
      <main>
        <div className="scene">
          <div className="landscape" aria-hidden="true" />
          <div className="wrap hero">
            <h1>
              Итоги встречи<span>.</span>
            </h1>
            <p>
              Превратите расшифровку разговора <br />в краткое резюме и список задач.
            </p>
          </div>
        </div>
        <div className="wrap workspace">
          <section className="panel input-panel">
            <div className="panel-top">
              <h2>
                <FileText />
                <label htmlFor="meeting">Расшифровка</label>
              </h2>
              <input
                type="file"
                ref={file}
                hidden
                accept=".txt,text/plain"
                onChange={(e) => {
                  void upload(e.target.files?.[0])
                  e.target.value = ''
                }}
              />
              <div className="tools">
                <Voice
                  notify={notify}
                  recording={recording}
                  setRecording={setRecording}
                  disabled={busy || !!result}
                  append={(v) => {
                    setText((old) => old + (old ? ' ' : '') + v)
                    setValidation('')
                    setError('')
                    setUndo(null)
                  }}
                />
                <button
                  aria-label="Загрузить .txt"
                  className="upload"
                  disabled={locked}
                  title="Текстовый файл .txt"
                  onClick={() => file.current?.click()}
                >
                  <FileUp />
                  Загрузить .txt
                </button>
              </div>
            </div>
            <div
              onDragOver={(e) => {
                if (e.dataTransfer.types.includes('Files')) {
                  e.preventDefault()
                  if (!locked) setDrag(true)
                }
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDrag(false)
              }}
              onDrop={(e) => {
                setDrag(false)
                if (e.dataTransfer.files.length) {
                  e.preventDefault()
                  void upload(e.dataTransfer.files[0])
                }
              }}
              className={
                'editor' + (drag ? ' dragging' : '') + (validation || over ? ' invalid' : '')
              }
            >
              {range && (
                <>
                  <div className="source" ref={source}>
                    {text.slice(0, range[0])}
                    <mark>{text.slice(range[0], range[1])}</mark>
                    {text.slice(range[1])}
                  </div>
                  <div className="back">
                    <button
                      onClick={() => {
                        select(-1)
                        requestAnimationFrame(() => editor.current?.focus())
                      }}
                    >
                      К тексту
                    </button>
                    <button
                      onClick={() =>
                        output.current
                          ?.querySelector('details[open]')
                          ?.scrollIntoView({ block: 'center' })
                      }
                    >
                      К задаче ↓
                    </button>
                  </div>
                </>
              )}
              <textarea
                id="meeting"
                ref={editor}
                value={text}
                readOnly={locked}
                hidden={!!range}
                spellCheck={false}
                aria-invalid={Boolean(validation || over)}
                aria-describedby="hint"
                onChange={(e) => edit(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                    e.preventDefault()
                    void run()
                  }
                }}

                placeholder="Вставьте сюда текст встречи…"
              />
              <div className="editor-bottom">
                <div className="picker" ref={picker}>
                  <button className="example" disabled={locked} onClick={() => replace(sample)}>
                    <BookOpen />
                    Вставить пример
                  </button>
                  <button
                    className="more"
                    aria-label="Другие примеры"
                    aria-expanded={menu}
                    disabled={locked}
                    onClick={() => setMenu(!menu)}
                  >
                    <ChevronDown />
                  </button>
                  {menu && (
                    <div className="examples">
                      <button onClick={() => replace(sample)}>Запуск продукта</button>
                      <button onClick={() => replace(extended)}>Встреча со сроками</button>
                      <button onClick={() => replace(discussion)}>Обсуждение без задач</button>
                    </div>
                  )}
                </div>
                <span className={'count' + (over ? ' over' : '')}>
                  {text.length.toLocaleString('ru-RU')} / 24 000
                </span>
              </div>
            </div>
            {!preview && (
              <label className="lang">
                Язык резюме и задач
                <select
                  value={language}
                  disabled={locked}
                  onChange={(e) => setLanguage(e.target.value)}
                >
                  <option value="ru">Русский</option>
                  <option value="en">English</option>
                </select>
              </label>
            )}
            <div id="hint" role="alert">
              {recording
                ? 'Идёт диктовка · нажмите ■ для остановки'
                : validation || (over ? 'Сократите расшифровку до 24 000 символов.' : '')}
            </div>
            <button
              className="submit"
              disabled={locked}
              onClick={run}
              aria-keyshortcuts="Control+Enter Meta+Enter"
            >
              {busy ? (
                <>
                  <LoaderCircle className="spin" />
                  Обрабатываем…
                </>
              ) : error ? (
                <>
                  <RotateCw />
                  Повторить запрос
                </>
              ) : (
                <>
                  <Sparkles />
                  {result ? 'Составить заново' : 'Составить резюме'}
                </>
              )}
              <span className="keys">Ctrl ↵</span>
            </button>
          </section>
          <section className="panel output" ref={output} aria-label="Результат">
            <div className="panel-top">
              <h2>
                <ClipboardCheck />
                Результат
              </h2>
              {result && (
                <div className="tools">
                  <button
                    className="icon"
                    title="Сохранить в историю"
                    onClick={() => setDialog('history')}
                  >
                    <BookmarkPlus />
                  </button>
                  <button className="icon" title="Поделиться" onClick={share}>
                    <Share2 />
                  </button>
                  <button className="icon" title="Печать или PDF" onClick={() => window.print()}>
                    <Printer />
                  </button>
                  <button className="icon" title="Скачать Markdown" onClick={() => download(true)}>
                    <FileDown />
                  </button>
                  <button
                    className="icon"
                    title="Скопировать"
                    aria-label="Скопировать"
                    onClick={copy}
                  >
                    <Clipboard />
                  </button>
                  <button
                    className="icon"
                    title="Скачать .txt"
                    aria-label="Скачать .txt"
                    onClick={() => download()}
                  >
                    <ArrowDownToLine />
                  </button>
                </div>
              )}
            </div>
            <div className="response" aria-live="polite">
              {busy ? (
                <div className="center">
                  <img className="crane floating" alt="" src="/crane.webp" />
                  <h3>Собираем итоги…</h3>
                  <button onClick={() => controller.current?.abort()}>Отменить</button>
                </div>
              ) : error ? (
                <div className="center failure">
                  <CircleAlert />
                  <h3>Не удалось составить резюме</h3>
                  <p>{error}</p>
                  <button onClick={run}>
                    <RotateCw />
                    Повторить
                  </button>
                </div>
              ) : result ? (
                <Notes
                  result={result}
                  change={setResult}
                  active={active}
                  select={select}
                  notify={notify}
                />
              ) : (
                <div className="center empty">
                  <img className="crane" alt="" src="/crane.webp" />
                  <h3>Здесь появятся итоги</h3>
                  <p>
                    Добавьте расшифровку и нажмите
                    <br />
                    «Составить резюме»
                  </p>
                </div>
              )}
            </div>
          </section>
        </div>
      </main>
      <footer className="wrap">
        <ShieldCheck />
        {preview
          ? 'Режим просмотра · доступны три готовых примера'
          : provider
            ? `Текст обрабатывает ${provider}. История сохраняется только по вашему выбору в браузере.`
            : 'Сервис пока не подключён к модели.'}
      </footer>
      <div role="status" className={'toast' + (toast ? ' shown' : '')}>
        <Check />
        {toast}
      </div>
      <dialog
        ref={popup}
        onCancel={() => setDialog(null)}
        onClick={(e) => {
          if (e.target === popup.current) setDialog(null)
        }}
      >
        <div className="dialog-content">
          <button className="icon close" aria-label="Закрыть" onClick={() => setDialog(null)}>
            <X />
          </button>
          {dialog === 'history' ? (
            <>
              <h2>История встреч</h2>
              <p>
                Сохраняйте расшифровку и итоги вручную. Они будут доступны всем, кто пользуется этим
                профилем браузера. До 10 встреч.
              </p>
              {result && (
                <button
                  className="submit"
                  onClick={() => {
                    const next = saved.filter((e) => e.text !== text)
                    if (next.length >= 10) {
                      alert('Удалите одну из сохранённых встреч.')
                      return
                    }
                    if (
                      store([{ text, result, date: new Date().toLocaleString('ru-RU') }, ...next])
                    ) {
                      setDialog(null)
                      notify('Сохранено в этом браузере')
                    }
                  }}
                >
                  Сохранить текущую встречу
                </button>
              )}
              {!saved.length && <p>Пока нет сохранённых встреч.</p>}
              {saved.map((e, i) => (
                <div className="entry" key={e.date + i}>
                  <button
                    onClick={() => {
                      if (!text || confirm('Заменить текущую встречу сохранённой?')) restore(e)
                    }}
                  >
                    <small>{e.date}</small>
                    {e.result.summary.slice(0, 100)}
                  </button>
                  <button
                    className="icon"
                    title="Удалить встречу"
                    onClick={() => {
                      if (confirm('Удалить эту запись из истории?'))
                        store(saved.filter((_, j) => i !== j))
                    }}
                  >
                    <Trash2 />
                  </button>
                </div>
              ))}
            </>
          ) : dialog === 'help' ? (
            <>
              <h2>Как это работает</h2>
              <p>
                F1 — справка · Alt + O — открыть TXT · Ctrl или ⌘ + Enter — обработать текст в поле
                ввода · Esc — закрыть окно.
              </p>
              <p>
                Вставьте текст или загрузите файл .txt до 24 000 символов. Чтобы попробовать без
                своих данных, выберите пример под полем.
              </p>
              <p>
                Нажмите «Составить резюме» или Ctrl + Enter. Под каждой задачей можно раскрыть
                исходную цитату. Если срок или исполнитель не названы, они не появятся в задаче.
              </p>
              <p>
                {preview
                  ? 'Сейчас включён просмотр без API. Для трёх примеров подготовлены ответы. Для своего текста подключите OrcaRouter, Groq или DeepSeek.'
                  : provider
                    ? `Расшифровка передаётся в ${provider}. Удалите конфиденциальную информацию до отправки.`
                    : 'Сервис пока не подключён к модели.'}{' '}
                Скопируйте или скачайте результат до закрытия страницы.
              </p>
              <button className="submit" onClick={() => setDialog(null)}>
                Понятно
                <ArrowRight />
              </button>
            </>
          ) : (
            <>
              <h2>{dialog === 'replace' ? 'Заменить текст?' : 'Начать новую встречу?'}</h2>
              <p>Текущая расшифровка и итоги будут удалены с этой страницы.</p>
              <div className="actions">
                <button onClick={() => setDialog(null)}>Отмена</button>
                <button className="submit" onClick={() => replace(pending.current, false)}>
                  <Trash2 />
                  {dialog === 'replace' ? 'Заменить' : 'Очистить'}
                </button>
              </div>
            </>
          )}
        </div>
      </dialog>
    </div>
  )
}
