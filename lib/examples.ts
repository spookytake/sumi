import { sample, discussion, extended, type Meeting } from './meeting'

// Explicit local fixtures for reviewing the UI before adding a key.
export const examples = new Map<string, Meeting>([
  [
    sample,
    {
      summary: 'Команда договорилась выпустить первую версию в пятницу.',
      tasks: [
        { title: 'Подготовить макет', owner: 'Аня', deadline: null, quote: 'Аня подготовит макет' },
        { title: 'Проверить форму', owner: 'Борис', deadline: null, quote: 'Борис проверит форму' },
      ],
    },
  ],
  [
    discussion,
    {
      summary: 'Участники обсудили отзывы о новой навигации и отметили, что меню стало понятнее.',
      tasks: [],
    },
  ],
  [
    extended,
    {
      summary:
        'Регистрация на конференцию откроется 15 мая. Дизайн письма решили пока оставить без изменений.',
      tasks: [
        {
          title: 'Обновить страницу',
          owner: 'Илья',
          deadline: null,
          quote: 'Илья: Хорошо, я обновлю страницу.',
        },
        {
          title: 'Отправить приглашения',
          owner: 'Олег',
          deadline: 'до среды',
          quote: 'Олег отправит приглашения до среды.',
        },
        {
          title: 'Проверить мобильную версию',
          owner: null,
          deadline: null,
          quote: 'Ещё нужно проверить мобильную версию.',
        },
      ],
    },
  ],
])
