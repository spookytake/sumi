import { useEffect, useRef, useState } from 'react'
import { CalendarDays, ChevronDown, UserRound, Copy, Pencil, ArrowUpRight } from 'lucide-react'
import { type Result, asText } from '../lib/meeting'

export default function Notes({
  result,
  change,
  active,
  select,
  notify,
}: {
  result: Result
  change: (r: Result) => void
  active: number
  select: (i: number) => void
  notify: (s: string) => void
}) {
  const [editing, setEditing] = useState<number | null>(null)
  const modal = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (editing !== null) modal.current?.showModal()
  }, [editing])
  const task = editing !== null ? result.tasks[editing] : undefined
  function patch(i: number, values: Partial<Result['tasks'][number]>) {
    change({ ...result, tasks: result.tasks.map((t, j) => (i === j ? { ...t, ...values } : t)) })
  }
  const done = result.tasks.filter((t) => t.done).length
  return (
    <article>
      <h3>
        Резюме встречи {result.demo && <small>Демо</small>}
        <button className="icon" title="Изменить резюме" onClick={() => setEditing(-1)}>
          <Pencil />
        </button>
      </h3>
      <p>{result.summary}</p>
      <h3>
        Задачи{' '}
        <small>
          {done ? done + ' из ' : ''}
          {result.tasks.length}
        </small>
      </h3>
      {!result.tasks.length ? (
        <p>На встрече задачи не обсуждали.</p>
      ) : (
        result.tasks.map((t, i) => (
          <div key={i} className={'row' + (active === i ? ' selected' : '')}>
            <input
              type="checkbox"
              checked={!!t.done}
              aria-label={'Выполнено — ' + t.title}
              onChange={(e) => patch(i, { done: e.target.checked })}
            />
            <details open={active === i}>
              <summary
                title="Показать цитату"
                onClick={(e) => {
                  e.preventDefault()
                  select(active === i ? -1 : i)
                }}
              >
                <span className="task">
                  <span className={t.done ? 'done' : ''}>{t.title}</span>
                  {(t.owner || t.deadline) && (
                    <span className="meta">
                      {t.owner && (
                        <span>
                          <UserRound />
                          {t.owner}
                        </span>
                      )}
                      {t.deadline && (
                        <span>
                          <CalendarDays />
                          {t.deadline}
                        </span>
                      )}
                    </span>
                  )}
                </span>
                <ChevronDown />
              </summary>
              <blockquote>{t.quote}</blockquote>
              <div className="rowtools">
                <button
                  onClick={() =>
                    document
                      .querySelector('.source mark')
                      ?.scrollIntoView({ block: 'center', behavior: 'smooth' })
                  }
                >
                  К цитате <ArrowUpRight />
                </button>
                <button title="Изменить задачу" onClick={() => setEditing(i)}>
                  <Pencil />
                  Изменить
                </button>
                <button
                  title="Скопировать задачу"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(
                        asText({ ...result, tasks: [t] })
                          .split('\n')
                          .at(-1)!,
                      )
                      notify('Задача скопирована')
                    } catch {
                      notify('Буфер обмена недоступен')
                    }
                  }}
                >
                  <Copy />
                  Копировать
                </button>
              </div>
            </details>
          </div>
        ))
      )}
      <dialog ref={modal} onClose={() => setEditing(null)}>
        {editing !== null && (
          <form
            className="dialog-content"
            onSubmit={(e) => {
              e.preventDefault()
              const data = new FormData(e.currentTarget)
              const field = (key: string) => String(data.get(key) || '').trim()
              if (!field('body')) return
              if (task)
                patch(editing, {
                  title: field('body'),
                  owner: field('owner') || null,
                  deadline: field('deadline') || null,
                })
              else change({ ...result, summary: field('body') })
              modal.current?.close()
            }}
          >
            <h2>{task ? 'Изменить задачу' : 'Изменить резюме'}</h2>
            <label>
              {task ? 'Задача' : 'Резюме'}
              <textarea
                required
                name="body"
                defaultValue={task?.title ?? result.summary}
                onInput={(e) =>
                  e.currentTarget.setCustomValidity(
                    e.currentTarget.value.trim() ? '' : 'Введите текст',
                  )
                }
              />
            </label>
            {task && (
              <>
                <label>
                  Ответственный
                  <input name="owner" defaultValue={task.owner ?? ''} />
                </label>
                <label>
                  Срок
                  <input name="deadline" defaultValue={task.deadline ?? ''} />
                </label>
                <p>Исходная цитата останется без изменений.</p>
              </>
            )}
            <div className="actions">
              <button type="button" onClick={() => modal.current?.close()}>
                Отмена
              </button>
              <button className="submit">Сохранить</button>
            </div>
          </form>
        )}
      </dialog>
    </article>
  )
}
