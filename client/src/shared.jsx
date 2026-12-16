import React, { useState, useEffect, createContext } from 'react'
import axios from 'axios'
import { Link } from 'react-router-dom'
export const Session = createContext(null)
export const versionCheck = (issue) => ({
  headers: { 'If-Match': '"' + issue.__v + '"' },
})
export const levels = ['Critical', 'High', 'Medium', 'Low'],
  states = ['Open', 'In Progress', 'Resolved']
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 15000,
})
api.interceptors.request.use((config) => {
  if (sessionStorage.token)
    config.headers.Authorization = 'Bearer ' + sessionStorage.token
  return config
})
api.interceptors.response.use(
  (r) => r.data?.data,
  (error) => {
    if (
      error.response?.status === 401 &&
      sessionStorage.token &&
      error.config.headers.Authorization === 'Bearer ' + sessionStorage.token
    )
      window.dispatchEvent(new Event('expired'))
    const failure = new Error(
      error.response?.data?.error ||
        'Cannot reach the API. Check your connection and retry.',
    )
    failure.status = error.response?.status
    return Promise.reject(failure)
  },
)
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
  if (result.path !== path) return <p role="status">Loading…</p>
  if (result.error)
    return (
      <div role="alert">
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
