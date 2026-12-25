export const MAX_LENGTH = 24_000
export type Task = {
  done?: boolean
  title: string
  owner: string | null
  deadline: string | null
  quote: string
}
export type Meeting = { summary: string; tasks: Task[] }
export type Result = Meeting & { demo: boolean }

export const sample =
  'Договорились выпустить первую версию в пятницу. Аня подготовит макет, Борис проверит форму.'
export const discussion =
  'В начале встречи обсудили отзывы о новой навигации. Участники отметили, что меню стало понятнее. Новых задач не ставили.'
export const extended =
  'Марина: Открываем регистрацию на конференцию 15 мая.\nИлья: Хорошо, я обновлю страницу.\nМарина: Олег отправит приглашения до среды. Ещё нужно проверить мобильную версию.\nИлья: А дизайн письма менять будем?\nМарина: Пока оставим как есть.'

export function asText(m: Meeting) {
  const lines = m.tasks.map(
    (t) =>
      (t.done ? '✓ ' : '• ') +
      (t.owner ? t.owner + ' — ' : '') +
      t.title +
      (t.deadline ? ' (' + t.deadline + ')' : ''),
  )
  return [
    'Резюме встречи',
    m.summary,
    '',
    'Задачи',
    ...(lines.length ? lines : ['На встрече задачи не обсуждали.']),
  ].join('\n')
}
export function markdown(m: Meeting) {
  const escape = (s: string) => s.replace(/([\\`*_{}[\]()#+.!<>|~-])/g, '\\$1')
  return [
    '## Резюме встречи',
    '',
    escape(m.summary),
    '',
    '## Задачи',
    '',
    ...(m.tasks.length
      ? m.tasks.map(
          (t) =>
            '- [' +
            (t.done ? 'x' : ' ') +
            '] ' +
            escape(
              (t.owner ? t.owner + ' — ' : '') +
                t.title +
                (t.deadline ? ' (' + t.deadline + ')' : ''),
            ),
        )
      : ['На встрече задачи не обсуждали.']),
  ].join('\n')
}
export function locate(text: string, quote: string) {
  if (!quote.trim()) return null
  const pattern = quote
    .trim()
    .split(/\s+/)
    .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('\\s+')
  const match = new RegExp(pattern, 'iu').exec(text)
  return match ? [match.index, match.index + match[0].length] : null
}
