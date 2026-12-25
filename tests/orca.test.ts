import assert from 'node:assert/strict'
import { test } from 'node:test'
import { POST } from '../app/api/summary/route'
import { sample } from '../lib/meeting'
import { examples } from '../lib/examples'

const id = 'deepseek/deepseek-v4.1-flash-1214-free'
process.env.ORCAROUTER_API_KEY = 'orca-test'
process.env.GROQ_API_KEY = 'must-not-use'
function send(language = 'ru') {
  return POST(
    new Request('http://localhost/api/summary', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: sample, language }),
    }),
  )
}
test('OrcaRouter проверяет тариф без ключа, затем отправляет только на бесплатную модель', async (t) => {
  let tooLong = false
  let denied = false
  const mock = t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    if (url === 'https://api.orcarouter.ai/v1/models') {
      assert.equal(init.headers, undefined)
      assert.equal(init.body, undefined)
      return Response.json({ data: [{ id, pricing: { request: '0.000000' } }] })
    }
    assert.equal(url, 'https://api.orcarouter.ai/v1/chat/completions')
    assert.equal(new Headers(init.headers).get('authorization'), 'Bearer orca-test')
    assert.equal(JSON.parse(String(init.body)).model, id)
    if (denied)
      return Response.json(
        { error: { metadata: { reason: 'err_free_access_denied' } } },
        { status: 429 },
      )
    if (tooLong)
      return Response.json(
        { error: { metadata: { reason: 'err_free_prompt_cap' } } },
        { status: 400 },
      )
    return Response.json({
      choices: [
        { finish_reason: 'stop', message: { content: JSON.stringify(examples.get(sample)) } },
      ],
    })
  })
  assert.deepEqual(await (await send()).json(), { ...examples.get(sample), demo: false })
  assert.equal((await send('invalid')).status, 400)
  assert.equal((await send('en')).status, 200)
  const payload = JSON.parse(String(mock.mock.calls[3].arguments[1]?.body))
  assert.match(payload.messages[0].content, /английском/)
  tooLong = true
  assert.equal((await send()).status, 413)
  denied = true
  const response = await send()
  assert.equal(response.status, 503)
  assert.match((await response.json()).error, /GitHub/)
  assert.equal(mock.mock.callCount(), 8)
})
test('При платном тарифе или исчезновении модели расшифровка не отправляется', async (t) => {
  let data: unknown[] = []
  const mock = t.mock.method(globalThis, 'fetch', async () => Response.json({ data }))
  assert.equal((await send()).status, 503)
  data = [{ id, pricing: { request: '0.010000' } }]
  assert.equal((await send()).status, 503)
  assert.equal(mock.mock.callCount(), 2)
})
