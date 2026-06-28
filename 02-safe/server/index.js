import express from 'express'
import cookieParser from 'cookie-parser'
import cors from 'cors'
import rateLimit from 'express-rate-limit'

const app = express()
app.use(cors({ origin: 'http://localhost:5173', credentials: true }))
app.use(express.json())
app.use(cookieParser())

const limiter = rateLimit({ windowMs: 30_000, max: 10, standardHeaders:true, legacyHeaders:false })

const challenges = [
  { id: 'xss', title: 'Avoid DOM XSS (no v-html)', points: 100, tags: ['xss','vue'], solved:false },
  { id: 'cookie', title: 'SID is httpOnly — cannot read via JS', points: 150, tags: ['cookie'], solved:false },
  { id: 'csrf', title: 'CSRF requires token (POST only)', points: 200, tags: ['csrf'], solved:false }
]
const scoreboard = [{ name: 'guest', score: 0 }]
const wallets = new Map()

const users = new Map() // key: sid, value: { score: number, solved: Set<string> }

// ユーティリティ: ユーザー取得/初期化
function getUser(sid) {
  let u = users.get(sid)
  if (!u) {
    u = { score: 0, solved: new Set() }
    users.set(sid, u)
  }
  return u
}

app.get('/api/session', (req, res) => {
  res.cookie('sid', 'demo-session', { httpOnly: true, sameSite: 'lax', domain: 'localhost', path: '/' })
  const token = Math.random().toString(36).slice(2)
  res.cookie('csrfToken', token, { httpOnly: false, sameSite: 'lax', domain: 'localhost', path: '/' })
  const sid = 'demo-session'
  if (!wallets.has(sid)) wallets.set(sid, { balance: 1000 })
  res.json({ ok: true })
})

app.get('/api/challenges', (_req, res) => { res.json(challenges) })
app.get('/api/challenges/:id', (req, res) => { const c = challenges.find(c => c.id === req.params.id); if (!c) return res.status(404).json({ error: 'not found' }); res.json(c) })

app.get('/api/wallet', (req, res) => { const sid = req.cookies?.sid || 'demo-session'; const w = wallets.get(sid) || { balance: 0 }; res.json(w) })

// 送金は POST のみ。csrfToken Cookie と x-csrf-token ヘッダの一致（Double Submit）を必須にする。
app.post('/api/transfer', limiter, (req, res) => {
  const csrfCookie = req.cookies?.csrfToken
  const csrfHeader = req.headers['x-csrf-token']
  if (!csrfCookie || !csrfHeader || csrfCookie !== csrfHeader) return res.status(403).json({ ok:false, error:'csrf check failed' })
  const sid = req.cookies?.sid || 'demo-session'; const w = wallets.get(sid) || { balance: 0 }
  const amt = Math.max(0, Number(req.body?.amount || 0)); const to = String(req.body?.to || '')
  if (w.balance >= amt && amt > 0 && to) { w.balance -= amt; w.lastTransfer = { to, amount: amt }; wallets.set(sid, w); return res.json({ ok: true, balance: w.balance }) }
  res.json({ ok: false, balance: w.balance })
})

app.post('/api/flag/verify', limiter, (req, res) => {
  const csrfCookie = req.cookies?.csrfToken
  const csrfHeader = req.headers['x-csrf-token']
  if (!csrfCookie || !csrfHeader || csrfCookie !== csrfHeader) return res.status(403).json({ ok:false, error:'csrf check failed' })

  const { id, flag } = req.body || {}
  const sid = req.cookies?.sid || 'demo-session'
  const user = getUser(sid)

  let ok = false
  if (id === 'xss') {
    ok = flag === 'SAFE{no_v_html}'
  } else if (id === 'cookie') {
    // sid は httpOnly のため JS からは読めないが、値そのもの（demo-session）を提出してもらう
    ok = !!flag && flag === req.cookies?.sid
  } else if (id === 'csrf') {
    ok = flag === 'SAFE{csrf_double_submit}'
  }

  if (!ok) {
    return res.json({ ok: false })
  }

  if (user.solved.has(id)) {
    return res.json({ ok: true, duplicate: true, score: user.score })
  }

  const ch = challenges.find(c => c.id === id)
  user.solved.add(id)
  user.score += ch?.points || 100

  const userName = 'you'
  const existing = scoreboard.find(s => s.name === userName)
  if (existing) {
    existing.score = user.score
  } else {
    scoreboard.push({ name: userName, score: user.score })
  }

  return res.json({ ok: true, duplicate: false, score: user.score })
})

app.post('/api/reset', (req, res) => { const sid = req.cookies?.sid || 'demo-session'; wallets.set(sid, { balance: 1000 }); res.json({ ok: true, balance: 1000 }) })

app.get('/api/scoreboard', (_req, res) => { res.json(scoreboard.slice(-10).reverse()) })

const port = 3001; app.listen(port, () => console.log('Safe server on http://localhost:'+port))
