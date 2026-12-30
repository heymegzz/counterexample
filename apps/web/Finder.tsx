import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Command, Search, X, CornerDownLeft } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { examples } from './state'

const pages = ['Playground', 'Examples', 'Benchmarks', 'Docs', 'History', 'Settings'].map(
  (name) => ({ label: name, path: '/' + name.toLowerCase(), type: 'Page', keywords: name }),
)
const entries = [
  ...pages,
  ...examples.map((c) => ({
    type: 'Example',
    label: c.title,
    path: '/playground?case=' + c.id,
    keywords: c.why + ' ' + c.reference + ' ' + c.candidate,
  })),
]

export function Finder() {
  const modal = useRef<HTMLDialogElement>(null)
  const [text, query] = useState(''),
    [index, focus] = useState(0)
  const visible = entries.filter((c) =>
    (c.label + ' ' + c.keywords).toLowerCase().includes(text.trim().toLowerCase()),
  )
  const go = useNavigate()
  function open() {
    query('')
    focus(0)
    modal.current?.showModal()
    modal.current?.querySelector('input')?.focus()
  }
  function choose(i: number) {
    if (!visible[i]) return
    modal.current?.close()
    go(visible[i].path)
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (modal.current?.open) modal.current.close()
        else open()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  useEffect(() => {
    modal.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' })
  }, [index])
  return (
    <>
      <button
        className="hotkey"
        aria-label="Search pages and examples"
        aria-keyshortcuts="Control+k Meta+k"
        onClick={open}
      >
        <Search />
        <kbd>
          <Command /> K
        </kbd>
      </button>
      <dialog
        ref={modal}
        className="finder"
        aria-label="Search pages and examples"
        onClick={(e) => {
          if (e.target === e.currentTarget) modal.current?.close()
        }}
      >
        <div className="findbar">
          <Search />
          <input
            aria-label="Search by SQL or example name"
            role="combobox"
            aria-expanded="true"
            aria-controls="shortcuts"
            aria-autocomplete="list"
            aria-activedescendant={visible.length ? 'choice' + index : undefined}
            value={text}
            placeholder="Search pages, examples or SQL…"
            onChange={(e) => {
              query(e.target.value)
              focus(0)
            }}
            onKeyDown={(e) => {
              if (e.key.startsWith('Arrow') && visible.length) {
                e.preventDefault()
                focus((index + (e.key === 'ArrowDown' ? 1 : -1) + visible.length) % visible.length)
              }
              if (e.key === 'Enter') choose(index)
            }}
          />
          <button className="icon" onClick={() => modal.current?.close()} aria-label="Close search">
            <X />
          </button>
        </div>
        <div id="shortcuts" role="listbox" aria-label="Destinations">
          {visible.map((item, i) => (
            <button
              tabIndex={-1}
              id={'choice' + i}
              role="option"
              aria-selected={index === i}
              onMouseMove={() => focus(i)}
              key={item.path}
              onClick={() => choose(i)}
            >
              <small>{item.type}</small>
              {item.label}
              {index === i ? <CornerDownLeft /> : <ArrowUpRight />}
            </button>
          ))}
          {!visible.length && <p>No match. Try “join” or “total”.</p>}
        </div>
      </dialog>
    </>
  )
}
