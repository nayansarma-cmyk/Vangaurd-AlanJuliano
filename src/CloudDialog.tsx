import { useState } from 'react'
import { supabase } from './supabase'

export default function CloudDialog({ user, close, load, save }: { user: string | null; close: () => void; load: () => void; save: () => void }) {
  const [email, setEmail] = useState(''), [sent, setSent] = useState(false), [err, setErr] = useState('')
  const signIn = async () => {
    setErr('')
    const { error } = await supabase!.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: window.location.origin } })
    if (error) setErr(error.message); else setSent(true)
  }
  const Btn = ({ onClick, children, primary }: { onClick: () => void; children: React.ReactNode; primary?: boolean }) => (
    <button onClick={onClick} className={`rounded-full px-5 py-2 text-sm font-medium ${primary ? 'bg-[#1a73e8] text-[#fff] hover:bg-[#1765cc]' : 'border border-[#dadce0] text-sky-300 hover:bg-sky-500/10'}`}>{children}</button>)
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4" onClick={close}>
      <div className="w-full max-w-md rounded-2xl bg-[#fff] p-6 shadow-2xl" onClick={e => e.stopPropagation()}>
        <h2 className="text-xl font-medium text-white">Supabase sync</h2>
        {user ? (
          <>
            <p className="mt-2 text-sm text-slate-400">Signed in as <b className="text-slate-300">{user}</b>. Your portfolio is private to this account.</p>
            <div className="mt-5 flex flex-wrap gap-2"><Btn primary onClick={load}>Load from Supabase</Btn><Btn onClick={save}>Save current data</Btn>
              <Btn onClick={async () => { await supabase!.auth.signOut(); close() }}>Sign out</Btn></div>
            <p className="mt-3 text-xs text-slate-500">Importing a CSV while signed in saves it automatically.</p>
          </>
        ) : sent ? (
          <p className="mt-3 text-sm text-slate-300">Check <b>{email}</b> for a sign-in link, then return to this tab.</p>
        ) : (
          <>
            <p className="mt-2 text-sm text-slate-400">Enter your email and we will send a one-time sign-in link. No password needed.</p>
            <input value={email} onChange={e => setEmail(e.target.value)} onKeyDown={e => e.key === 'Enter' && email && signIn()} type="email" placeholder="you@company.com"
              className="mt-4 w-full rounded-lg border border-[#dadce0] px-3 py-2 text-sm outline-none focus:border-[#1a73e8]" />
            {err && <p className="mt-2 text-xs text-[#c5221f]">{err}</p>}
            <div className="mt-4 flex justify-end gap-2"><Btn onClick={close}>Cancel</Btn><Btn primary onClick={() => email && signIn()}>Send link</Btn></div>
          </>
        )}
      </div>
    </div>
  )
}
