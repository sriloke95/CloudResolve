import Network from './Network'
import { Audit, Accounts, Inbox, InboxLink } from './Activity'
import { Routing } from './Workflow'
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
  useNavigate,
} from 'react-router-dom'
import {
  CloudLightning,
  LayoutDashboard,
  ListFilter,
  LogOut,
  Plus,
  ArrowRight,
  ChevronRight,
  Menu,
  X,
  Eye,
  EyeOff,
  Users,
  Route as RouteIcon,
  ScrollText,
  Search,
  PanelsTopLeft,
} from 'lucide-react'
import { Session, api, Directory, restoreProfile } from './shared'
import { Dashboard, All, RecordPage } from './pages'
import IncidentForm from './IncidentForm'
import '@fontsource-variable/inter'
import './style.css'

function Brand() {
  return (
    <strong className="brand">
      <span className="brand-icon">
        <CloudLightning />
      </span>
      CloudResolve
    </strong>
  )
}
function Auth({ register, login }) {
  const [visible, reveal] = useState(false)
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
    <main className="auth split">
      <section className="intro">
        <Brand />
        <div className="pitch">
          <h2>
            Track every incident.
            <br />
            <span>Know who owns it.</span>
          </h2>
          <p>
            Report outages, route issues to the right people and follow each fix
            through to resolution.
          </p>
          <Network />
        </div>
      </section>
      <section className="entry">
        <Brand />
        <div className="panel">
          {import.meta.env.VITE_PUBLIC_DEMO === 'true' && (
            <p className="mb-4">
              Public demo · Use made-up details and a disposable password. Data
              resets on restart.
            </p>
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
            <div className="password">
              <label htmlFor="password">Password</label>
              <input
                id="password"
                type={visible ? 'text' : 'password'}
                name="password"
                placeholder={
                  register ? 'At least 8 characters' : 'Enter your password'
                }
                autoComplete={register ? 'new-password' : 'current-password'}
                required
              />
              <button
                className="icon"
                type="button"
                aria-label={visible ? 'Hide password' : 'Show password'}
                onClick={() => reveal(!visible)}
              >
                {visible ? <EyeOff /> : <Eye />}
              </button>
            </div>
            {error && <p role="alert">{error}</p>}
            <button className="primary" disabled={busy}>
              {busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'}
              <ArrowRight />
            </button>
          </form>
          {!register && import.meta.env.VITE_PUBLIC_DEMO === 'true' && (
            <div className="my-4 text-sm">
              <strong>Shared demo accounts</strong>
              <ul>
                <li>Admin · admin@example.org</li>
                <li>Resolver · resolver@example.org</li>
                <li>Reporter · reporter@example.org</li>
              </ul>
              Password for all three · <code>CloudDemo24!</code>
            </div>
          )}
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
  const navigate = useNavigate()
  const [open, menu] = useState(false)
  const [user, setUser] = useState(null),
    [checking, check] = useState(true),
    [unavailable, setUnavailable] = useState(false),
    [attempt, setAttempt] = useState(0),
    [notice, notify] = useState('')
  async function logout() {
    try {
      await api.post('/auth/logout')
      clear()
    } catch (error) {
      notify(error.message)
    }
  }
  function clear() {
    setUnavailable(false)
    setUser(null)
    check(false)
  }
  useEffect(() => {
    function expired() {
      clear()
      notify('Session expired. Please sign in again.')
    }
    window.addEventListener('expired', expired)
    let active = true
    let timer
    async function restore(retry) {
      try {
        const profile = await restoreProfile()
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
    sessionStorage.removeItem('token')
    restore(true)
    return () => {
      active = false
      clearTimeout(timer)
      window.removeEventListener('expired', expired)
    }
  }, [attempt])
  useEffect(() => {
    window.scrollTo(0, 0)
    menu(false)
    if (user)
      document.getElementById('workspace')?.focus({ preventScroll: true })
    const title = {
      '/': 'Dashboard',
      '/login': 'Sign in',
      '/register': 'Create account',
      '/incidents': 'All incidents',
      '/routing': 'Routing rules',
      '/new': 'New incident',
      '/admin/users': 'User roles',
      '/admin/audit': 'Audit log',
      '/notifications': 'Notifications',
    }[pathname]
    document.title =
      (title ||
        (pathname.startsWith('/incidents/') ? 'Incident' : 'Page not found')) +
      ' | CloudResolve'
  }, [pathname])
  useEffect(() => {
    const t = setTimeout(() => notify(''), 3500)
    return () => clearTimeout(t)
  }, [notice])
  function login({ user }) {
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
            {notice && <p role="alert">{notice}</p>}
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
      <a className="skip" href="#workspace">
        Skip to workspace
      </a>
      <aside
        onKeyDown={(e) => {
          if (open && e.key === 'Escape') {
            menu(false)
            document.getElementById('nav-toggle')?.focus()
          }
        }}
      >
        <Brand />
        <button
          id="nav-toggle"
          aria-expanded={open}
          aria-label={open ? 'Close navigation' : 'Open navigation'}
          aria-controls="primary-nav"
          onClick={() => menu(!open)}
        >
          {open ? <X /> : <Menu />}
        </button>
        <nav
          id="primary-nav"
          aria-label="Workspace"
          className={open ? 'expanded' : ''}
          onClick={(e) => {
            if (e.target.closest('a')) menu(false)
          }}
        >
          <small>Workspace</small>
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

          <InboxLink />
          {user.role === 'Admin' && (
            <>
              <small>Administration</small>
              <NavLink to="/routing">
                <RouteIcon />
                Routing
              </NavLink>
              <NavLink to="/admin/users">
                <Users />
                Users
              </NavLink>
              <NavLink to="/admin/audit">
                <ScrollText />
                Audit log
              </NavLink>
            </>
          )}
        </nav>
        <div className="profile">
          <span className="avatar">{user.name[0].toUpperCase()}</span>
          <span className="truncate">
            {user.name} <small>{user.role}</small>
          </span>
          <button aria-label="Sign out" title="Sign out" onClick={logout}>
            <LogOut />
          </button>
        </div>
      </aside>
      <main className="workspace" id="workspace" tabIndex={-1}>
        <div className="crumb">
          <PanelsTopLeft /> <span>Workspace</span> <ChevronRight />
          {pathname === '/'
            ? 'Dashboard'
            : pathname === '/new'
              ? 'New incident'
              : pathname === '/routing'
                ? 'Routing'
                : {
                    '/admin/users': 'Users',
                    '/admin/audit': 'Audit log',
                    '/notifications': 'Notifications',
                  }[pathname] || 'Incidents'}
          <form
            className="global"
            role="search"
            aria-label="Incident search"
            onSubmit={(e) => {
              e.preventDefault()
              const q = e.currentTarget.elements.lookup.value.trim()
              navigate('/incidents' + (q ? '?q=' + encodeURIComponent(q) : ''))
              e.currentTarget.reset()
            }}
          >
            <Search />
            <input
              name="lookup"
              maxLength={150}
              aria-label="Search all incidents"
              placeholder="Search incidents"
            />
          </form>
        </div>
        <div className="canvas">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            {user.role === 'Admin' && (
              <Route
                path="/routing"
                element={
                  <Directory>{(users) => <Routing users={users} />}</Directory>
                }
              />
            )}
            <Route path="/notifications" element={<Inbox />} />
            {user.role === 'Admin' && (
              <>
                <Route path="/admin/users" element={<Accounts />} />
                <Route path="/admin/audit" element={<Audit />} />
              </>
            )}
            <Route path="/incidents" element={<All />} />
            <Route
              path="/new"
              element={
                <Directory>
                  {(users) => <IncidentForm users={users} />}
                </Directory>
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
        </div>
      </main>
    </Session.Provider>
  )
}
createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
)
