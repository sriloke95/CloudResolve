export function sessionHeaders(response, previous = {}) {
  const jar = new Map()
  for (const cookie of [
    ...(previous.Cookie?.split('; ') || []),
    ...response.headers['set-cookie'],
  ]) {
    jar.set(cookie.split('=')[0], cookie.split(';')[0])
  }
  return {
    Cookie: [...jar.values()].join('; '),
    'X-CSRF-Token': response.body.data?.csrf ?? previous['X-CSRF-Token'],
  }
}
export async function challenge(api) {
  const result = await api.get('/api/auth/csrf').expect(200)
  return sessionHeaders(result, { 'X-CSRF-Token': result.body.data })
}
