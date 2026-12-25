export const MAX_LENGTH = 24_000
export type Task = { title: string; owner: string | null; deadline: string | null; quote: string }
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
      '• ' +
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
