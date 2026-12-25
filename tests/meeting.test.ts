import assert from 'node:assert/strict'
import { test } from 'node:test'
import { POST } from '../app/api/summary/route'
import { readResult } from '../lib/summarize'
import { getProvider } from '../lib/config'
import { examples } from '../lib/examples'
import { sample, discussion, extended, MAX_LENGTH, asText } from '../lib/meeting'

// Never use credentials inherited from the shell in this test process.
process.env.ORCAROUTER_API_KEY = ''
process.env.GROQ_API_KEY = ''
process.env.DEEPSEEK_API_KEY = ''
test('Ключ OrcaRouter по ошибке в поле другого сервиса не пересылается', () => {
  process.env.DEEPSEEK_API_KEY = 'sk-orca-test'
  assert.equal(getProvider(), null)
  process.env.DEEPSEEK_API_KEY = ''
})
test('Имя и дата не берутся из части другого слова или числа', () => {
  const quote = 'Таня обновит сайт 15 мая'
  const answer = {
    summary: 'Обновление',
    tasks: [{ title: 'Обновить сайт', owner: 'Аня', deadline: '5 мая', quote }],
  }
  const task = readResult(JSON.stringify(answer), quote).tasks[0]
  assert.equal(task.owner, null)
  assert.equal(task.deadline, null)
})
test('Лимит тела без Content-Length, некорректный JSON и чужой источник', async () => {
  assert.equal((await send('x'.repeat(150001))).status, 413)
  const bad = new Request('http://localhost/api/summary', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{',
  })
  assert.equal((await POST(bad)).status, 400)
  assert.equal((await send(sample, { 'sec-fetch-site': 'same-site' })).status, 403)
})
function send(text: unknown, headers = {}) {
  return POST(
    new Request('http://localhost/api/summary', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({ text }),
    }),
  )
}
const fixture = examples.get(sample)!
test('Релиз в пятницу не задаёт срок для Ани и Бориса', () => {
  const answer = {
    ...fixture,
    tasks: fixture.tasks.map((task) => ({ ...task, deadline: 'в пятницу' })),
  }
  assert.deepEqual(readResult(JSON.stringify(answer), sample), fixture)
})
test('Сохраняются только подтверждённые ответственные и сроки', () => {
  const meeting = examples.get(extended)!
  const input = structuredClone(meeting)
  input.tasks[2].owner = 'Олег'
  assert.deepEqual(readResult(JSON.stringify(input), extended), meeting)
  assert.match(asText(meeting), /Олег — Отправить приглашения \(до среды\)/)
})
test('Пустой список задач явно обозначается в экспорте', () => {
  assert.match(asText(examples.get(discussion)!), /задачи не обсуждали/)
})
test('Отказ при выдуманной цитате, неверной схеме или сломанном JSON', () => {
  for (const content of [JSON.stringify(fixture), '{}', '{'])
    assert.throws(() => readResult(content, discussion))
})
test('Проверка формата и размера тела до вызова модели', async () => {
  for (const value of ['   \n', null, 42]) assert.equal((await send(value)).status, 400)
  assert.equal((await send('a'.repeat(MAX_LENGTH + 1))).status, 413)
  assert.equal((await send(sample, { 'Content-Type': 'text/plain' })).status, 415)
  assert.equal((await send(sample, { 'sec-fetch-site': 'cross-site' })).status, 403)
})
test('Без ключа нет скрытой замены модели примерами', async () => {
  process.env.DEEPSEEK_API_KEY = ''
  process.env.SUMI_PREVIEW = 'false'
  assert.equal((await send(sample)).status, 503)
  process.env.SUMI_PREVIEW = 'true'
  assert.equal((await send('другая встреча')).status, 503)
  const response = await send(sample)
  assert.deepEqual(await response.json(), { ...fixture, demo: true })
})
test('При наличии ключа даже примеры уходят в API, возвращается проверенный ответ', async (t) => {
  process.env.DEEPSEEK_API_KEY = 'test-only'
  process.env.SUMI_PREVIEW = 'true'
  const mock = t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    assert.equal(url, 'https://api.deepseek.com/chat/completions')
    assert.equal(new Headers(options.headers).get('authorization'), 'Bearer test-only')
    const body = JSON.parse(String(options.body))
    assert.equal(JSON.parse(body.messages[1].content).transcript, sample)
    assert.equal(body.response_format.type, 'json_object')
    return Response.json({
      choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(fixture) } }],
    })
  })
  const response = await send(sample)
  assert.equal(mock.mock.callCount(), 1)
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await response.json(), { ...fixture, demo: false })
})
test('Groq получает запрос к GPT-OSS со строгой схемой и своим ключом', async (t) => {
  process.env.GROQ_API_KEY = 'groq-test'
  process.env.DEEPSEEK_API_KEY = 'deepseek-test'
  process.env.SUMI_PREVIEW = 'true'
  const mock = t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    assert.equal(url, 'https://api.groq.com/openai/v1/chat/completions')
    assert.equal(new Headers(options.headers).get('authorization'), 'Bearer groq-test')
    const body = JSON.parse(String(options.body))
    assert.equal(body.model, 'openai/gpt-oss-120b')
    assert.equal(body.response_format.json_schema.strict, true)
    assert.deepEqual(
      body.response_format.json_schema.schema.properties.tasks.items.properties.deadline.type,
      ['string', 'null'],
    )
    assert.equal(body.thinking, undefined)
    assert.equal(JSON.parse(body.messages[1].content).transcript, sample)
    return Response.json({
      choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(fixture) } }],
    })
  })
  const response = await send(sample)
  assert.equal(mock.mock.callCount(), 1)
  assert.deepEqual(await response.json(), { ...fixture, demo: false })
})
test('Лимит Groq не приводит к передаче встречи другому провайдеру', async (t) => {
  process.env.GROQ_API_KEY = 'groq-test'
  process.env.DEEPSEEK_API_KEY = 'deepseek-test'
  const mock = t.mock.method(
    globalThis,
    'fetch',
    async () => new Response('private!', { status: 429 }),
  )
  const response = await send(sample)
  assert.equal(response.status, 429)
  assert.match((await response.json()).error, /Groq/)
  assert.equal(mock.mock.callCount(), 1)
})
test('Ошибки провайдера не раскрывают служебный текст', async (t) => {
  process.env.GROQ_API_KEY = ''
  process.env.DEEPSEEK_API_KEY = 'test-only'
  let status = 401
  t.mock.method(globalThis, 'fetch', async () => new Response('private!', { status }))
  for (const [provider, expected] of [
    [401, 503],
    [413, 413],
    [429, 429],
    [500, 502],
    [200, 502],
  ]) {
    status = provider
    const response = await send(sample)
    assert.equal(response.status, expected)
    assert.doesNotMatch(await response.text(), /private!/)
  }
})
