import {keys, read, remove, write} from './data.mjs?v=5'

const base = 'https://jewish-watch-sync.jewish-watch.workers.dev'
const pairing = 'reading-pairing'
const signingIn = 'google-signin'
let active

// The first Google version of the site marked its connection with `via` and held a full account session.
export const connection = async () => {
  const current = await read(pairing)
  return current?.via === 'google' ? {...current, google: true} : current
}

async function request(path, {token, body} = {}) {
  const headers = {Accept: 'application/json'}
  if (token) headers.Authorization = 'Bearer ' + token
  if (body) headers['Content-Type'] = 'application/json'
  let response
  try {
    response = await fetch(base + path, {
      method: body ? 'POST' : 'GET', headers,
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store', signal: AbortSignal.timeout(15000)
    })
  } catch {
    throw new Error('לא ניתן להגיע לשרת הסנכרון. בדוק את החיבור ונסה שוב.')
  }
  if (!response.ok) {
    const messages = {401: 'החיבור פג. התחבר שוב עם Google.', 429: 'בוצעו יותר מדי ניסיונות. נסה שוב בעוד כמה דקות.'}
    throw Object.assign(new Error(messages[response.status] || 'שרת הסנכרון לא זמין כרגע.'), {status: response.status})
  }
  return response.json()
}

// Google returns to the registered home page with a signed identity token in the address fragment.
// No Google script runs on the site, and the token is only good for the sync server's one-time nonce.
function returnAddress() {
  const canonical = document.querySelector('link[rel=canonical]').href
  return new URL(canonical).origin === location.origin ? canonical : new URL('./', location.href).href
}

export async function startSignIn() {
  const server = await request('/health')
  if (!server.googleSignIn) throw new Error('ההתחברות עם Google עדיין לא פעילה בשרת הסנכרון.')
  const {nonce, clientId} = await request('/v3/account/challenge', {body: {}})
  const state = crypto.randomUUID()
  await write(signingIn, {state, nonce, from: location.hash, at: Date.now()})
  location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
    client_id: clientId, redirect_uri: returnAddress(), response_type: 'id_token',
    scope: 'openid email', nonce, state, prompt: 'select_account'
  }))
}

// Returns null on an ordinary visit, otherwise whether the browser is now connected.
export async function finishSignIn() {
  const reply = new URLSearchParams(location.hash.slice(1))
  if (!reply.has('state') || !reply.has('id_token') && !reply.has('error')) return null
  const saved = await read(signingIn)
  await remove(signingIn)
  // The token must not stay in the address bar or in the browser history.
  history.replaceState(null, '', location.pathname + location.search + (saved?.from || ''))
  if (!saved || saved.state !== reply.get('state') || Date.now() - saved.at > 600000) {
    throw new Error('ההתחברות פגה. נסה שוב.')
  }
  if (reply.has('error')) throw new Error('ההתחברות עם Google בוטלה.')
  const result = await request('/v3/account/connect', {body: {
    idToken: reply.get('id_token'), nonce: saved.nonce, scope: 'browser', name: 'קידומן בדפדפן'
  }})
  if (result.kind !== 'browser' || !/^[a-f\d]{24}$/.test(result.channelId) || !result.deviceToken) {
    throw new Error('שרת הסנכרון דורש עדכון להתחברות עם Google.')
  }
  const previous = await connection()
  if (previous && previous.channel !== result.channelId) await keepProgress(previous.channel, result.channelId)
  await write(pairing, {channel: result.channelId, token: result.deviceToken, device: result.clientId,
    kind: result.kind, google: true, email: result.email || ''})
  return true
}

// Progress made under the earlier code connection is sent to the account; the newer record wins.
async function keepProgress(from, to) {
  for (const prefix of ['cloud:', 'pending:']) {
    const start = prefix + from + ':'
    for (const old of await keys(start, start + '\uffff')) {
      const row = await read(old)
      if (!row || !newer(row, await read(key(to, row)))) continue
      await write(key(to, row), row)
      await write('pending:' + to + ':' + id(row), row)
    }
  }
}

export async function pair(code) {
  let result
  try {
    result = await request('/v1/pair/claim', {body: {
      pairingCode: code, name: 'קידומן בדפדפן', target: 'phone', scope: 'browser'
    }})
  } catch (error) {
    if (error.status === 400) throw new Error('בדוק שהקוד נוצר במסך סנכרון הקריאה.')
    if (error.status === 404) throw new Error('הקוד לא נמצא או שכבר נוצל. צור קוד חדש במסך צימוד וסנכרון בקידומן.')
    throw error
  }
  if (!['reading','browser'].includes(result.kind) || !/^[a-f\d]{24}$/.test(result.channelId) || !result.deviceToken) {
    throw new Error('יש להזין קוד ייעודי לסנכרון קריאה.')
  }
  await write(pairing, {channel: result.channelId, token: result.deviceToken, device: result.clientId, kind: result.kind})
}

export async function browserTasks() {
  const current = await connection()
  if (current?.kind !== 'browser') return null
  const result = await request('/v1/browser-tasks/' + current.channel, {token:current.token})
  return result.tasks
}

export async function createReminder(reminder) {
  const current = await connection()
  if (current?.kind !== 'browser' || current.channel !== reminder.channel) return false
  await request('/v1/browser-tasks/' + current.channel + '/reminders',{
    token:current.token,body:{
      id:reminder.id,title:reminder.title,at:reminder.at,timeZone:reminder.timeZone
    }
  })
  return true
}

export async function completeTask(id, occurrenceKey, completed) {
  const current = await connection()
  if (current?.kind !== 'browser') throw new Error('כדי לסמן משימות, התחבר עם Google בהגדרות.')
  return request('/v1/browser-tasks/' + current.channel + '/' + encodeURIComponent(id) + '/completion', {
    token:current.token, body:{occurrenceKey, completed}
  })
}

export async function disconnect() {
  const current = await connection()
  if (current?.via === 'google') await request('/v3/account/logout', {token: current.token, body: {}}).catch(() => {})
  await remove(pairing)
}

function id(row) {
  return JSON.stringify([row.program, row.date, row.tab])
}

export function addressFor(entry, completion = false) {
  if (completion && entry.program) return {program: entry.program, date: entry.day, tab: 'study', kind: 'completion'}
  if (entry.type === 'personal') return {program: 'personal:' + entry.hash, date: '1970-01-01', tab: 'book'}
  if (entry.syncTab) return {program: entry.program, date: entry.day, tab: entry.syncTab}
  if (entry.rawSync && entry.program) return {program: entry.program, date: entry.day, tab: 'source'}
  return null
}

const key = (channel, row) => 'cloud:' + channel + ':' + id(row)
const studyKey = (channel, row) => 'study:' + channel + ':' + id(row)
const newer = (a, b) => !b || a.updatedAt > b.updatedAt ||
  (a.updatedAt === b.updatedAt && a.deviceId > b.deviceId)

export async function queue(address, offset, anchor = '') {
  const current = await connection()
  if (!current || !address) return
  const row = {...address, offset, anchor, deviceId: current.device, updatedAt: Date.now()}
  await write(key(current.channel, row), row)
  await write('pending:' + current.channel + ':' + id(row), row)
}

export async function remote(address) {
  const current = await connection()
  return current && address ? read(key(current.channel, address)) : null
}


export const studyId = id

export async function syncedPrograms() {
  const current = await connection()
  return current ? (await read('programs:' + current.channel))?.programs : undefined
}

export async function syncedStudies() {
  const current = await connection()
  if (!current) return []
  const prefix = 'study:' + current.channel + ':'
  const records = await Promise.all((await keys(prefix, prefix + '\uffff')).map(read))
  return Promise.all(records.filter(Boolean).map(async record => ({
    ...record, position: await read(key(current.channel, record))
  })))
}

async function runSync() {
  const current = await connection()
  if (!current) return false
  const {channel, token} = current
  const path = '/v1/reading/' + channel
  const prefix = 'pending:' + channel + ':'
  const pending = await keys(prefix, prefix + '\uffff')
  for (let start = 0; start < pending.length; start += 100) {
    const batch = pending.slice(start, start + 100)
    const rows = (await Promise.all(batch.map(read))).filter(Boolean)
    if (!rows.length) continue
    const body = {positions: rows.filter(row => !row.kind)}
    const completion = rows.filter(row => row.kind === 'completion')
    if (completion.length) body.handoff = completion
    const result = await request(path, {token, body})
    for (const row of rows) {
      if (row.kind && result.handoff !== true) throw new Error('שרת הסנכרון דורש עדכון לסימון סיום לימוד.')
      const pendingKey = prefix + id(row)
      const saved = await read(pendingKey)
      if (saved?.updatedAt === row.updatedAt && saved.offset === row.offset) await remove(pendingKey)
    }
  }
  let cursor = ''
  do {
    const query = new URLSearchParams({handoff: '1'})
    if (cursor) query.set('cursor', cursor)
    const page = await request(path + '?' + query, {token})
    for (const row of [...page.positions, ...(page.handoff || []).filter(row => row.kind === 'completion')]) {
      const positionKey = key(channel, row)
      if (newer(row, await read(positionKey))) await write(positionKey, row)
    }
    for (const row of page.handoff || []) {
      if (row.kind === 'study-programs') {
        const programsKey = 'programs:' + channel
        if (newer(row,await read(programsKey))) await write(programsKey,row)
        continue
      }
      if (row.kind !== 'study-reference') continue
      const referenceKey = studyKey(channel, row)
      const saved = await read(referenceKey)
      if (newer(row,saved) || (row.updatedAt===saved?.updatedAt && row.deviceId===saved.deviceId
        && ((!saved.previousRefs && row.previousRefs) || (!saved.recipe && row.recipe))))
        await write(referenceKey,row)
    }
    if (page.next && page.next === cursor) throw new Error('השרת החזיר דף סנכרון כפול.')
    cursor = page.next
  } while (cursor)
  return true
}

export function synchronize() {
  if (!active) active = runSync().finally(() => { active = null })
  return active
}
