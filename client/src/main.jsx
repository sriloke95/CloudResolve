import React, { useState, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import {
  BrowserRouter,
  Routes,
  Route,
  Link,
  NavLink,
  Navigate,
  useLocation,
} from 'react-router-dom'
import {
  CloudLightning,
  LayoutDashboard,
  ListFilter,
  LogOut,
  Plus,
  ArrowRight,
  Activity,
} from 'lucide-react'
import { Session, api, Load } from './shared'
import { Dashboard, All, RecordPage } from './pages'
import IncidentForm from './IncidentForm'
import '@fontsource-variable/inter'
import './style.css'

function Brand() {
  return (
    <strong className="brand">
      <CloudLightning />
      CloudResolve
    </strong>
  )
}
function Auth({ register, login }) {
  const [busy, set] = useState(false),
    [error, show] = useState('')
  async function submit(e) {
    e.preventDefault()
    const data = Object.fromEntries(new FormData(e.currentTarget))
    if (
      register &&
      (data.password.trim().length < 8 ||
        new TextEncoder().encode(data.password).length > 72)
    )
      return show('Use at least 8 characters and at most 72 bytes.')
    set(true)
    try {
      login(await api.post(register ? '/auth/register' : '/auth/login', data))
    } catch (err) {
      show(err.message)
      set(false)
    }
  }
  return (
    <main className="auth">
      <section>
        <Brand />
        <div className="panel">
          {import.meta.env.VITE_PUBLIC_DEMO === 'true' && (
            <p className="mb-4">Public demo · Use made-up details and a disposable password. All members can see incidents. Data resets on restart.</p>
          )}
          <h1>{register ? 'Create account' : 'Welcome back'}</h1>
          <p>
            {register
              ? 'Join your incident workspace.'
              : 'Sign in to your incident workspace.'}
          </p>
          <form onSubmit={submit} className="grid gap-5 my-6">
            {register && (
              <label>
                Full name
                <input
                  name="name"
                  autoComplete="name"
                  required
                  maxLength={80}
                  pattern=".*\S.*"
                />
              </label>
            )}
            <label>
              Email address
              <input
                type="email"
                name="email"
                autoComplete="email"
                placeholder="you@example.com"
                required
                maxLength={254}
              />
            </label>
            <label>
              Password
              <input
                type="password"
                name="password"
                placeholder={
                  register ? 'At least 8 characters' : 'Enter your password'
                }
                autoComplete={register ? 'new-password' : 'current-password'}
                required
              />
            </label>
            {error && <p role="alert">{error}</p>}
            <button className="primary" disabled={busy}>
              {busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'}
              <ArrowRight />
            </button>
          </form>
          <p>
            {register ? 'Already registered?' : 'New to CloudResolve?'}{' '}
            <Link to={register ? '/login' : '/register'}>
              {register ? 'Sign in' : 'Create account'}
            </Link>
          </p>
        </div>
      </section>
    </main>
  )
}
function App() {
  const { pathname } = useLocation()
  const [user, setUser] = useState(null),
    [checking, check] = useState(!!sessionStorage.token),
    [unavailable, setUnavailable] = useState(false),
    [attempt, setAttempt] = useState(0),
    [notice, notify] = useState('')
  function logout() {
    setUnavailable(false)
    delete sessionStorage.token
    setUser(null)
    check(false)
  }
  useEffect(() => {
    function expired() {
      logout()
      notify('Session expired. Please sign in again.')
    }
    window.addEventListener('expired', expired)
    let active = true
    let timer
    async function restore(retry) {
      try {
        const profile = await api.get('/auth/me')
        if (active) setUser(profile)
      } catch (error) {
        if (!active || error.status === 401) return // interceptor signs out
        if (retry && error.status === 503) {
          timer = setTimeout(() => restore(false), 500)
          return
        }
        setUnavailable(true)
      }
      if (active) check(false)
    }
    if (sessionStorage.token) restore(true)
    return () => {
      active = false
      clearTimeout(timer)
      window.removeEventListener('expired', expired)
    }
  }, [attempt])
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  useEffect(() => {
    const t = setTimeout(() => notify(''), 3500)
    return () => clearTimeout(t)
  }, [notice])
  function login({ token, user }) {
    sessionStorage.token = token
    setUser(user)
  }
  if (checking) return <main>Checking session…</main>
  if (unavailable)
    return (
      <main className="auth">
        <section className="panel">
          <p role="alert">
            Could not verify your session. Try again when the service is
            available.
          </p>
          <div className="actions mt-5">
            <button
              className="primary"
              onClick={() => {
                setUnavailable(false)
                check(true)
                setAttempt((n) => n + 1)
              }}
            >
              Retry
            </button>
            <button onClick={logout}>Sign out</button>
          </div>
        </section>
      </main>
    )
  const toast = notice && (
    <div className="toast" role="status">
      {notice}
    </div>
  )
  if (!user)
    return (
      <>
        {toast}
        <Routes>
          <Route path="/login" element={<Auth key="login" login={login} />} />
          <Route
            path="/register"
            element={<Auth key="register" register login={login} />}
          />
          <Route path="*" element={<Navigate replace to="/login" />} />
        </Routes>
      </>
    )
  return (
    <Session.Provider value={{ user, notify }}>
      {toast}
      <aside>
        <Brand />
        <nav>
          <NavLink to="/">
            <LayoutDashboard />
            Dashboard
          </NavLink>
          <NavLink to="/incidents">
            <ListFilter />
            Incidents
          </NavLink>
          <NavLink to="/new">
            <Plus />
            New incident
          </NavLink>
        </nav>
        <div className="profile">
          <span className="avatar">{user.name[0].toUpperCase()}</span>
          <span className="truncate">{user.name}</span>
          <button aria-label="Sign out" title="Sign out" onClick={logout}>
            <LogOut />
          </button>
        </div>
      </aside>
      <main className="workspace">
        <div className="crumb">
          <Activity /> Operations <span>/</span>{' '}
          {pathname === '/'
            ? 'Dashboard'
            : pathname === '/new'
              ? 'New incident'
              : 'Incidents'}
        </div>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/incidents" element={<All />} />
          <Route
            path="/new"
            element={
              <Load path="/users">
                {(users) => <IncidentForm users={users} />}
              </Load>
            }
          />
          <Route path="/incidents/:id" element={<RecordPage />} />
          <Route path="/incidents/:id/edit" element={<RecordPage edit />} />
          <Route path="/login" element={<Navigate replace to="/" />} />
          <Route path="/register" element={<Navigate replace to="/" />} />
          <Route
            path="*"
            element={
              <>
                <h1>404 · Page not found</h1>
                <Link to="/">Return to dashboard</Link>
              </>
            }
          />
        </Routes>
      </main>
    </Session.Provider>
  )
}
createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
)
