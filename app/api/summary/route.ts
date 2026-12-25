import { MAX_LENGTH } from '../../../lib/meeting'
import { examples } from '../../../lib/examples'
import { getProvider, previewEnabled } from '../../../lib/config'
import { ProviderError, summarize } from '../../../lib/summarize'

export const maxDuration = 60
const respond = (data: object, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
const error = (message: string, status: number) => respond({ error: message }, status)

// Check the actual bytes even when the client omits Content-Length.
const byteLimit = 150_000
async function readBody(request: Request): Promise<unknown> {
  const reader = request.body?.getReader()
  if (!reader) return null
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let bytes = 0
  let json = ''
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      bytes += value.byteLength
      if (bytes > byteLimit) {
        void reader.cancel().catch(() => {})
        return undefined
      }
      json += decoder.decode(value, { stream: true })
    }
    return JSON.parse(json + decoder.decode())
  } catch {
    return null
  } finally {
    reader.releaseLock()
  }
}

// Bound calls per warm process. Multi-instance deployments need a shared quota.
let requests = 0
let resetAt = 0
function available() {
  if (Date.now() >= resetAt) {
    resetAt = Date.now() + 60_000
    requests = 0
  }
  return ++requests <= 12
}

export async function POST(request: Request) {
  const site = request.headers.get('sec-fetch-site')
  if (site && site !== 'same-origin' && site !== 'none')
    return error('Отправьте запрос со страницы приложения.', 403)
  if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json')
    return error('Ожидается JSON.', 415)
  if (Number(request.headers.get('content-length')) > byteLimit)
    return error('Слишком большой запрос.', 413)
  const body = await readBody(request)
  if (body === undefined) return error('Слишком большой запрос.', 413)
  if (
    !body ||
    typeof body !== 'object' ||
    !('text' in body) ||
    typeof body.text !== 'string' ||
    !body.text.trim()
  )
    return error('Введите текст встречи.', 400)
  if (body.text.length > MAX_LENGTH) return error('Сократите расшифровку до 24 000 символов.', 413)
  const language = 'language' in body ? body.language : 'ru'
  if (language !== 'ru' && language !== 'en')
    return error('Выберите русский или английский язык.', 400)
  const text = body.text.trim()
  const provider = getProvider()
  if (!provider) {
    if (previewEnabled()) {
      const sample = examples.get(text)
      if (!sample)
        return error(
          'Это режим просмотра. Выберите готовый пример или подключите API для своего текста.',
          503,
        )
      return respond({ ...sample, demo: true })
    }
    return error('Сервис пока не подключён к модели. Сообщите владельцу приложения.', 503)
  }
  if (!available()) return error('Много запросов. Повторите через минуту.', 429)
  const timeout = AbortSignal.timeout(48_000)
  try {
    const meeting = await summarize(
      text,
      provider,
      AbortSignal.any([timeout, request.signal]),
      language,
    )
    return respond({ ...meeting, demo: false })
  } catch (e) {
    if (timeout.aborted || request.signal.aborted)
      return error('Ответ задержался. Попробуйте ещё раз или сократите текст.', 504)
    if (e instanceof ProviderError) {
      if (e.reason === 'err_free_access_denied')
        return error(
          'Бесплатный доступ OrcaRouter не активирован. Владельцу приложения нужно проверить привязку GitHub в OrcaRouter.',
          503,
        )
      if (e.status === 503 && provider.name === 'OrcaRouter')
        return error(
          'Бесплатная модель OrcaRouter недоступна или не удалось проверить тариф. Попробуйте позже.',
          503,
        )
      if (e.status === 413)
        return error('Текст превышает лимит модели. Сократите расшифровку и повторите запрос.', 413)
      if (e.status === 429)
        return error(
          `Достигнут лимит запросов или токенов ${provider.name}. Попробуйте позже.`,
          429,
        )
      if ([401, 402, 403].includes(e.status))
        return error('Модель недоступна. Владельцу приложения нужно проверить доступ к API.', 503)
    }
    return error('Не удалось получить корректное резюме. Попробуйте ещё раз.', 502)
  }
}
