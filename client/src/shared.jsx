import React, { useState, useEffect, createContext } from 'react'
import axios from 'axios'
import { Link } from 'react-router-dom'
export const Session = createContext(null)
export const versionCheck = (issue) => ({
  headers: { 'If-Match': '"' + issue.__v + '"' },
})
export const levels = ['Critical', 'High', 'Medium', 'Low'],
  states = ['Open', 'Assigned', 'In Progress', 'Resolved', 'Closed', 'Reopened']
const transport = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 15000,
  withCredentials: true,
})
let csrf
let refreshing
const sessionEvents =
  typeof BroadcastChannel === 'function'
    ? new BroadcastChannel('cloudresolve-session')
    : null
if (sessionEvents) sessionEvents.onmessage = () => window.location.reload()
export async function restoreProfile() {
  const response = await api.get('/auth/csrf', { includeSession: true })
  csrf = response.data.data
  return response.headers['x-session-present'] === '0'
    ? null
    : api.get('/auth/me')
}
async function token() {
  if (!csrf) csrf = (await transport.get('/auth/csrf')).data.data
  return csrf
}
function rotate() {
  const refresh = async () =>
    transport.post('/auth/refresh', null, {
      headers: { 'X-CSRF-Token': await token() },
    })
  // Serialize rotations across tabs sharing the same cookie jar.
  return navigator.locks
    ? navigator.locks.request('cloudresolve-refresh', refresh)
    : refresh()
}
export const api = axios.create(transport.defaults)
api.interceptors.request.use(async (config) => {
  if (config.method !== 'get') config.headers['X-CSRF-Token'] = await token()
  return config
})
api.interceptors.response.use(
  (response) => {
    if (response.config.includeSession) return response
    const data = response.data?.data
    if (data?.csrf || response.config.url === '/auth/logout')
      sessionEvents?.postMessage('changed')
    if (data?.csrf) csrf = data.csrf
    if (response.config.url === '/auth/logout') csrf = undefined
    return data
  },
  async (error) => {
    const config = error.config
    if (
      error.response?.status === 401 &&
      config &&
      (!config.url.startsWith('/auth/') || config.url === '/auth/me')
    ) {
      if (!config.retried) {
        config.retried = true
        try {
          refreshing ??= rotate().finally(() => {
            refreshing = undefined
          })
          await refreshing
          return api.request(config)
        } catch (failure) {
          error = failure
        }
      }
      if (error.response?.status === 401)
        window.dispatchEvent(new Event('expired'))
    }
    if (error.response?.status === 403) csrf = undefined
    const failure = new Error(
      error.response?.data?.error ||
        'Cannot reach the API. Check your connection and retry.',
    )
    failure.status = error.response?.status
    throw failure
  },
)
export function Directory({ children }) {
  const { user } = React.useContext(Session)
  return user.role === 'Admin' ? (
    <Load path="/users">{children}</Load>
  ) : (
    children([])
  )
}
export function Load({ path, children }) {
  const [result, set] = useState({}),
    [attempt, retry] = useState(0)
  useEffect(() => {
    let active = true
    set({})
    api
      .get(path)
      .then((data) => {
        if (active) set({ path, data })
      })
      .catch((e) => {
        if (active) set({ path, error: e.message })
      })
    return () => {
      active = false
    }
  }, [path, attempt])
  if (result.path !== path)
    return (
      <p role="status" className="loading">
        Loading…
      </p>
    )
  if (result.error)
    return (
      <div role="alert" className="load-error">
        {result.error} <button onClick={() => retry(attempt + 1)}>Retry</button>{' '}
        <Link to="/incidents">All incidents</Link>
      </div>
    )
  return children(result.data)
}
export function Select({ label, options, ...props }) {
  return (
    <label>
      {label}
      <select {...props}>
        {options.map((item) => {
          const [value, name] = Array.isArray(item) ? item : [item, item]
          return (
            <option key={value} value={value}>
              {name}
            </option>
          )
        })}
      </select>
    </label>
  )
}
export const stamp = (value) =>
  new Date(value).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
export const code = (id) => 'INC-' + id.slice(-6).toUpperCase()
export function Badge({ value }) {
  return (
    <span className="badge" data-tone={value}>
      {value}
    </span>
  )
}
export function Heading({ title, description, children }) {
  return (
    <header>
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {children}
    </header>
  )
}
