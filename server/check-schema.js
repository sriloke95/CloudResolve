import assert from 'node:assert/strict'
import User from './models/User.js'
import Incident from './models/Incident.js'

const user = new User({ name: 'Demo', email: ' TEST@example.org ', passwordHash: 'stub' })
await user.validate()
assert.equal(user.email, 'test@example.org')
assert.equal(Object.hasOwn(JSON.parse(JSON.stringify(user)), 'passwordHash'), false)
assert.equal(user.passwordHash, 'stub')
const issue = new Incident({
  title: 'Timeout', description: 'Synthetic outage', service: 'Checkout',
  category: 'API', severity: 'High', reportedBy: user._id,
  history: [{ field: 'created', actor: user._id }]
})
await issue.validate()
assert.equal(issue.status, 'Open')
issue.severity = 'Unknown'
await assert.rejects(issue.validate(), /severity/)
issue.severity = 'Low'
issue.status = 'Resolved'
await assert.rejects(issue.validate(), /resolutionNotes/)
issue.resolutionNotes = 'Restored'
await issue.validate()
assert.ok(issue.resolvedAt instanceof Date)
issue.status = 'Open'
await issue.validate()
assert.equal(issue.resolvedAt, null)
const event = field => ({ field, actor: user._id })
for (const fields of [[], ['status'], ['created', 'created']]) {
  issue.history = fields.map(event)
  await assert.rejects(issue.validate(), error => Boolean(error.errors?.history))
}
issue.history = ['created', 'status'].map(event)
await issue.validate()
console.log('Schema checks passed')
