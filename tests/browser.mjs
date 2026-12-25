import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import path from 'node:path'

const url = process.env.SUMI_URL || 'http://127.0.0.1:3217'
const browser = await chromium.launch()
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    permissions: ['clipboard-read', 'clipboard-write'],
  })
  page.setDefaultTimeout(7500)
  const bugs = []
  page.on('pageerror', (err) => bugs.push(err.message))
  let calls = 0
  page.on('request', (req) => {
    if (req.url().endsWith('/api/summary')) calls++
  })
  const btn = (name) => page.getByRole('button', { name, exact: true })
  const submit = page.locator('.input-panel .submit')
  const area = page.locator('#meeting')
  async function shot(name) {
    if (!process.env.SUMI_SHOTS) return
    await page.mouse.move(0, 0)
    await page.waitForTimeout(360)
    await page.screenshot({
      path: path.join(process.env.SUMI_SHOTS, name + '.png'),
      fullPage: true,
    })
  }
  async function expectFit() {
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true,
    )
  }
  await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 })
  assert.match(
    await page.locator('footer').innerText(),
    /Режим просмотра/,
    'Use a local server without an API key',
  )
  await shot('Sumi')
  await btn('Как это работает').click()
  await btn('Понятно').click()
  await btn('Тёмная тема').click()
  await shot('Sumi-dark')
  await btn('Светлая тема').click()
  for (const raw of ['', '   \n', 'x'.repeat(24001)]) {
    await area.fill(raw)
    await submit.click()
    assert.ok(await page.locator('#hint').innerText())
  }
  assert.equal(calls, 0)
  await area.fill('')
  await btn('Вставить пример').click()
  await area.press('Control+Enter')
  await page.locator('article').waitFor()
  assert.equal(calls, 1)
  assert.equal(await page.locator('details').count(), 2)
  assert.doesNotMatch((await page.locator('details').allInnerTexts()).join(' '), /пятниц/)
  await page.locator('summary').first().click()
  await page.locator('.source mark').waitFor()
  assert.equal(await page.locator('.source mark').innerText(), 'Аня подготовит макет')
  await btn('Скопировать').click()
  await page.getByText('Итоги скопированы').waitFor()
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  assert.match(copied, /Борис/)
  const [download] = await Promise.all([page.waitForEvent('download'), btn('Скачать .txt').click()])
  assert.equal(await readFile(await download.path(), 'utf8'), copied.replaceAll('\r\n', '\n'))
  await btn('Другие примеры').click()
  await btn('Встреча со сроками').click()
  await btn('Заменить').click()
  await submit.click()
  await page.getByText('до среды', { exact: true }).waitFor()
  await page.locator('summary').nth(1).click()
  await page.locator('blockquote').nth(1).waitFor()
  await page.getByText('Итоги скопированы').waitFor({ state: 'hidden' })
  await shot('Sumi-result')
  await btn('Другие примеры').click()
  await btn('Обсуждение без задач').click()
  await btn('Заменить').click()
  await submit.click()
  await page.getByText('На встрече задачи не обсуждали.').waitFor()
  await btn('Новая встреча').click()
  await btn('Отмена').click()
  assert.ok(await area.inputValue())
  await btn('Новая встреча').click()
  await btn('Очистить').click()
  assert.equal(await area.inputValue(), '')
  const input = page.locator('input[type=file]')
  await input.setInputFiles({
    name: 'invalid.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('bad'),
  })
  assert.match(await page.locator('#hint').innerText(), /UTF-8/)
  const transcript = 'Собственный текст встречи'
  await input.setInputFiles({
    name: 'meeting.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(transcript),
  })
  await page.waitForFunction(() => document.querySelector('textarea').value.length > 0)
  await submit.click()
  await page.locator('.failure').waitFor()
  assert.equal(await area.inputValue(), transcript)
  const pending = new Promise((resolve) => {
    page.route('**/api/summary', resolve, { times: 1 })
  })
  await btn('Повторить').click()
  await btn('Отменить').waitFor()
  assert.ok(await submit.isDisabled())
  const retry = await pending
  await retry.fulfill({ json: { summary: 'Повторная попытка успешна', tasks: [], demo: true } })
  await page.getByText('Повторная попытка успешна').waitFor()
  assert.equal(await area.inputValue(), transcript)
  await page.route('**/api/summary', () => {}, { times: 1 })
  await submit.click()
  await btn('Отменить').click()
  await page.locator('.empty').waitFor()
  assert.equal(await area.inputValue(), transcript)
  await page.unroute('**/api/summary')
  await area.fill('')
  for (const width of [1920, 1366, 1024, 768, 540, 320, 390]) {
    await page.setViewportSize({ width, height: 844 })
    await expectFit()
    if (width === 320) await shot('Sumi-small')
  }
  await shot('Sumi-mobile')
  await btn('Вставить пример').click()
  await submit.click()
  await page.locator('article').waitFor()
  await expectFit()
  await page.locator('summary').first().click()
  await page.locator('.row input').first().check()
  await page.getByTitle('Изменить задачу').first().click()
  await page.locator('input[name=deadline]').fill('завтра')
  await btn('Сохранить').click()
  await page.getByText('завтра', { exact: true }).waitFor()
  await page.getByTitle('Скопировать задачу').first().click()
  assert.match(await page.evaluate(() => navigator.clipboard.readText()), /✓ Аня.*завтра/)
  const [md] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTitle('Скачать Markdown').click(),
  ])
  assert.ok((await readFile(await md.path(), 'utf8')).includes('- [x] Аня'))
  await page.getByTitle('Сохранить в историю').click()
  await btn('Сохранить текущую встречу').click()
  await btn('Новая встреча').click()
  await btn('Очистить').click()
  await btn('Вернуть').click()
  assert.ok(await page.locator('.row input').first().isChecked())
  await page.reload({ waitUntil: 'networkidle' })
  await page.getByTitle('История', { exact: true }).click()
  await page.locator('.entry button').first().click()
  await page.getByText('завтра', { exact: true }).waitFor()
  await btn('Тёмная тема').click()
  await page.locator('summary').first().click()
  for (const width of [320, 390, 768, 1366]) {
    await page.setViewportSize({ width, height: 844 })
    await expectFit()
    if (width === 390) await shot('mobile-active')
  }
  assert.deepEqual(bugs, [])
  console.log(
    'OK: validation, examples, sources, clipboard, download, reset, file, retry, loading, cancellation, themes and mobile.',
  )
} finally {
  await browser.close()
}
