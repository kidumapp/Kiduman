import {keys, read, remove, write} from './data.mjs?v=5'

const base = 'https://jewish-watch-sync.jewish-watch.workers.dev'
const pairing = 'reading-pairing'
let active

export const connection = () => read(pairing)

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
    const code = (await response.json().catch(() => ({}))).error
    const byCode = {
      GOOGLE_AUTH_NOT_CONFIGURED: 'הכניסה עם Google עדיין לא הוגדרה בשרת.',
      INVALID_GOOGLE_TOKEN: 'הכניסה עם Google לא אומתה. נסה שוב.',
      NONCE_EXPIRED: 'הכניסה עם Google פגה. נסה שוב.',
      CHANNEL_ALREADY_LINKED: 'החיבור הקיים בדפדפן שייך לחשבון Google אחר. נתק אותו קודם.',
      PAIRING_RATE_LIMITED: 'בוצעו יותר מדי ניסיונות. נסה שוב בעוד כמה דקות.'
    }
    const messages = {400: 'בדוק שהקוד נוצר במסך סנכרון הקריאה.', 401: 'החיבור פג. יש להתחבר מחדש.', 404: 'הקוד לא נמצא או שכבר נוצל. צור קוד חדש במסך צימוד וסנכרון בקידומן.', 429: 'בוצעו יותר מדי ניסיונות. נסה שוב בעוד כמה דקות.'}
    throw new Error(byCode[code] || messages[response.status] || 'שרת הסנכרון לא זמין כרגע.')
  }
  return response.json()
}

export async function pair(code) {
  const server = await request('/health')
  if (!server.browserPairing) throw new Error('שרת הסנכרון עדיין לא תומך בצימוד דפדפן. הקוד לא נוצל.')
  const result = await request('/v1/pair/claim', {body: {
    pairingCode: code, name: 'קידומן בדפדפן', target: 'phone', scope: 'browser'
  }})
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
  if (current?.kind !== 'browser') throw new Error('כדי לסמן משימות, יש לצמד מחדש עם קוד צימוד מהטלפון.')
  return request('/v1/browser-tasks/' + current.channel + '/' + encodeURIComponent(id) + '/completion', {
    token:current.token, body:{occurrenceKey, completed}
  })
}

export async function googleChallenge() {
  const result = await request('/v3/account/challenge', {body: {}})
  if (!result.nonce || !result.clientId) throw new Error('שרת הסנכרון עדיין לא מוכן לכניסה עם Google.')
  return result
}

export async function googleConnect(idToken, nonce) {
  const current = await connection()
  const body = {idToken, nonce, name: 'קידומן בדפדפן'}
  // A browser paired by code first keeps its reading/tasks: the server
  // merges that channel into the Google account channel.
  if (current?.channel && current?.token && current?.via !== 'google') {
    body.channelId = current.channel
  }
  const result = await request('/v3/account/connect', {
    token: body.channelId ? current.token : undefined, body
  })
  if (!/^[a-f\d]{24}$/.test(result.channelId || '') || !result.token) {
    throw new Error('הכניסה עם Google לא הושלמה. נסה שוב.')
  }
  const device = current?.device || [...crypto.getRandomValues(new Uint8Array(12))]
    .map(byte => byte.toString(16).padStart(2, '0')).join('')
  await write(pairing, {
    channel: result.channelId, token: result.token, device,
    kind: 'browser', via: 'google', email: result.email || ''
  })
  return result
}

export async function disconnect() {
  const current = await connection()
  if (current?.via === 'google' && current.token) {
    try { await request('/v3/account/logout', {token: current.token, body: {}}) } catch {}
  }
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
