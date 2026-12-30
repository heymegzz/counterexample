import { tags } from '@lezer/highlight'
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { useEffect, useRef, useState } from 'react'
import { EditorView, basicSetup } from 'codemirror'
import { sql, PostgreSQL } from '@codemirror/lang-sql'
import { EditorState } from '@codemirror/state'
import { format } from 'sql-formatter'
import { Search, Copy, AlignLeft, Undo2, Redo2 } from 'lucide-react'
import { undo, redo } from '@codemirror/commands'
import { openSearchPanel } from '@codemirror/search'
const sqlColors = HighlightStyle.define([
  { tag: tags.keyword, color: '#ff8f61' },
  { tag: [tags.name, tags.variableName], color: '#e9eff0' },
  { tag: [tags.number, tags.bool, tags.literal], color: '#ffe7ae' },
  { tag: tags.string, color: '#85e5bb' },
  { tag: tags.operator, color: '#fdb992' },
  { tag: tags.comment, color: '#95abb3', fontStyle: 'italic' },
  { tag: tags.typeName, color: '#9ed8fd' },
  { tag: tags.standard(tags.name), color: '#95e2d4' },
  { tag: tags.punctuation, color: '#bcc7d0' },
])
export default function Editor({
  value,
  onChange,
  title,
}: {
  value: string
  onChange: (v: string) => void
  title: string
}) {
  const host = useRef<HTMLDivElement>(null)
  const editor = useRef<EditorView | null>(null)
  const change = useRef(onChange)
  const [note, feedback] = useState('')
  change.current = onChange
  useEffect(() => {
    const view = new EditorView({
      parent: host.current!,
      doc: value,
      extensions: [
        basicSetup,
        syntaxHighlighting(sqlColors),
        sql({ dialect: PostgreSQL }),
        EditorView.lineWrapping,
        EditorState.allowMultipleSelections.of(true),
        EditorView.contentAttributes.of({ 'aria-label': title }),
        EditorView.updateListener.of((u) => {
          if (u.docChanged) change.current(u.state.doc.toString())
        }),
      ],
    })
    editor.current = view
    return () => view.destroy()
  }, [title])
  useEffect(() => {
    const v = editor.current!
    if (value !== v.state.doc.toString())
      v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: value } })
  }, [value])
  function action(fn: (v: EditorView) => unknown) {
    return () => {
      try {
        feedback('')
        fn(editor.current!)
      } catch (e) {
        feedback(String(e).slice(0, 120))
      }
    }
  }
  return (
    <div className="editor">
      <div className="toolbar">
        <strong>{title}</strong>
        <div>
          <button title="Undo" onClick={action(undo)}>
            <Undo2 />
          </button>
          <button title="Redo" onClick={action(redo)}>
            <Redo2 />
          </button>
          <button title="Search SQL" onClick={action(openSearchPanel)}>
            <Search />
          </button>
          <button
            title="Format SQL"
            onClick={action(() => onChange(format(value, { language: 'postgresql' })))}
          >
            <AlignLeft />
          </button>
          <button
            title="Copy SQL"
            onClick={action(() =>
              navigator.clipboard.writeText(value).then(
                () => feedback('Copied'),
                () => feedback('Clipboard unavailable'),
              ),
            )}
          >
            <Copy />
          </button>
        </div>
      </div>
      <div ref={host} />
      <small role="status">{note}</small>
    </div>
  )
}
