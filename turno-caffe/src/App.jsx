import { useState, useEffect, useRef, useCallback } from 'react'

// ─── Constants ───────────────────────────────────────────────────────────────

const TURN_MSGS = [
  "È il tuo turno, non fare il tirchio 😏",
  "Tocca a te! Non fare finta di niente 🙄",
  "Il tuo momento è arrivato, non scappare! 💪",
  "Si paga! Non c'è scampo amico 😤",
  "Forza su, porta i caffè! ☕",
]

const PAID_MSGS = [
  "Grande! Sei un campione 🔥",
  "Che generosità! Sei il migliore 🤌",
  "Grazie mille! Tutti ti vogliono bene ☕",
  "Leggendario! Sei una stella ⭐",
  "Grande gesto! Il karma ti ringrazierà 🙏",
]

const SKIP_MSGS = [
  "Furbetto smascherato! 😈",
  "Ma che stai facendo?! 🙄",
  "Il debito cresce... pagherai cara 💸",
  "Uno schiaffo morale alla community 🤦",
  "Vergogna assoluta! 😤",
]

// ─── Utilities ───────────────────────────────────────────────────────────────

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2)
}

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)]
}

function formatTime(ts) {
  const diff = Date.now() - ts
  if (diff < 60_000) return 'ora'
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} min fa`
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h fa`
  return new Date(ts).toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
}

// ─── Sound via Web Audio API ──────────────────────────────────────────────────

function playSound(type) {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)()
    const gain = ctx.createGain()
    gain.connect(ctx.destination)

    if (type === 'coffee') {
      // Ascending cheerful ding-ding-ding
      [523, 659, 784, 1047].forEach((freq, i) => {
        const osc = ctx.createOscillator()
        osc.connect(gain)
        osc.frequency.value = freq
        osc.type = 'sine'
        const t = ctx.currentTime + i * 0.12
        gain.gain.setValueAtTime(0.25, t)
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25)
        osc.start(t)
        osc.stop(t + 0.3)
      })
    } else if (type === 'paid') {
      // Victory fanfare
      [523, 659, 784, 1047, 784, 1047].forEach((freq, i) => {
        const osc = ctx.createOscillator()
        osc.connect(gain)
        osc.frequency.value = freq
        osc.type = 'triangle'
        const t = ctx.currentTime + i * 0.09
        gain.gain.setValueAtTime(0.2, t)
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2)
        osc.start(t)
        osc.stop(t + 0.25)
      })
    } else if (type === 'skip') {
      // Sad descending wah
      const osc = ctx.createOscillator()
      osc.connect(gain)
      osc.type = 'sawtooth'
      osc.frequency.setValueAtTime(400, ctx.currentTime)
      osc.frequency.exponentialRampToValueAtTime(80, ctx.currentTime + 0.5)
      gain.gain.setValueAtTime(0.2, ctx.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6)
      osc.start(ctx.currentTime)
      osc.stop(ctx.currentTime + 0.6)
    }
  } catch (_) {
    // AudioContext not available
  }
}

// ─── localStorage ─────────────────────────────────────────────────────────────

const LS = {
  get: (key, fallback) => {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback } catch { return fallback }
  },
  set: (key, val) => {
    try { localStorage.setItem(key, JSON.stringify(val)) } catch (_) { /* noop */ }
  },
}

// ─── App ──────────────────────────────────────────────────────────────────────

export default function App() {
  const [users, setUsers]           = useState(() => LS.get('tc-users', []))
  const [history, setHistory]       = useState(() => LS.get('tc-history', []))
  const [activeCall, setActiveCall] = useState(() => {
    const stored = LS.get('tc-call', null)
    // Auto-expire calls older than 2 hours
    if (stored && Date.now() - stored.startedAt > 7_200_000) return null
    return stored
  })
  const [tab, setTab]               = useState('home')
  const [notif, setNotif]           = useState(null)
  const [newName, setNewName]       = useState('')
  const [showAdd, setShowAdd]       = useState(false)
  const [confirmSkip, setConfirmSkip] = useState(false)
  const [splash, setSplash]         = useState(false)
  const notifTimer                  = useRef(null)

  // Persist to localStorage
  useEffect(() => { LS.set('tc-users', users) }, [users])
  useEffect(() => { LS.set('tc-history', history) }, [history])
  useEffect(() => { LS.set('tc-call', activeCall) }, [activeCall])

  const notify = useCallback((msg, type = 'info') => {
    setNotif({ msg, type })
    clearTimeout(notifTimer.current)
    notifTimer.current = setTimeout(() => setNotif(null), 4500)
  }, [])

  const addEvent = useCallback((type, userId, userName, message) => {
    setHistory(prev => [{ id: uid(), type, userId, userName, message, ts: Date.now() }, ...prev].slice(0, 150))
  }, [])

  const nextPayer = users[0] ?? null

  // ── Actions ──────────────────────────────────────────────────────────────

  function startCall() {
    if (users.length < 2) { notify('Aggiungi almeno 2 colleghi! 👥', 'warn'); return }
    const payer = nextPayer
    const call = { payerId: payer.id, payerName: payer.name, startedAt: Date.now() }
    setActiveCall(call)
    setSplash(true)
    setTimeout(() => setSplash(false), 1200)
    playSound('coffee')
    notify(`☕ Pausa caffè! ${pick(TURN_MSGS)}`, 'coffee')
    addEvent('call', payer.id, payer.name, `☕ Chiamata caffè! Tocca a ${payer.name}`)
  }

  function confirmPay() {
    if (!activeCall) return
    const payer = users.find(u => u.id === activeCall.payerId)
    if (!payer) return

    setUsers(prev => {
      const updated = prev.map(u =>
        u.id === activeCall.payerId ? { ...u, coffeesPaid: u.coffeesPaid + 1 } : u
      )
      const idx = updated.findIndex(u => u.id === activeCall.payerId)
      const arr = [...updated]
      arr.push(arr.splice(idx, 1)[0])
      return arr
    })

    playSound('paid')
    notify(`${payer.name} ha pagato! ${pick(PAID_MSGS)}`, 'success')
    addEvent('paid', payer.id, payer.name, `${payer.name} ha pagato il caffè ☕`)
    setActiveCall(null)
    setConfirmSkip(false)
  }

  function skipTurn() {
    if (!confirmSkip) { setConfirmSkip(true); return }

    if (!activeCall) return
    const payer = users.find(u => u.id === activeCall.payerId)
    if (!payer) return

    setUsers(prev => {
      const updated = prev.map(u =>
        u.id === activeCall.payerId
          ? { ...u, skipCount: u.skipCount + 1, balance: +(u.balance - 0.5).toFixed(2) }
          : u
      )
      const idx = updated.findIndex(u => u.id === activeCall.payerId)
      const arr = [...updated]
      arr.push(arr.splice(idx, 1)[0])
      return arr
    })

    playSound('skip')
    notify(`${payer.name} ha saltato! ${pick(SKIP_MSGS)} (-0.50€)`, 'danger')
    addEvent('skipped', payer.id, payer.name, `${payer.name} ha saltato ❌ (+0.50€ di debito)`)
    setActiveCall(null)
    setConfirmSkip(false)
  }

  function cancelCall() {
    setActiveCall(null)
    setConfirmSkip(false)
  }

  function addUser() {
    const name = newName.trim()
    if (!name) return
    if (users.some(u => u.name.toLowerCase() === name.toLowerCase())) {
      notify('Nome già presente! 🤔', 'warn'); return
    }
    const user = { id: uid(), name, balance: 0, coffeesPaid: 0, skipCount: 0 }
    setUsers(prev => [...prev, user])
    setNewName('')
    setShowAdd(false)
    notify(`${name} è entrato nel gruppo! 👋`, 'success')
  }

  function removeUser(userId) {
    if (activeCall?.payerId === userId) { notify('Non puoi rimuovere chi deve pagare! 😅', 'warn'); return }
    const user = users.find(u => u.id === userId)
    setUsers(prev => prev.filter(u => u.id !== userId))
    if (user) notify(`${user.name} ha lasciato il gruppo 👋`, 'info')
  }

  function clearHistory() {
    setHistory([])
    notify('Storico cancellato 🗑️', 'info')
  }

  // ── Leaderboard data ──────────────────────────────────────────────────────

  const topPayers  = [...users].sort((a, b) => b.coffeesPaid - a.coffeesPaid)
  const topDebtors = [...users].filter(u => u.balance < 0).sort((a, b) => a.balance - b.balance)

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="app">
      {/* Coffee Splash */}
      {splash && <CoffeeSplash />}

      {/* Header */}
      <header className="app-header">
        <span className="header-logo">☕</span>
        <h1>Turno Caffè</h1>
        {activeCall && <span className="badge-live">● Attivo</span>}
      </header>

      {/* Notification */}
      {notif && <Notification msg={notif.msg} type={notif.type} onClose={() => setNotif(null)} />}

      {/* Active call sticky banner */}
      {activeCall && (
        <div className="call-banner">
          <span className="call-banner-icon">☕</span>
          <div>
            <div className="call-banner-title">Pausa Caffè in corso!</div>
            <div className="call-banner-sub">Tocca a <strong>{activeCall.payerName}</strong></div>
          </div>
        </div>
      )}

      {/* Main */}
      <main className="app-main">
        {tab === 'home' && (
          <HomeTab
            users={users}
            activeCall={activeCall}
            nextPayer={nextPayer}
            confirmSkip={confirmSkip}
            recentHistory={history.slice(0, 6)}
            onStartCall={startCall}
            onConfirmPay={confirmPay}
            onSkipTurn={skipTurn}
            onCancelCall={cancelCall}
            onCancelSkip={() => setConfirmSkip(false)}
          />
        )}
        {tab === 'team' && (
          <TeamTab
            users={users}
            activeCall={activeCall}
            showAdd={showAdd}
            newName={newName}
            setNewName={setNewName}
            setShowAdd={setShowAdd}
            onAddUser={addUser}
            onRemoveUser={removeUser}
          />
        )}
        {tab === 'history' && (
          <HistoryTab history={history} onClear={clearHistory} />
        )}
        {tab === 'leaderboard' && (
          <LeaderboardTab topPayers={topPayers} topDebtors={topDebtors} users={users} />
        )}
      </main>

      {/* Bottom nav */}
      <nav className="bottom-nav">
        {[
          { id: 'home',        icon: '☕', label: 'Home' },
          { id: 'team',        icon: '👥', label: 'Team' },
          { id: 'history',     icon: '📋', label: 'Storico' },
          { id: 'leaderboard', icon: '🏆', label: 'Classifica' },
        ].map(({ id, icon, label }) => (
          <button key={id} className={`nav-btn ${tab === id ? 'nav-active' : ''}`} onClick={() => setTab(id)}>
            <span className="nav-icon">{icon}</span>
            <span className="nav-label">{label}</span>
          </button>
        ))}
      </nav>
    </div>
  )
}

// ─── Coffee Splash Overlay ────────────────────────────────────────────────────

function CoffeeSplash() {
  return (
    <div className="splash-overlay">
      <div className="splash-emoji">☕</div>
      <div className="splash-text">Pausa Caffè!</div>
      <div className="splash-particles">
        {['☕','☕','☕','☕','☕','☕'].map((e, i) => (
          <span key={i} className={`particle particle-${i}`}>{e}</span>
        ))}
      </div>
    </div>
  )
}

// ─── Notification ─────────────────────────────────────────────────────────────

function Notification({ msg, type, onClose }) {
  return (
    <div className={`notif notif-${type}`} onClick={onClose}>
      <span>{msg}</span>
    </div>
  )
}

// ─── Home Tab ─────────────────────────────────────────────────────────────────

function HomeTab({ users, activeCall, nextPayer, confirmSkip, recentHistory,
  onStartCall, onConfirmPay, onSkipTurn, onCancelCall, onCancelSkip }) {

  return (
    <div className="tab">

      {/* Hero card */}
      <div className="hero-card">
        {activeCall ? (
          <div className="active-state">
            <div className="hero-emoji bounce">☕</div>
            <p className="hero-sub">È il turno di</p>
            <div className="hero-name">{activeCall.payerName}</div>
            <p className="hero-sub" style={{ marginBottom: 24 }}>Non fare il tirchio! 😏</p>

            <button className="btn btn-success btn-xl" onClick={onConfirmPay}>
              ✅ Ho pagato!
            </button>

            {confirmSkip ? (
              <div className="confirm-row">
                <p className="confirm-text">Sei sicuro di voler saltare? (+0.50€) 😈</p>
                <div className="confirm-btns">
                  <button className="btn btn-danger btn-sm" onClick={onSkipTurn}>Sì, salto</button>
                  <button className="btn btn-ghost btn-sm" onClick={onCancelSkip}>Annulla</button>
                </div>
              </div>
            ) : (
              <div className="skip-row">
                <button className="btn btn-outline-danger btn-sm" onClick={onSkipTurn}>❌ Salto il turno</button>
                <button className="btn btn-ghost btn-sm" onClick={onCancelCall}>✕ Annulla</button>
              </div>
            )}
          </div>
        ) : (
          <div className="idle-state">
            {users.length >= 2 ? (
              <>
                <div className="hero-emoji hero-idle">☕</div>
                <h2>Pronto per il caffè?</h2>
                {nextPayer && (
                  <p className="next-label">Prossimo: <strong>{nextPayer.name}</strong></p>
                )}
                <button className="btn btn-primary btn-xl pulse-btn" onClick={onStartCall}>
                  ☕ Chiama Caffè!
                </button>
              </>
            ) : (
              <>
                <div className="hero-emoji">👥</div>
                <h2>Aggiungi il tuo team!</h2>
                <p className="hint-text">Vai su "Team" per aggiungere i colleghi</p>
              </>
            )}
          </div>
        )}
      </div>

      {/* Rotation queue */}
      {users.length > 0 && (
        <section className="section">
          <h3 className="section-title">📋 Rotazione turni</h3>
          <div className="card-list">
            {users.map((u, i) => (
              <div key={u.id} className={`rotation-row ${i === 0 ? 'rotation-next' : ''} ${u.balance < 0 ? 'rotation-debt' : ''}`}>
                <span className="rotation-pos">{i === 0 ? '👉' : `${i + 1}`}</span>
                <span className="rotation-name">{u.name}</span>
                <div className="rotation-right">
                  <span className="chip">☕ {u.coffeesPaid}</span>
                  {u.balance < 0 && <span className="chip chip-red">{u.balance.toFixed(2)}€</span>}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Recent activity */}
      {recentHistory.length > 0 && (
        <section className="section">
          <h3 className="section-title">🕐 Attività recente</h3>
          <div className="card-list">
            {recentHistory.map(e => (
              <div key={e.id} className={`history-row history-${e.type}`}>
                <span className="history-icon">{e.type === 'paid' ? '☕' : e.type === 'skipped' ? '❌' : '🔔'}</span>
                <span className="history-msg">{e.message}</span>
                <span className="history-time">{formatTime(e.ts)}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

// ─── Team Tab ─────────────────────────────────────────────────────────────────

function TeamTab({ users, activeCall, showAdd, newName, setNewName, setShowAdd, onAddUser, onRemoveUser }) {
  function onKey(e) { if (e.key === 'Enter') onAddUser() }

  return (
    <div className="tab">
      <div className="tab-header">
        <h2>Team ({users.length})</h2>
        <button className="btn btn-primary btn-sm" onClick={() => setShowAdd(s => !s)}>
          {showAdd ? '✕ Chiudi' : '+ Aggiungi'}
        </button>
      </div>

      {showAdd && (
        <div className="add-card">
          <input
            className="input"
            type="text"
            placeholder="Nome del collega..."
            value={newName}
            onChange={e => setNewName(e.target.value)}
            onKeyDown={onKey}
            autoFocus
            maxLength={30}
          />
          <button className="btn btn-primary" onClick={onAddUser} disabled={!newName.trim()}>
            Aggiungi 👋
          </button>
        </div>
      )}

      {users.length === 0 ? (
        <div className="empty">
          <div className="empty-icon">👥</div>
          <h3>Nessun partecipante</h3>
          <p>Aggiungi i tuoi colleghi per iniziare!</p>
        </div>
      ) : (
        <div className="user-list">
          {users.map((u, i) => (
            <UserCard
              key={u.id}
              user={u}
              isNext={i === 0}
              isActive={activeCall?.payerId === u.id}
              onRemove={() => onRemoveUser(u.id)}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function UserCard({ user, isNext, isActive, onRemove }) {
  const [open, setOpen] = useState(false)

  return (
    <div className={`user-card ${user.balance < 0 ? 'user-debt' : ''} ${isNext ? 'user-next' : ''} ${isActive ? 'user-active' : ''}`}>
      <div className="user-main" onClick={() => setOpen(o => !o)}>
        <div className="user-avatar">
          {user.name[0].toUpperCase()}
          {isNext && <span className="badge-next">👈</span>}
        </div>
        <div className="user-info">
          <div className="user-name">{user.name}</div>
          <div className="user-meta">
            <span>☕ {user.coffeesPaid} caffè</span>
            {user.skipCount > 0 && <span className="red-text">❌ {user.skipCount} {user.skipCount === 1 ? 'salto' : 'salti'}</span>}
          </div>
        </div>
        <div className="user-balance">
          {user.balance < 0
            ? <span className="balance-neg">{user.balance.toFixed(2)}€</span>
            : user.balance > 0
              ? <span className="balance-pos">+{user.balance.toFixed(2)}€</span>
              : <span className="balance-ok">✓</span>
          }
        </div>
      </div>
      {open && (
        <div className="user-actions">
          <button className="btn btn-danger btn-xs" onClick={onRemove}>🗑️ Rimuovi dal gruppo</button>
          <button className="btn btn-ghost btn-xs" onClick={() => setOpen(false)}>Annulla</button>
        </div>
      )}
    </div>
  )
}

// ─── History Tab ──────────────────────────────────────────────────────────────

function HistoryTab({ history, onClear }) {
  if (history.length === 0) return (
    <div className="tab">
      <h2>Storico</h2>
      <div className="empty">
        <div className="empty-icon">📋</div>
        <h3>Nessun evento</h3>
        <p>Lo storico apparirà dopo la prima pausa caffè!</p>
      </div>
    </div>
  )

  return (
    <div className="tab">
      <div className="tab-header">
        <h2>Storico</h2>
        <button className="btn btn-ghost btn-sm" onClick={onClear}>🗑️ Pulisci</button>
      </div>
      <div className="history-feed">
        {history.map(e => (
          <div key={e.id} className={`feed-card feed-${e.type}`}>
            <div className="feed-icon">{e.type === 'paid' ? '☕' : e.type === 'skipped' ? '❌' : '🔔'}</div>
            <div className="feed-body">
              <div className="feed-msg">{e.message}</div>
              <div className="feed-time">{formatTime(e.ts)}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

// ─── Leaderboard Tab ──────────────────────────────────────────────────────────

function LeaderboardTab({ topPayers, topDebtors, users }) {
  const totalCoffees = users.reduce((s, u) => s + u.coffeesPaid, 0)
  const totalSkips   = users.reduce((s, u) => s + u.skipCount, 0)
  const totalDebt    = Math.abs(users.reduce((s, u) => s + Math.min(u.balance, 0), 0))

  const rankIcon = i => ['🥇', '🥈', '🥉'][i] ?? `#${i + 1}`

  return (
    <div className="tab">
      <h2>Classifica 🏆</h2>

      {/* Stats */}
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-val">{totalCoffees}</div>
          <div className="stat-lbl">Caffè totali</div>
        </div>
        <div className="stat-card">
          <div className="stat-val">{users.length}</div>
          <div className="stat-lbl">Partecipanti</div>
        </div>
        <div className="stat-card">
          <div className="stat-val">{totalSkips}</div>
          <div className="stat-lbl">Salti totali</div>
        </div>
        <div className="stat-card">
          <div className="stat-val">{totalDebt.toFixed(2)}€</div>
          <div className="stat-lbl">Debiti totali</div>
        </div>
      </div>

      {/* Top Payers */}
      <section className="section">
        <h3 className="section-title">🔥 Top Payer</h3>
        {topPayers.length === 0 || topPayers[0].coffeesPaid === 0 ? (
          <div className="empty-chip">Nessun caffè pagato ancora ☕</div>
        ) : (
          <div className="card-list">
            {topPayers.filter(u => u.coffeesPaid > 0).map((u, i) => (
              <div key={u.id} className={`lb-row ${i === 0 ? 'lb-gold' : ''}`}>
                <span className="lb-rank">{rankIcon(i)}</span>
                <span className="lb-name">{u.name}</span>
                <span className="lb-score">☕ {u.coffeesPaid}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Hall of Shame */}
      <section className="section">
        <h3 className="section-title">😈 Hall of Shame</h3>
        {topDebtors.length === 0 ? (
          <div className="empty-chip">Tutti in regola! Nessun debito 🎉</div>
        ) : (
          <div className="card-list">
            {topDebtors.map((u, i) => (
              <div key={u.id} className="lb-row lb-shame">
                <span className="lb-rank">{['😈', '😤', '😒'][i] ?? '😑'}</span>
                <span className="lb-name">{u.name}</span>
                <span className="lb-score red-text">{u.balance.toFixed(2)}€</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
