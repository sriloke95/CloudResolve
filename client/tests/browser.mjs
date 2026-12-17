import { chromium } from 'playwright-core'
import { createRequire } from 'node:module'
import { randomBytes } from 'node:crypto'
import assert from 'node:assert/strict'
import host from '../../server/website.js'
const backend = createRequire(
  new URL('../../server/package.json', import.meta.url),
)
const mongoose = backend('mongoose')
const { MongoMemoryReplSet } = backend('mongodb-memory-server-core')
process.env.JWT_SECRET = randomBytes(48).toString('hex')
const db = await MongoMemoryReplSet.create({ replSet: { count: 1 } })
let browser, server
try {
  await mongoose.connect(db.getUri('browser_test'))
  server = host.listen(0, '127.0.0.1')
  await new Promise((r) => server.once('listening', r))
  const base = 'http://127.0.0.1:' + server.address().port
  process.env.CLIENT_ORIGIN = base
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  })
  page.setDefaultTimeout(6000)
  const errors = []
  const violations = []
  let scans = 0
  page.on('pageerror', (e) => errors.push(e.message))
  const input = (name) => page.locator('[name="' + name + '"]')
  const click = (role, name) =>
    page.getByRole(role, { name, exact: true }).first().click()
  const button = (name) => click('button', name),
    link = async (name) => {
      if (
        ['Dashboard', 'Incidents', 'Routing', 'Users', 'Audit log'].includes(
          name,
        ) &&
        (await page.locator('#nav-toggle').isVisible()) &&
        !(await page.locator('nav').isVisible())
      )
        await button('Open navigation')
      await click('link', name)
    }
  const output = process.env.SCREENSHOT_DIR || '../docs/screenshots'
  const see = (text) => page.getByText(text, { exact: true }).first().waitFor()
  async function shot(name) {
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(250)
    if (
      ['dashboard', 'tablet', 'mobile', 'resolver', 'reporter'].includes(name)
    )
      await page.locator('.legend').first().waitFor()
    if (process.env.UPDATE_SCREENSHOTS || process.env.SCREENSHOT_DIR)
      await page.locator('.toast').waitFor({ state: 'hidden' })
    if (process.env.CHECK_A11Y) {
      if (!(await page.evaluate(() => !!window.axe)))
        await page.addScriptTag({
          path: createRequire(import.meta.url).resolve('axe-core'),
        })
      const findings = await page.evaluate(async () =>
        (
          await window.axe.run(document, {
            runOnly: {
              type: 'tag',
              values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'],
            },
          })
        ).violations.map((v) => [
          v.id,
          v.nodes[0].target,
          v.nodes[0].failureSummary,
        ]),
      )
      scans++
      if (findings.length) {
        console.log(name, findings)
        violations.push(name)
      }
    }
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      name + ' horizontal overflow',
    )
    if (process.env.UPDATE_SCREENSHOTS || process.env.SCREENSHOT_DIR)
      await page.screenshot({
        path: output + '/' + name + '.png',
        fullPage: true,
      })
  }
  const password = randomBytes(12).toString('hex')
  const email = 'demo@example.org'
  await page.goto(base + '/incidents')
  await see('Welcome back')
  await shot('login')
  await button('Show password')
  assert.equal(await input('password').getAttribute('type'), 'text')
  await button('Hide password')
  await page.setViewportSize({ width: 390, height: 844 })
  await shot('mobile-login')
  await page.setViewportSize({ width: 1280, height: 800 })
  await shot('laptop-login')
  await page.setViewportSize({ width: 1440, height: 1000 })
  await link('Create account')
  await shot('registration')
  await input('name').fill('Alex Morgan')
  await input('email').fill(email)
  await input('password').fill(password)
  await button('Create account')
  await see('No incidents to show.')
  await see('My reports')
  await shot('reporter')
  const outage = (route) =>
    route.fulfill({ status: 503, json: { error: 'Temporarily unavailable' } })
  await page.route('**/api/auth/me', outage, { times: 1 })
  await page.reload()
  await see('No incidents to show.')
  await page.route('**/api/auth/me', outage, { times: 2 })
  await page.reload()
  await page.locator('[role="alert"],input[name="email"]').first().waitFor()
  assert(
    (await page.context().cookies()).some(
      (c) => c.name === '__Host-cr-refresh' && c.secure && c.httpOnly,
    ),
    '503 must preserve the session',
  )
  await button('Retry')
  await see('No incidents to show.')
  console.log('Activity 4 passed: transient and repeated 503 recovery')
  const jar = () => page.context().cookies()
  const refreshCookie = async () =>
    (await jar()).find((c) => c.name === '__Host-cr-refresh')
  const oldRefresh = await refreshCookie()
  assert.equal(await page.evaluate(() => sessionStorage.token), undefined)
  assert.equal(await page.evaluate(() => document.cookie), '')
  await page.context().clearCookies({ name: '__Host-cr-access' })
  await page.reload()
  await see('No incidents to show.')
  assert.notEqual((await refreshCookie()).value, oldRefresh.value)
  console.log('Secure cookies and automatic refresh passed')
  await link('New incident')
  await input('title').waitFor()
  assert.equal(await input('assignedTo').count(), 0)
  const users = mongoose.connection.collection('users')
  const teammate = { user: { _id: new mongoose.Types.ObjectId() } }
  await users.insertOne({
    _id: teammate.user._id,
    name: 'Sam Rivera',
    email: 'sam@example.org',
    passwordHash: await backend('bcrypt').hash(password, 12),
    role: 'Resolver',
    active: true,
  })
  await users.updateOne({ email }, { $set: { role: 'Admin' } })
  await page.goto(base)
  await see('No incidents to show.')
  const client = page.context().request
  const csrf = (await (await client.get(base + '/api/auth/csrf')).json()).data
  const post = async (path, data, method = 'POST') => {
    const response = await client.fetch(base + '/api/' + path, {
      method,
      data,
      headers: { 'X-CSRF-Token': csrf },
    })
    assert(response.ok(), String(response.status()))
    return (await response.json()).data
  }
  for (const [title, service, severity, status] of [
    ['Stale cached prices', 'Catalog', 'Low', 'Resolved'],
    ['Worker retry spike', 'Jobs', 'Medium', 'In Progress'],
    ['Slow order lookups', 'Database', 'High', 'Open'],
    ['Image uploads delayed', 'Storage', 'Medium', 'Open'],
    ['Intermittent gateway errors', 'Gateway', 'Critical', 'In Progress'],
  ]) {
    const item = await post('incidents', {
      title,
      description: 'Synthetic incident for the walkthrough.',
      category: 'Infrastructure',
      service,
      severity,
      priority: { Jobs: 'P2', Gateway: 'P1', Storage: 'P4' }[service] || 'P3',
      assignedTo: service === 'Storage' ? null : teammate.user._id,
    })
    if (status !== 'Open')
      await post('incidents/' + item._id, { status: 'In Progress' }, 'PATCH')
    if (status === 'Resolved')
      await post(
        'incidents/' + item._id,
        { status, resolutionNotes: 'Queue restored' },
        'PATCH',
      )
  }
  await link('Routing')
  await input('name').fill('API')
  await input('department').fill('Platform')
  await input('assignedTo').selectOption({ label: 'Sam Rivera' })
  await button('Save rule')
  await see('Rule saved')
  await shot('routing')
  await link('New incident')
  await input('title').fill('Checkout requests timing out')
  await input('description').fill(
    'Synthetic checkout requests exceed the timeout threshold.',
  )
  await input('service').fill('Payments')
  await input('category').fill('API')
  await input('severity').selectOption('High')
  await input('priority').selectOption('P1')
  await shot('create')
  await button('Create incident')
  await see('Activity history')
  await see('Assigned')
  await see('Sam Rivera')
  await input('body').fill('Investigating latency')
  await button('Post comment')
  await see('Investigating latency')
  await page
    .locator('.timeline li')
    .filter({ hasText: 'Comment added' })
    .first()
    .waitFor({ timeout: 5000 })
  const detail = page.url()
  await page.reload()
  await see('Checkout requests timing out')
  await see('Investigating latency')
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
  await see('Restored the payment gateway connection.')
  console.log('Activity 3 passed: required notes, save, toast, redirect')
  await page.reload()
  await see('Restored the payment gateway connection.')
  await page.locator('summary').filter({ hasText: 'Status' }).first().waitFor()
  await shot('details')
  if (process.env.UPDATE_SCREENSHOTS || process.env.SCREENSHOT_DIR)
    await page
      .locator('section')
      .filter({ hasText: 'Activity history' })
      .screenshot({ path: output + '/history.png' })
  await link('Audit log')
  await input('q').fill(detail.split('/').at(-1))
  await input('action').selectOption('Updated')
  await button('Search events')
  await page.locator('summary').filter({ hasText: 'Status' }).first().click()
  assert(
    await page
      .locator('details[open]')
      .first()
      .innerText()
      .then((text) => text.includes('In Progress')),
  )
  await users.insertOne({
    name: 'New teammate',
    email: 'reviewer@example.org',
    role: 'Reporter',
    active: true,
  })
  await shot('audit')
  await link('Users')
  await page.getByLabel('Role for Sam Rivera').waitFor()
  await page.getByLabel('Role for New teammate').selectOption('Resolver')
  await page
    .locator('form')
    .filter({ hasText: 'New teammate' })
    .getByRole('button', { name: 'Save role' })
    .click()
  await see('Role updated')
  await shot('users')
  assert.equal(
    (await users.findOne({ email: 'reviewer@example.org' })).role,
    'Resolver',
  )
  // Represent waiting and overdue work in the disposable walkthrough.
  const records = mongoose.connection.collection('incidents')
  await records.updateOne(
    { service: 'Jobs' },
    { $set: { dueAt: new Date(Date.now() - 3600000) } },
  )
  await records.updateOne(
    { service: 'Gateway' },
    { $set: { dueAt: new Date(Date.now() - 600000) } },
  )
  await link('Dashboard')
  await see('Recent incidents')
  await see('Operations overview')
  await shot('dashboard')
  await page.setViewportSize({ width: 1280, height: 800 })
  await shot('laptop')
  await page.setViewportSize({ width: 1440, height: 1000 })
  await link('View queue')
  await see('3 incidents')
  assert.equal(await page.locator('tbody tr').count(), 3)
  await input('lookup').fill('Checkout requests')
  await input('lookup').press('Enter')
  await see('1 incident')
  await link('Dashboard')
  await page.getByLabel('Group incidents by').selectOption('severity')
  await page.locator('.legend').first().waitFor()
  await page.setViewportSize({ width: 768, height: 1024 })
  await shot('tablet')
  await page.setViewportSize({ width: 320, height: 730 })
  await shot('compact')
  await button('Open navigation')
  await shot('navigation')
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('nav').isVisible(), false)
  await page.setViewportSize({ width: 1440, height: 1000 })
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
  for (const status of ['Closed', 'Reopened']) {
    await link('Edit incident')
    await input('status').selectOption(status)
    await button('Save changes')
    await see('Activity history')
    await see(status)
  }
  console.log('Mobile closure and reopening passed')
  await button('Archive')
  await button('Cancel')
  await button('Archive')
  await button('Confirm archive')
  await see('Incident archived')
  await see('Stale cached prices')
  assert.equal(await page.locator('tbody tr').count(), 5)
  await button('Sign out')
  await see('Welcome back')
  await input('email').fill(email)
  await input('password').fill(password)
  await button('Sign in')
  await see('Recent incidents')
  await button('Sign out')
  await see('Welcome back')
  assert.equal(await refreshCookie(), undefined)
  await input('email').fill('sam@example.org')
  await input('password').fill(password)
  await button('Sign in')
  await see('Recent incidents')
  await see('My workload')
  await shot('resolver')
  await button('Open navigation')
  await page.getByRole('link', { name: /Notifications/ }).click()
  await page.getByRole('button', { name: 'Mark read' }).first().waitFor()
  await shot('inbox')
  await button('Mark read')
  await see('Read')
  await button('Unread only')
  assert.equal(await page.getByText('Read', { exact: true }).count(), 0)
  console.log('Admin audit search and resolver inbox passed')
  await link('Incidents')
  await link('Slow order lookups')
  await see('Activity history')
  assert.equal(await page.getByRole('button', { name: 'Archive' }).count(), 0)
  await link('Edit incident')
  await input('status').waitFor()
  assert.equal(await input('assignedTo').count(), 0)
  assert.equal(await input('title').count(), 0)
  await input('status').selectOption('In Progress')
  await button('Save changes')
  await see('Changes saved')
  console.log('Resolver progress update passed with restricted controls')
  await page.goto(base + '/missing')
  await see('404 · Page not found')
  await mongoose.connection
    .collection('sessions')
    .updateMany({}, { $set: { revokedAt: new Date() } })
  await page.reload()
  await see('Welcome back')
  assert.equal(await page.evaluate(() => sessionStorage.token), undefined)
  if (scans) console.log(scans, 'accessibility checks')
  assert.deepEqual(violations, [])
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
