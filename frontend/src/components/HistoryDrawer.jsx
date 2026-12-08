import { ArrowRight, Check, Copy, History, Trash2, Volume2, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '../api/client'
import { copyText, speak } from '../lib/speech'

export default function HistoryDrawer({ open, onClose, onSelectTextToSign }) {
  const [items, setItems] = useState([])
  const [filter, setFilter] = useState('')
  const [loading, setLoading] = useState(false)
  const [copiedId, setCopiedId] = useState(null)

  const load = async (dir = filter) => {
    setLoading(true)
    try {
      const data = await api.history(50, dir)
      setItems(data)
    } catch {
      /* server o'chiq bo'lishi mumkin */
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (open) load(filter)
  }, [open, filter])

  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  const handleCopy = async (id, text) => {
    await copyText(text)
    setCopiedId(id)
    setTimeout(() => setCopiedId(null), 1500)
  }

  const handleDelete = async (id) => {
    await api.deleteHistory(id)
    setItems((prev) => prev.filter((x) => x.id !== id))
  }

  const handleClear = async () => {
    if (!window.confirm('Barcha tarjima tarixini o‘chirishni xohlaysizmi?')) return
    await api.clearHistory()
    setItems([])
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Tarjima tarixi"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="flex h-full w-full max-w-lg flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="flex items-center gap-2.5">
            <History className="h-5 w-5 text-brand-600 sm:h-6 sm:w-6" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold sm:text-xl">Tarjima tarixi</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Yopish">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-3 sm:px-6">
          {[
            ['', 'Barchasi'],
            ['sign_to_text', 'Kamera → Matn'],
            ['text_to_sign', 'Matn → Avatar'],
          ].map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setFilter(val)}
              className={`btn-sm rounded-xl font-semibold ${
                filter === val ? 'bg-brand-600 text-white' : 'bg-slate-100 text-ink-soft hover:bg-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
          {items.length > 0 && (
            <button type="button" onClick={handleClear} className="btn-sm ml-auto text-red-600 hover:bg-red-50">
              <Trash2 className="h-4 w-4" /> Tozalash
            </button>
          )}
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-6">
          {loading && <p className="text-center text-ink-muted">Yuklanmoqda…</p>}
          {!loading && items.length === 0 && (
            <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-ink-muted">
              Hozircha tarjimalar saqlanmagan.
            </div>
          )}
          {items.map((it) => {
            const isSignToText = it.direction === 'sign_to_text'
            const mainText = isSignToText ? it.output : it.input
            return (
              <div key={it.id} className="rounded-2xl border border-slate-200 p-3.5 transition hover:border-brand-200 sm:p-4">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
                  <span className={`badge ${isSignToText ? 'bg-brand-50 text-brand-700' : 'bg-accent-50 text-accent-700'}`}>
                    {isSignToText ? 'Kamera → Matn' : 'Matn → 3D Avatar'}
                  </span>
                  <time className="text-[11px]">{new Date(it.created_at).toLocaleString('uz-UZ')}</time>
                </div>
                <p className="break-words text-base font-semibold text-ink">{mainText}</p>
                {!isSignToText && it.output && (
                  <p className="mt-1 break-words text-sm text-ink-muted">Imo-ishoralar: {it.output}</p>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() => handleCopy(it.id, mainText)}
                  >
                    {copiedId === it.id ? <Check className="h-4 w-4 text-accent-600" /> : <Copy className="h-4 w-4" />}
                    {copiedId === it.id ? 'Nusxalandi' : 'Nusxalash'}
                  </button>
                  <button type="button" className="btn-secondary btn-sm" onClick={() => speak(mainText)}>
                    <Volume2 className="h-4 w-4" /> Eshitish
                  </button>
                  {onSelectTextToSign && (
                    <button
                      type="button"
                      className="btn-secondary btn-sm"
                      onClick={() => {
                        onSelectTextToSign(mainText)
                        onClose()
                      }}
                    >
                      <ArrowRight className="h-4 w-4" /> Avatarda ko‘rish
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn-ghost btn-sm ml-auto text-red-600"
                    onClick={() => handleDelete(it.id)}
                    aria-label="O‘chirish"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
