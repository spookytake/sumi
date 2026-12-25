import { test } from 'node:test'
import assert from 'node:assert/strict'
import { locate, markdown } from '../lib/meeting'
test('Подсветка сохраняет переносы и буквальные символы', () => {
  const s = 'Да. Олег  проверит\nформу (v2.0)? Потом.'
  const range = locate(s, 'олег проверит форму (v2.0)?')
  assert.ok(range)
  assert.equal(s.slice(range[0], range[1]), 'Олег  проверит\nформу (v2.0)?')
  assert.equal(locate(s, 'нет такой фразы'), null)
})
test('Markdown передаёт состояние и экранирует пользовательский текст', () => {
  assert.ok(
    markdown({
      summary: 'Итоги',
      tasks: [
        { done: true, title: 'Проверить [форму]', owner: null, deadline: null, quote: 'форма' },
      ],
    }).includes('- [x] Проверить \\[форму\\]'),
  )
})
