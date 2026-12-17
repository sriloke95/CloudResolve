import express from 'express'
import request from 'supertest'
import { expect, test } from 'vitest'
import { proxyTrust } from '../middleware/proxy.js'

test('Express stops at the visitor across different ingress path lengths', async () => {
  const app = express()
  app.set('trust proxy', proxyTrust('3'))
  app.get('/', (req, res) => res.send(req.ip))
  for (const suffix of ['', ', 104.16.0.1', ', 104.16.0.1, 10.0.0.1']) {
    await request(app).get('/')
      .set('X-Forwarded-For', '192.0.2.99, 203.0.113.5' + suffix)
      .expect(200, '203.0.113.5')
  }
  expect(proxyTrust('3')('203.0.113.5', 0)).toBe(false)
  expect(proxyTrust('3')('10.0.0.1', 3)).toBe(false)
  expect(proxyTrust('true')('127.0.0.1', 0)).toBe(false)
  expect(proxyTrust()('127.0.0.1', 0)).toBe(false)
})
