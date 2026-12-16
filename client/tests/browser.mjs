import { chromium } from 'playwright-core'
import { createRequire } from 'node:module'
import { randomBytes } from 'node:crypto'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import app from '../../server/app.js'
const backend = createRequire(
  new URL('../../server/package.json', import.meta.url),
)
const mongoose = backend('mongoose')
const express = backend('express')
const { MongoMemoryServer } = backend('mongodb-memory-server-core')
process.env.JWT_SECRET = randomBytes(48).toString('hex')
const db = await MongoMemoryServer.create()
let browser, server
try {
  await mongoose.connect(db.getUri('browser_test'))
  const host = express()
  host.use('/api', (req, res, next) => {
    req.url = '/api' + req.url
    app(req, res, next)
  })
  host.use(express.static(resolve('dist')))
  host.get('/{*path}', (req, res) => res.sendFile(resolve('dist/index.html')))
  server = host.listen(0, '127.0.0.1')
  await new Promise((r) => server.once('listening', r))
  const base = 'http://127.0.0.1:' + server.address().port
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  })
  page.setDefaultTimeout(6000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const input = (name) => page.locator('[name="' + name + '"]')
  const click = (role, name) =>
    page.getByRole(role, { name, exact: true }).first().click()
  const button = (name) => click('button', name),
    link = (name) => click('link', name)
  const see = (text) => page.getByText(text, { exact: true }).first().waitFor()
  async function shot(name) {
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(250)
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      name + ' horizontal overflow',
    )
    await page.screenshot({
      path: '../docs/screenshots/' + name + '.png',
      fullPage: true,
    })
  }
  const password = randomBytes(12).toString('hex')
  const email = 'demo@example.org'
  await page.goto(base + '/incidents')
  await see('Welcome back')
  await shot('login')
  await link('Create account')
  await shot('registration')
  await input('name').fill('Alex Morgan')
  await input('email').fill(email)
  await input('password').fill(password)
  await button('Create account')
  await see('No incidents to show.')
  const outage = (route) =>
    route.fulfill({ status: 503, json: { error: 'Temporarily unavailable' } })
  await page.route('**/api/auth/me', outage, { times: 1 })
  await page.reload()
  await see('No incidents to show.')
  await page.route('**/api/auth/me', outage, { times: 2 })
  await page.reload()
  await page.locator('[role="alert"],input[name="email"]').first().waitFor()
  assert(
    await page.evaluate(() => Boolean(sessionStorage.token)),
    '503 must preserve the session',
  )
  await button('Retry')
  await see('No incidents to show.')
  console.log('Activity 4 passed: transient and repeated 503 recovery')
  const token = await page.evaluate(() => sessionStorage.token)
  const post = async (path, data, method = 'POST') => {
    const r = await fetch(base + '/api/' + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + token,
      },
      body: JSON.stringify(data),
    })
    assert(r.ok, String(r.status))
    return (await r.json()).data
  }
  const teammate = await post('auth/register', {
    name: 'Sam Rivera',
    email: 'sam@example.org',
    password,
  })
  for (const [title, service, severity, status] of [
    ['Stale cached prices', 'Catalog', 'Low', 'Resolved'],
    ['Worker retry spike', 'Jobs', 'Medium', 'In Progress'],
    ['Slow order lookups', 'Database', 'High', 'Open'],
    ['Image uploads delayed', 'Storage', 'Medium', 'Resolved'],
    ['Intermittent gateway errors', 'Gateway', 'Critical', 'In Progress'],
  ]) {
    const item = await post('incidents', {
      title,
      description: 'Synthetic incident for the walkthrough.',
      category: 'Infrastructure',
      service,
      severity,
      assignedTo: teammate.user._id,
    })
    if (status !== 'Open')
      await post(
        'incidents/' + item._id,
        { status, resolutionNotes: 'Queue restored' },
        'PATCH',
      )
  }
  await link('New incident')
  await input('title').fill('Checkout requests timing out')
  await input('description').fill(
    'Synthetic checkout requests exceed the timeout threshold.',
  )
  await input('service').fill('Payments')
  await input('category').fill('API')
  await input('severity').selectOption('High')
  await input('assignedTo').selectOption({ label: 'Sam Rivera' })
  await shot('create')
  await button('Create incident')
  await see('Activity history')
  const detail = page.url()
  await page.reload()
  await see('Checkout requests timing out')
  await link('Edit incident')
  await input('title').waitFor()
  await post(
    'incidents/' + detail.split('/').at(-1),
    { status: 'In Progress' },
    'PATCH',
  )
  await button('Save changes')
  await see('This incident changed. Refresh to review the latest version.')
  await page.reload()
  assert.equal(await input('status').inputValue(), 'In Progress')
  console.log('Stale edit blocked, newer status retained')
  await input('status').selectOption('Resolved')
  await button('Save changes')
  await see('Add resolution notes before resolving.')
  assert.equal(page.url(), detail + '/edit')
  await input('resolutionNotes').fill(
    'Restored the payment gateway connection.',
  )
  await button('Save changes')
  await see('Changes saved')
  await see('Activity history')
  assert.equal(page.url(), detail)
  console.log('Activity 3 passed: required notes, save, toast, redirect')
  await page.reload()
  await see('Restored the payment gateway connection.')
  await shot('details')
  await page
    .locator('section')
    .filter({ hasText: 'Activity history' })
    .screenshot({ path: '../docs/screenshots/history.png' })
  await link('Dashboard')
  await see('Recent incidents')
  await shot('dashboard')
  await link('Incidents')
  await see('Stale cached prices')
  await shot('incidents')
  await page.getByRole('searchbox').fill('Checkout')
  await page.getByLabel('Severity').selectOption('High')
  await see('Checkout requests timing out')
  assert.equal(await page.locator('tbody tr').count(), 1)
  await shot('filters')
  await button('Clear filters')
  await see('Stale cached prices')
  await page.setViewportSize({ width: 390, height: 844 })
  await shot('mobile-list')
  await link('Dashboard')
  await see('Recent incidents')
  await shot('mobile')
  await link('Checkout requests timing out')
  await see('Activity history')
  await shot('mobile-detail')
  await button('Delete')
  await button('Cancel')
  await button('Delete')
  await button('Confirm delete')
  await see('Incident deleted')
  await see('Stale cached prices')
  assert.equal(await page.locator('tbody tr').count(), 5)
  await button('Sign out')
  await see('Welcome back')
  await input('email').fill(email)
  await input('password').fill(password)
  await button('Sign in')
  await see('Recent incidents')
  await page.goto(base + '/missing')
  await see('404 · Page not found')
  await page.evaluate(() => (sessionStorage.token = 'invalid'))
  await page.reload()
  await see('Welcome back')
  assert.equal(await page.evaluate(() => sessionStorage.token), undefined)
  assert.deepEqual(errors, [])
  console.log(
    'Chrome passed: auth, routing, CRUD, refresh, assignment, charts, filters, mobile, session failure',
  )
} finally {
  await browser?.close()
  server?.close()
  await mongoose.disconnect()
  await db.stop()
}
