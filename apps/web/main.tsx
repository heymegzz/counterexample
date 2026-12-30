import { Finder } from './Finder'
import { lazy, Suspense, useState, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, NavLink, Routes, Route, useLocation } from 'react-router-dom'
import { Moon, Sun, Menu, History, Settings, CodeXml, ArrowUpRight } from 'lucide-react'
import { Intro, Library } from './demo'
import { Personal } from './Personal'
import { Guide } from './Docs'
import { read, save, repo, examples } from './state'
import '@fontsource-variable/geist'
import '@fontsource/ibm-plex-mono/400.css'
import '@fontsource/instrument-serif/latin-400-italic.css'
import './style.css'
import './studio.css'
import './desk.css'

const Bench = lazy(() => import('./Bench'))
const Playground = lazy(() => import('./Playground'))
function App() {
  const location = useLocation()
  const [dark, theme] = useState(read<string>('theme', 'light') === 'dark')
  const [open, toggle] = useState(false)
  const [catalog, setCatalog] = useState(examples)
  const [source, status] = useState('Bundled catalog')
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    save('theme', dark ? 'dark' : 'light')
  }, [dark])
  useEffect(() => {
    const base =
      import.meta.env.VITE_API_URL ??
      (import.meta.env.PROD ? 'https://counterexample-catalog.onrender.com' : '')
    if (!base) return
    const controller = new AbortController()
    fetch(base + '/api/v1/examples?limit=15', {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(4500)]),
    })
      .then((r) => r.json())
      .then((data) => {
        if (!Array.isArray(data) || data.length !== examples.length) throw Error()
        const ordered = examples.map((item) => data.find((row) => row.id === item.id))
        if (
          ordered.some(
            (row, i) =>
              row?.ddl !== examples[i].ddl ||
              row?.reference !== examples[i].reference ||
              row?.candidate !== examples[i].candidate,
          )
        )
          throw Error()
        setCatalog(
          ordered.map((row, i) => ({
            ...examples[i],
            title: String(row.title),
            why: String(row.why),
          })),
        )
        status('API online · ' + data.length + ' examples')
      })
      .catch(() => status('Bundled catalog · API unavailable'))
    return () => controller.abort()
  }, [])
  useEffect(() => {
    window.scrollTo(0, 0)
    toggle(false)
  }, [location])
  return (
    <>
      <header className={location.pathname === '/' ? 'splash' : ''}>
        <div className="wrap nav">
          <Link to="/" className="brand">
            <img width="32" height="32" src={dark ? '/dark.svg' : '/mark.svg'} alt="" />
            Counterexample
          </Link>
          <nav className={open ? 'open' : ''}>
            {['Playground', 'Examples', 'Benchmarks', 'Docs'].map((n) => (
              <NavLink key={n} to={'/' + n.toLowerCase()}>
                {n}
              </NavLink>
            ))}
          </nav>
          <div className="links">
            <a href={repo} aria-label="GitHub">
              <CodeXml />
              <span>GitHub</span>
              <ArrowUpRight />
            </a>
            <Finder />
            <NavLink to="/history" aria-label="History" title="History">
              <History />
            </NavLink>
            <NavLink to="/settings" aria-label="Settings">
              <Settings />
            </NavLink>
            <button className="icon" aria-label="Toggle theme" onClick={() => theme(!dark)}>
              {dark ? <Sun /> : <Moon />}
            </button>
            <button
              className="icon menu"
              aria-expanded={open}
              aria-label="Navigation"
              onClick={() => toggle(!open)}
            >
              <Menu />
            </button>
          </div>
        </div>
      </header>
      <main className={location.pathname === '/playground' ? 'wide' : 'wrap'}>
        <Suspense fallback={<p role="status">Opening workspace…</p>}>
          <Routes location={location} key={location.key}>
            <Route path="/" element={<Intro />} />
            <Route path="/playground" element={<Playground />} />
            <Route
              path="/examples"
              element={
                <>
                  <h2>Examples</h2>
                  <p>Each case includes a schema, two queries and a reproducible failure.</p>
                  <Library catalog={catalog} />
                </>
              }
            />
            <Route path="/benchmarks" element={<Bench />} />
            <Route path="/docs" element={<Guide />} />
            <Route path="/docs/algorithms" element={<Guide algorithms />} />
            <Route path="/history" element={<Personal history />} />
            <Route path="/settings" element={<Personal />} />
            <Route path="*" element={<Link to="/">Unknown page · return home</Link>} />
          </Routes>
        </Suspense>
      </main>
      <footer>
        <div className="wrap toolbar">
          <small>{source}</small>
          <div className="actions">
            <Link to="/docs">Documentation</Link>
            <a href={repo}>GitHub ↗</a>
          </div>
        </div>
      </footer>
    </>
  )
}
createRoot(document.getElementById('root')!).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
)
