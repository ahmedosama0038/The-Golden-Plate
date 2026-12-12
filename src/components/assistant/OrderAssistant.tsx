'use client'

import { useEffect, useRef, useState } from 'react'
import { useLang } from '@/lib/i18n'

type Msg = { role: 'user' | 'assistant'; content: string }

const PHONE_RE = /^01[0125][0-9]{8}$/

export default function OrderAssistant() {
  const { lang } = useLang()
  const ar = lang === 'ar'

  const [open, setOpen] = useState(false)
  const [hovered, setHovered] = useState(false)
  const [phoneInput, setPhoneInput] = useState('')
  const [phone, setPhone] = useState('')
  const [phoneError, setPhoneError] = useState('')
  const [messages, setMessages] = useState<Msg[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, loading])

  const txt = ar
    ? {
        title: 'اسأل عن طلبك',
        badge: 'تتبع فوري',
        phoneLabel: 'اكتب رقم تليفونك اللي عملت بيه الطلب',
        start: 'ابدأ',
        badPhone: 'رقم التليفون غير صحيح',
        hello: 'أهلاً! اسألني عن حالة طلبك أو حجزك.',
        placeholder: 'اكتب سؤالك...',
        send: 'إرسال',
        failed: 'حصلت مشكلة، جرّب تاني.',
        change: 'تغيير الرقم',
      }
    : {
        title: 'Ask about your order',
        badge: 'Live status',
        phoneLabel: 'Enter the phone number you ordered with',
        start: 'Start',
        badPhone: 'Invalid phone number',
        hello: 'Hi! Ask me about your order or reservation status.',
        placeholder: 'Type your question...',
        send: 'Send',
        failed: 'Something went wrong, try again.',
        change: 'Change number',
      }

  const startChat = () => {
    if (!PHONE_RE.test(phoneInput)) {
      setPhoneError(txt.badPhone)
      return
    }
    setPhoneError('')
    setPhone(phoneInput)
    setMessages([])
  }

  const reset = () => {
    setPhone('')
    setMessages([])
    setError('')
  }

  const send = async () => {
    const q = input.trim()
    if (!q || loading) return
    const next: Msg[] = [...messages, { role: 'user', content: q }]
    setMessages(next)
    setInput('')
    setError('')
    setLoading(true)
    try {
      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, messages: next, lang }),
      })
      const data: { reply?: string; error?: string } = await res.json()
      if (!res.ok || !data.reply) {
        setError(data.error ?? txt.failed)
        return
      }
      setMessages([...next, { role: 'assistant', content: data.reply }])
    } catch {
      setError(txt.failed)
    } finally {
      setLoading(false)
    }
  }

  const gold = 'var(--gold, #d4af37)'
  const box = {
    background: 'var(--card-bg, #1a1a1a)',
    border: '1px solid var(--card-border, #333)',
    color: 'inherit',
  } as const

  return (
    <div dir={ar ? 'rtl' : 'ltr'}>
      <button
        type="button"
        aria-label={txt.title}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{
          position: 'fixed',
          bottom: '1.25rem',
          insetInlineStart: '1.25rem',
          zIndex: 60,
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.6rem',
          padding: open ? '0' : '0.55rem 0.95rem 0.55rem 0.65rem',
          width: open ? '52px' : 'auto',
          minWidth: '52px',
          height: '52px',
          justifyContent: 'center',
          borderRadius: '999px',
          border: open
            ? '1px solid rgba(212, 175, 55, 0.45)'
            : '1px solid rgba(255, 223, 128, 0.55)',
          background: open
            ? 'rgba(24, 24, 24, 0.92)'
            : `linear-gradient(135deg, ${gold}, #b8911e)`,
          color: open ? gold : '#111',
          fontWeight: 700,
          fontSize: '0.88rem',
          cursor: 'pointer',
          backdropFilter: 'blur(10px)',
          boxShadow: hovered
            ? '0 14px 30px rgba(212, 175, 55, 0.35), 0 4px 12px rgba(0, 0, 0, 0.45)'
            : '0 10px 24px rgba(0, 0, 0, 0.4), 0 0 0 1px rgba(212, 175, 55, 0.2)',
          transform: hovered ? 'translateY(-2px) scale(1.02)' : 'translateY(0) scale(1)',
          transition: 'all 0.22s ease',
        }}
      >
        <span
          style={{
            display: 'grid',
            placeItems: 'center',
            width: open ? '100%' : '34px',
            height: open ? '100%' : '34px',
            borderRadius: '999px',
            background: open ? 'transparent' : 'rgba(0, 0, 0, 0.14)',
            fontSize: '1.05rem',
          }}
        >
          <i className={`fa-solid ${open ? 'fa-xmark' : 'fa-utensils'}`} />
        </span>

        {!open && (
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              whiteSpace: 'nowrap',
            }}
          >
            <span>{txt.title}</span>
            <span
              style={{
                fontSize: '0.68rem',
                fontWeight: 600,
                padding: '0.15rem 0.45rem',
                borderRadius: '999px',
                background: 'rgba(0, 0, 0, 0.16)',
                color: '#111',
              }}
            >
              {txt.badge}
            </span>
          </span>
        )}
      </button>

      {open && (
        <div
          style={{
            ...box,
            position: 'fixed',
            bottom: '5.15rem',
            insetInlineStart: '1.25rem',
            zIndex: 60,
            width: 'min(340px, calc(100vw - 2.5rem))',
            height: 'min(460px, 70vh)',
            borderRadius: '16px',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            boxShadow: '0 18px 40px rgba(0, 0, 0, 0.5)',
          }}
        >
          <div style={{ padding: '0.8rem 1rem', borderBottom: box.border, fontWeight: 600, color: gold, display: 'flex', justifyContent: 'space-between' }}>
            <span>{txt.title}</span>
            {phone && (
              <button type="button" onClick={reset} style={{ background: 'none', border: 'none', color: 'inherit', fontSize: '0.72rem', cursor: 'pointer', opacity: 0.7 }}>
                {txt.change}
              </button>
            )}
          </div>

          {!phone ? (
            <div style={{ padding: '1rem', display: 'grid', gap: '0.6rem' }}>
              <label style={{ fontSize: '0.85rem' }}>{txt.phoneLabel}</label>
              <input
                type="tel"
                dir="ltr"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && startChat()}
                placeholder="01xxxxxxxxx"
                style={{ ...box, padding: '0.6rem', borderRadius: '8px', outline: 'none' }}
              />
              {phoneError && <span style={{ color: '#ef4444', fontSize: '0.75rem' }}>{phoneError}</span>}
              <button type="button" onClick={startChat} style={{ background: gold, color: '#000', border: 'none', borderRadius: '8px', padding: '0.6rem', fontWeight: 600, cursor: 'pointer' }}>
                {txt.start}
              </button>
            </div>
          ) : (
            <>
              <div style={{ flex: 1, overflowY: 'auto', padding: '0.8rem', display: 'grid', gap: '0.5rem', alignContent: 'start' }}>
                <div style={{ fontSize: '0.85rem', opacity: 0.8 }}>{txt.hello}</div>
                {messages.map((m, i) => (
                  <div
                    key={i}
                    style={{
                      justifySelf: m.role === 'user' ? 'end' : 'start',
                      maxWidth: '85%',
                      padding: '0.5rem 0.75rem',
                      borderRadius: '10px',
                      fontSize: '0.85rem',
                      whiteSpace: 'pre-wrap',
                      background: m.role === 'user' ? gold : 'rgba(255,255,255,0.06)',
                      color: m.role === 'user' ? '#000' : 'inherit',
                    }}
                  >
                    {m.content}
                  </div>
                ))}
                {loading && <div style={{ fontSize: '0.8rem', opacity: 0.7 }}>...</div>}
                {error && <div style={{ color: '#ef4444', fontSize: '0.78rem' }}>{error}</div>}
                <div ref={endRef} />
              </div>

              <div style={{ display: 'flex', gap: '0.4rem', padding: '0.6rem', borderTop: box.border }}>
                <input
                  value={input}
                  maxLength={500}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && send()}
                  placeholder={txt.placeholder}
                  style={{ ...box, flex: 1, padding: '0.5rem', borderRadius: '8px', outline: 'none' }}
                />
                <button type="button" onClick={send} disabled={loading || !input.trim()} style={{ background: gold, color: '#000', border: 'none', borderRadius: '8px', padding: '0 0.9rem', fontWeight: 600, cursor: 'pointer', opacity: loading || !input.trim() ? 0.5 : 1 }}>
                  {txt.send}
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}