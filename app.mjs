import {vilnaReference} from './vilna-ref.mjs?v=4'
import {rowOffset, studyRef} from './study-link.mjs?v=2'
import {bundledPrayer, displayPrayerRow, loadSiddurCalendar, prayerClock, prayerNames, siddurDay, weekdayPrayers} from './bundled-siddur.mjs?v=21'
import {accentedQuotes, prayerLinks, sectionCommentaries, sourcesForRow} from './siddur-sources.mjs?v=5'
import {readerIcon} from './reader-icons.mjs?v=5'
import {api, calendar, fingerprint, keys, localDate, read, remove, text, write} from './data.mjs?v=5'
import {addressFor, browserTasks, completeTask, connection, createReminder, disconnect, googleChallenge, googleConnect, pair, queue, remote, studyId, syncedPrograms, syncedStudies, synchronize} from './sync.mjs?v=9'

import {applyDesign, defaults, fonts, readFields, readingAddress, readingText, searchText, watchSystemTheme} from './reader-ui.mjs?v=8'

import {commentaries, onkelos, passageRefs, selectCommentaries, syncedComposition, torahReferences} from './reader-content.mjs?v=7'

const $ = selector => document.querySelector(selector)
const view = $('#view')
const home = $('#home')
const settings = $('#settings')
// Re-enable after the section mapping and commentary tabs are ready for release.
const prayerCommentaryEnabled = false
const preferences = {...defaults, ...await read('preferences').catch(() => null)}
preferences.theme = {light:'blue_cream', dark:'blue_night'}[preferences.theme] || preferences.theme
const readingSettings = $('#reading-settings')
const toolsDialog = $('#reader-tool-dialog')
for (const item of document.querySelectorAll('a[href="#siddur"]')) {
  item.classList.add('siddur-entry')
  item.prepend(readerIcon('source'))
}
const zone = () => preferences.region === 'Israel' ? 'Asia/Jerusalem' : Intl.DateTimeFormat().resolvedOptions().timeZone
const books = [
  ['בראשית', 'Genesis 1', 'תורה'], ['שמות', 'Exodus 1', 'תורה'], ['ויקרא', 'Leviticus 1', 'תורה'],
  ['במדבר', 'Numbers 1', 'תורה'], ['דברים', 'Deuteronomy 1', 'תורה'], ['תהילים', 'Psalms 1', 'כתובים'],
  ['יהושע', 'Joshua 1', 'נביאים'], ['משלי', 'Proverbs 1', 'כתובים'],
  ['פרקי אבות', 'Pirkei Avot 1', 'משנה'], ['משנה ברכות', 'Mishnah Berakhot 1', 'משנה'],
  ['ברכות', 'Berakhot 2a', 'תלמוד'], ['משנה תורה', 'Mishneh Torah, Foundations of the Torah 1', 'הלכה']
]
const nusach = [['אשכנז', 'Siddur Ashkenaz'], ['ספרד', 'Siddur Sefard'], ['עדות המזרח', 'Siddur Edot HaMizrach']]
const travelNusach = new Map(nusach.map(([,name],i)=>[name,['ashkenaz','sefard','mizrach'][i]]))
let revision = 0
let reader = null
let dailyDate = localDate(zone())
let selectedNusach = await read('nusach').catch(() => null) || nusach[0][1]
let syncTimer
let siteSync

function node(tag, value, properties = {}) {
  return Object.assign(document.createElement(tag), {textContent: value, ...properties})
}

function button(label, action, className = '') {
  const control = node('button', label, {type:'button', className})
  control.addEventListener('click', () => protect(action))
  return control
}

function link(label, href) {
  const item = node('a', label, {href})
  if (href.startsWith('https:')) Object.assign(item, {target:'_blank', rel:'noopener noreferrer'})
  return item
}

function vilnaLink(ref) {
  const url = new URL('./vilna.html', location.href)
  url.searchParams.set('ref', ref)
  return url.href
}

function status(message = '') {
  $('#notice').textContent = message
}

async function protect(work) {
  try { await work() } catch (error) {
    status(error instanceof TypeError || error.name === 'TimeoutError'
      ? 'אין חיבור למקור התוכן. ספרים שנשמרו זמינים בספרים שלי.'
      : error.message || 'הפעולה לא הושלמה.')
  }
}

function heading(title) {
  view.replaceChildren(node('h1', title, {id:'view-title', className:'heading', tabIndex:-1}))
}

function card(label, details, action) {
  const result = node('div', '', {className:'card'})
  const title = node('h2', '')
  title.append(button(label, action, 'link'))
  result.append(title, node('p', details, {className:'meta'}))
  return result
}

function openRef(ref) {
  location.hash = 'read/' + encodeURIComponent(ref)
}

function library() {
  heading('ספרייה')
  const search = node('form', '', {className:'controls inline', role:'search'})
  const input = node('input', '', {required:true, maxLength:180, placeholder:'למשל תהילים כג או בראשית א'})
  input.setAttribute('aria-label', 'מראה מקום')
  search.append(input, node('button', 'פתיחה', {className:'primary'}))
  search.onsubmit = event => {
    event.preventDefault()
    if (input.value.trim()) openRef(studyRef(input.value) || input.value.trim())
  }
  const grid = node('div', '', {className:'grid'})
  grid.append(...books.map(([label, ref, group]) => card(label, group, () => openRef(ref))))
  const share=node('details','',{className:'card'})
  share.append(node('summary','שיתוף לימוד בקבוצה'))
  const title=node('input','',{placeholder:'ישעיהו ו׳ פסוק ג׳',maxLength:300})
  const extra=node('input','',{type:'url',placeholder:'קישור לקבוצה או ל־Drive (רשות)',dir:'ltr'})
  const file=node('input','',{type:'file'})
  const output=node('div','')
  const preview=()=>{
    output.replaceChildren()
    const ref=studyRef(title.value)
    if (!ref) {
      output.append(node('p','אפשר להזין למשל ישעיהו ו׳ או ישעיהו ו׳ פסוק ג׳.'))
      return
    }
    const url=new URL('#read/'+encodeURIComponent(ref),location.href).href
    output.append(link('פתיחה בקידומן · '+ref,url))
    const more=extra.value.trim()
    if (more && (!extra.validity.valid || !/^https:\/\//i.test(more))) {
      output.append(node('p','יש להזין קישור HTTPS תקין.'))
      return
    }
    const message=[ref+' · לימוד בקידומן',url,more].filter(Boolean).join('\n')
    const box=node('textarea','',{readOnly:true,value:message,rows:4})
    box.setAttribute('aria-label','הודעה לשיתוף')
    output.append(node('br',''),box,node('br',''))
    if (navigator.share) output.append(button('שיתוף בהודעות',async()=>{
      try {await navigator.share({text:message})} catch(e) {if (e.name!=='AbortError') throw e}
    }))
    output.append(button('העתקת ההודעה',async()=>{
      box.select()
      await navigator.clipboard.writeText(message)
      status('ההודעה הועתקה')
    }))
  }
  title.oninput=extra.oninput=preview
  file.onchange=()=>{if(file.files.length){title.value=file.files[0].name;preview()}}
  for(const [name,field] of [['מראה מקום או שם קובץ',title],['בחירת קובץ לזיהוי השם בלבד',file],['קישור נוסף לשיתוף (רשות)',extra]]) {
    const label=node('label',name)
    label.append(node('br',''),field)
    share.append(label,node('br',''))
  }
  share.append(node('p','הקובץ נשאר במכשיר. מי שמקבל קישור ל־Drive צריך הרשאה לפתוח אותו.'),output)
  view.append(search,share,grid)

}

function dailyLink(program, day) {
  return '#daily/' + day + '/' + encodeURIComponent(program)
}

function calendarProgram(item) {
  return item.category === 'Mishnah' || ['Daily Mishnah', 'Mishnah Yomit'].includes(item.title?.en)
    ? 'Mishnah' : item.title?.en || item.category
}

function followingDay(day, delta = 1) {
  const date = new Date(day + 'T12:00:00Z')
  date.setUTCDate(date.getUTCDate() + delta)
  return date.toISOString().slice(0,10)
}

function studyDayLink(entry, day) {
  return entry.syncTab ? '#continue/' + encodeURIComponent(JSON.stringify([entry.program,day,entry.syncTab]))
    : dailyLink(entry.program,day)
}

function doneKey(entry,day) {
  return 'done:' + entry.program + ':' + day
}

async function studyDone(entry,day) {
  const [local, synced] = await Promise.all([read(doneKey(entry,day)), remote(addressFor({...entry,day},true))])
  return Number(synced?.updatedAt > (local?.updatedAt || 0) ? synced.offset : local?.offset) === 1
}

async function writeStudyDone(entry,day,done) {
  await write(doneKey(entry,day),{offset:Number(done),updatedAt:Date.now()})
  await queue(addressFor({...entry,day},true),Number(done))
  scheduleSync()
}

function studyDateCaption(day) {
  const date = new Date(day+'T12:00:00Z')
  const timeZone = 'UTC'
  const hebrew = new Intl.DateTimeFormat('he-IL-u-ca-hebrew',{timeZone,day:'numeric',month:'long'}).format(date)
  const today = localDate(zone())
  const delta = Math.round((date - new Date(today+'T12:00:00Z')) / 86400000)
  return [hebrew,date.getUTCDate()+'/'+(date.getUTCMonth()+1)+' · '+(delta===0?'היום':delta>0?'+'+delta:'−'+Math.abs(delta))]
}

function openStudyDate(state) {
  const {entry}=state
  const content=readerDialog('בחירת תאריך לימוד')
  const date=node('input','',{type:'date',value:entry.day,required:true})
  const done=node('input','',{type:'checkbox',disabled:true})
  const dateLabel=node('label','תאריך לימוד')
  const doneLabel=node('label','',{className:'check'})
  const save=button('שמור',async()=>{
    const day=date.value
    save.disabled=true
    try {
      if (done.checked!==initial) await writeStudyDone(entry,day,done.checked)
      toolsDialog.close()
      if (day!==entry.day) location.hash=studyDayLink(entry,day)
      else await refreshStudyHeader(state)
    } finally { save.disabled=false }
  },'primary')
  let initial=false, request=0
  const refresh=async()=>{
    const sequence=++request
    const day=date.value
    done.disabled=save.disabled=true
    if (!day) return
    const checked=await studyDone(entry,day)
    if (sequence!==request || !date.isConnected) return
    initial=done.checked=checked
    done.disabled=false
    save.disabled=false
  }
  date.onchange=()=>protect(refresh)
  dateLabel.append(date)
  doneLabel.append(done,'סימון לימוד ליום שנבחר')
  content.append(dateLabel,doneLabel,button('היום',()=>{
    date.value=localDate(zone())
    return refresh()
  }),save)
  return refresh()
}

async function refreshStudyHeader(state) {
  const {entry, dayButtons}=state
  if (!dayButtons) return
  const today=localDate(zone())
  const days=[followingDay(entry.day,-1),entry.day,followingDay(entry.day)]
  const [previous,current,next]=await Promise.all(days.map(day=>studyDone(entry,day)))
  for (const [index,control] of dayButtons.entries()) {
    const studied=[previous,next][index]
    const day=days[index*2]
    const label=(index?'יום הבא':'יום קודם')+' · '+(day>today?'תאריך עתידי':studied?'נלמד':'טרם נלמד')
    control.dataset.studyStatus=day>today?'future':studied?'done':'pending'
    control.setAttribute('aria-label',label)
    control.title=label
  }
  state.studyDone=current
  state.completion.textContent=current?'ביטול סימון סיום':'סיימתי'
  state.advance.textContent=current?'מעבר ליום הבא':'סיום ומעבר ליום הבא'
}

function readerHeaderHeight(value) {
  return Math.min(96,Math.max(-96,Math.round(Number(value)||0)))
}

function resizeReaderHeader(header,value) {
  const height=readerHeaderHeight(value)
  header.classList.toggle('toolbar-compact',height<0)
  header.style.setProperty('--reader-header-extra',Math.max(0,height)+'px')
  header.style.setProperty('--reader-header-row',Math.max(12,49+height)+'px')
}

function placeReaderHeader(state) {
  const bottom = preferences.readerHeaderBottom===true
  state.toolbar.classList.toggle('toolbar-bottom',bottom)
  if (bottom) view.append(state.toolbar)
  else view.prepend(state.toolbar)
  resizeReaderHeader(state.toolbar,preferences.readerHeaderExtra)
}

function headerResizeGrip(header) {
  const grip = node('button','',{type:'button',className:'reader-header-grip'})
  grip.setAttribute('aria-label','שינוי גובה הכותרות')
  let drag
  let suppressClick=false
  const save = value => {
    preferences.readerHeaderExtra=readerHeaderHeight(value)
    resizeReaderHeader(header,preferences.readerHeaderExtra)
    protect(()=>write('preferences',preferences))
  }
  const adjustment = event => (event.clientY-drag.y)*(preferences.readerHeaderBottom?-1:1)
  grip.addEventListener('pointerdown',event=>{
    if (drag || event.button!==0) return
    suppressClick=false
    drag={id:event.pointerId,y:event.clientY,size:readerHeaderHeight(preferences.readerHeaderExtra),moved:false}
    grip.setPointerCapture(event.pointerId)
  })
  grip.addEventListener('pointermove',event=>{
    if (drag?.id!==event.pointerId) return
    const delta=adjustment(event)
    drag.moved ||= Math.abs(delta)>=4
    if (drag.moved) resizeReaderHeader(header,drag.size+delta)
  })
  grip.addEventListener('pointerup',event=>{
    if (drag?.id!==event.pointerId) return
    suppressClick=drag.moved
    if (drag.moved) save(drag.size+adjustment(event))
    drag=undefined
  })
  grip.addEventListener('lostpointercapture',()=>{
    if (!drag) return
    resizeReaderHeader(header,drag.size)
    drag=undefined
  })
  grip.addEventListener('click',()=>{
    if (suppressClick) { suppressClick=false; return }
    save(readerHeaderHeight(preferences.readerHeaderExtra)<0?0:-36)
  })
  return grip
}

const readerHeaderPosition=selectOption('מיקום הכותרות',[['top','למעלה'],['bottom','למטה']],
  preferences.readerHeaderBottom?'bottom':'top',async value=>{
    preferences.readerHeaderBottom=value==='bottom'
    if (reader) placeReaderHeader(reader)
    await write('preferences',preferences)
  })
readingSettings.querySelector('#reading-settings-title').after(readerHeaderPosition)
for (const swatch of readingSettings.querySelectorAll('[data-reader-paper]')) swatch.onclick=()=>protect(async()=>{
  preferences.readingTheme=swatch.dataset.readerPaper
  if (swatch.dataset.paperColor) preferences.dayPaper=swatch.dataset.paperColor
  if (preferences.readingTheme==='night') preferences.nightPaper='#000000'
  await saveDesign('readingTheme')
})

function readerHeader(state) {
  const {entry}=state
  const header=node('header','',{className:'reader-toolbar'})
  const back=iconTool('back','חזרה',()=>{
    location.hash=entry.type==='daily' ? entry.syncTab?'#continue':'#daily/'+entry.day
      : entry.bundled?'#siddur/'+entry.edition
      : {prayer:'#siddur',personal:'#saved',library:'#library'}[entry.type] || '#home'
  })
  header.append(back)
  if (entry.type==='daily') {
    const [hebrew,civil]=studyDateCaption(entry.day)
    const date=button('',()=>openStudyDate(state),'reader-date')
    date.append(node('strong',hebrew),node('small',civil))
    date.setAttribute('aria-label','בחירת תאריך לימוד · '+hebrew+' · '+civil)
    state.dayButtons=[-1,1].map(delta=>iconTool(delta<0?'day-previous':'day-next',delta<0?'יום קודם':'יום הבא',()=>{
      location.hash=studyDayLink(entry,followingDay(entry.day,delta))
    },'reader-day'))
    header.append(state.dayButtons[0],date,state.dayButtons[1])
    state.fullscreenDate=button(hebrew+' · '+civil.split(' · ')[0],()=>openStudyDate(state),'reader-fullscreen-date')
    state.fullscreenDate.setAttribute('aria-label','בחירת תאריך לימוד · '+hebrew+' · '+civil)
  } else header.append(node('h1',entry.title,{className:'reader-title'}))
  if (state.vilnaRef) {
    const scan = link('צורת הדף', vilnaLink(state.vilnaRef))
    scan.className = 'reader-vilna'
    header.append(scan)
  }
  header.append(state.fullscreen,headerResizeGrip(header))
  return header
}

async function tasks(ticket, date = localDate(zone())) {
  heading('משימות')
  const tasks = await browserTasks()
  if (ticket !== revision) return
  if (!tasks) {
    view.append(node('p', 'כדי לסמן ביצוע, צמד את הדפדפן עם קוד ממסך צימוד וסנכרון בטלפון.'))
    view.append(button('צימוד וסנכרון', () => $('#prefs').click()))
    return
  }
  const label = node('label', 'תאריך ביצוע')
  const dateInput = node('input', '', {type:'date',value:date})
  dateInput.onchange = () => { if (dateInput.value) location.hash = 'tasks/' + dateInput.value }
  label.append(dateInput)
  view.append(label)
  const grid = node('div', '', {className:'grid'})
  for (const task of tasks) {
    if (task.kind === 'REMINDER') continue
    if (date < (task.date || task.startsOn || '')) continue
    const key = task.reset === 'NEVER' ? 'once' : date
    const completion = task.completions.find(record => record.occurrenceKey === key)
    let done = completion?.completed ?? (task.completed && (key === 'once' || task.completedOn === key))
    const control = button(done ? 'ביטול סימון ביצוע' : 'סימון ביצוע', async () => {
      control.disabled = true
      try {
        await completeTask(task.id, key, !done)
        done = !done
        control.textContent = done ? 'ביטול סימון ביצוע' : 'סימון ביצוע'
        status('סימון הביצוע נשמר.')
      } finally {
        control.disabled = false
      }
    })
    const item = node('div', '', {className:'card'})
    item.append(node('h2', task.title), control)
    grid.append(item)
  }
  if (!grid.childElementCount) view.append(node('p', 'אין משימות מסונכרנות לתאריך הזה.'))
  else view.append(grid)
}

const reminderPrefix = 'local-reminder:'
let reminderCheck
let reminderSync
let reminderListRequest = 0

async function localReminders() {
  const stored = await keys(reminderPrefix,reminderPrefix + '\uffff')
  return (await Promise.all(stored.map(read))).filter(Boolean)
}

function reminderDate(at) {
  return new Intl.DateTimeFormat('he-IL',{dateStyle:'short',timeStyle:'short'}).format(at)
}

async function checkReminders() {
  if (reminderCheck) return reminderCheck
  reminderCheck = (async () => {
    for (const item of await localReminders()) {
      if (item.delivered || item.at > Date.now()) continue
      await write(reminderPrefix + item.id,{...item,delivered:true})
      status('תזכורת · ' + item.title)
      if ('Notification' in window && Notification.permission === 'granted') {
        const registration = await navigator.serviceWorker?.getRegistration()
        await registration?.showNotification(item.title,{tag:item.id,icon:'./kiduman.png'}).catch(() => {})
      }
    }
  })().finally(() => { reminderCheck = null })
  return reminderCheck
}

async function reminders(ticket) {
  heading('תזכורות')
  const form = node('form','',{className:'controls inline'})
  const subject = node('input','',{required:true,maxLength:120,placeholder:'כותרת לתזכורת'})
  subject.setAttribute('aria-label','כותרת לתזכורת')
  const when = node('input','',{required:true,type:'datetime-local'})
  when.setAttribute('aria-label','תאריך ושעת תזכורת')
  const submit = node('button','הוסף תזכורת',{className:'primary',type:'submit'})
  form.append(subject,when,submit)
  view.append(form)
  form.onsubmit = event => {
    event.preventDefault()
    protect(async () => {
      const at = new Date(when.value).getTime()
      const title = subject.value.trim()
      if (!title || !Number.isFinite(at) || at <= Date.now() || at > Date.now() + 366 * 86400000)
        throw new Error('בחר כותרת וזמן עתידי בטווח של שנה.')
      const linked = await connection()
      const item = {id:'web-reminder:' + crypto.randomUUID(),kind:'REMINDER',title,at,
        timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone,channel:linked?.kind === 'browser' ? linked.channel : ''}
      submit.disabled = true
      try {
        await write(reminderPrefix + item.id,item)
        await show()
        status(item.channel ? 'התזכורת נשמרה וממתינה לסנכרון.' : 'התזכורת נשמרה בדפדפן.')
        if (item.channel) scheduleSync()
      } finally { submit.disabled = false }
    })
  }
  if ('Notification' in window && Notification.permission === 'default') view.append(button('הפעל התראות בדפדפן', async () => {
    if (await Notification.requestPermission() === 'granted') status('התראות הדפדפן הופעלו.')
  }))
  view.append(node('p','הדפדפן מציג תזכורות כשהאתר פתוח. תזכורות שסונכרנו לטלפון נשמרות גם באפליקציה.',{className:'meta'}))
  view.append(node('div','',{id:'reminder-list'}))
  await refreshReminders(ticket)
}

async function refreshReminders(ticket) {
  const container = $('#reminder-list')
  if (!container) return
  const request = ++reminderListRequest
  const [items, remote] = await Promise.all([
    localReminders(),
    browserTasks().then(tasks => ({tasks}), error => ({error}))
  ])
  if (ticket !== revision || request !== reminderListRequest || !container.isConnected) return
  const cloud = new Map((remote.tasks || []).filter(item => item.kind === 'REMINDER').map(item => [item.id,item]))
  const byId = new Map(items.map(item => [item.id,item]))
  for (const [id, item] of cloud) byId.set(id,item)
  const list = node('div','',{className:'grid'})
  for (const item of [...byId.values()].sort((a,b) => a.at - b.at)) {
    const card = node('div','',{className:'card'})
    card.append(node('h2',item.title),node('p',item.at ? reminderDate(item.at) : '',{className:'meta'}))
    if (cloud.has(item.id)) {
      const today = localDate(zone())
      const start = item.date || item.startsOn || ''
      const key = item.reset === 'NEVER' ? 'once' : start > today ? start : today
      const done = item.completions.find(record => record.occurrenceKey === key)?.completed ??
        (item.completed && (key === 'once' || item.completedOn === key))
      card.append(button(done ? 'ביטול ביצוע' : 'סימון ביצוע',async () => {
        await completeTask(item.id,key,!done)
        await refreshReminders(ticket)
      }))
    } else {
      card.append(button('הסר מהדפדפן',async () => {
        await remove(reminderPrefix + item.id)
        await refreshReminders(ticket)
      }))
    }
    list.append(card)
  }
  container.replaceChildren()
  if (remote.error) container.append(node('p',remote.error.message,{role:'status'}))
  else if (!remote.tasks) container.append(node('p','כדי לראות תזכורות מהאפליקציה, צמד את האתר עם קוד ממסך צימוד וסנכרון משימות בטלפון.'))
  if (list.childElementCount) container.append(list)
  else if (remote.tasks) container.append(node('p','אין תזכורות להצגה.'))
}

function syncBrowserReminders() {
  if (!reminderSync) reminderSync = uploadBrowserReminders().finally(() => { reminderSync = null })
  return reminderSync
}

async function uploadBrowserReminders() {
  const paired = await connection()
  if (paired?.kind !== 'browser') return
  for (const item of await localReminders()) {
    if ((item.channel && item.channel !== paired.channel) || item.synced || item.at <= Date.now()) continue
    const key = reminderPrefix + item.id
    const current = await read(key)
    if (!current) continue
    const pending = {...current,channel:paired.channel}
    if (!current.channel) await write(key,pending)
    if (await createReminder(pending)) {
      const latest = await read(key)
      if (latest) await write(key,{...latest,synced:true})
    }
  }
}

async function calendarStudy(program, day) {
  if (['aliyah','tehillim'].includes(program)) return
  const calendarId = {mishnah:'Mishnah', 'Mishnah Yomit':'Mishnah'}[program] || program
  const items = (await calendar(day, preferences.region, zone())).calendar_items
  return items.find(item => item.ref && calendarProgram(item) === calendarId)
}

const isStudySource = item => item.tab.split('|',1)[0] === 'source'

const hiddenCombinationsKey = 'hidden-combinations'
const combinationIdentity = tab => tab.split('|',1)[0]

async function syncedStudy(ticket, parameter) {
  heading('הלימודים שלי')
  const connected = await connection()
  if (ticket !== revision) return
  if (!connected) {
    view.append(node('p', 'כדי לראות את הלימודים מהטלפון, פתח הגדרות וצמד את הדפדפן.'))
    view.append(button('צימוד וסנכרון', () => $('#prefs').click()), link('קטלוג הלימוד היומי של ספריא','#daily'))
    return
  }
  const [allRecords, programs, hiddenIds] = await Promise.all([syncedStudies(),syncedPrograms(),read(hiddenCombinationsKey)])
  if (ticket !== revision) return
  const hidden = new Set(hiddenIds || [])
  const records = allRecords.filter(item=>!hidden.has(combinationIdentity(item.tab)))
  if (parameter) {
    const [program, day, tab] = JSON.parse(decodeURIComponent(parameter))
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error('תאריך הלימוד אינו תקין.')
    const siblings = records.filter(item => item.program === program && item.date === day)
    const source = siblings.find(item => item.tab === tab && isStudySource(item)) ||
      siblings.filter(isStudySource).sort((a,b)=>b.updatedAt-a.updatedAt)[0]
    const requested = siblings.find(item => item.tab === tab)
    let record = source || requested || siblings[0]
    if (!record) {
      const previous = records.find(item => item.program === program && item.tab === tab &&
        item.nextRefs?.length && followingDay(item.date) === day)
      if (previous) record = {program, date:day, tab, refs:previous.nextRefs}
      const next = records.find(item=>item.program===program && item.previousRefs?.length && followingDay(day)===item.date)
      if (!record && next) record={program,date:day,tab,refs:next.previousRefs}
    }
    if (!record) {
      const item = await calendarStudy(program,day)
      if (item) record = {program, date:day, tab:'source', refs:[item.ref], title:item.title?.he}
      if (ticket !== revision) return
      if (!record) {
        view.append(node('p', 'מראה המקום ליום ' + day + ' עדיין לא סונכרן מהטלפון.'))
        view.append(link('לכל הלימודים בתאריך הזה', '#daily/' + day), ' · ', link('חזרה ללימודים שלי', '#continue'))
        return
      }
    }
    status('טוען את קטע הלימוד…')
    const parts = await Promise.all(record.refs.map(text))
    const entry = {
      ...parts[0], rows: parts.flatMap(part => part.rows),
      title:source?.title || programs?.find(item=>item.id===program)?.name || parts[0].title,
      type:'daily', program, day, syncTab:source?.tab || 'source', sourceRefs:record.refs,
      ref:record.refs.join(' / '), region:preferences.region
    }
    const yesterday = followingDay(day,-1)
    entry.previousRefs = source?.previousRefs || records.find(item=>item.program===program &&
      item.date===yesterday && isStudySource(item))?.refs ||
      records.find(item=>item.program===program && item.date===yesterday)?.refs
    entry.phoneTabs = [...(source?.recipe?.components || []),...siblings
      .filter(item=>item.recipe?.layout==='commentary').flatMap(item=>item.recipe.components)]
    const combinations = siblings.filter(item=>item.recipe && !['source','commentary'].includes(item.recipe.layout))
      .sort((a,b)=>Number(b===requested)-Number(a===requested) || b.updatedAt-a.updatedAt)
    const editions = new Set()
    entry.syncedRecipes = combinations.filter(item=>{
      const id = item.tab.split('|',1)[0]
      if (editions.has(id)) return false
      editions.add(id)
      return true
    }).map(item=>[item.tab,{...item.recipe,title:item.title}])
    let failure
    if (requested?.recipe && requested.recipe.layout!=='source') {
      try {
        entry.syncedMode = await syncedComposition(requested.recipe,record.refs,entry.rows)
        entry.openingTab = requested.recipe.layout==='commentary'
          ? 'comment:'+requested.recipe.components[0].id : requested.tab
      }
      catch (error) { failure = error.message || 'טעינת הפירוש המסונכרן נכשלה.' }
    }
    if (ticket !== revision) return
    await renderReader(entry, ticket)
    if (failure && ticket === revision) status(failure)
    return
  }
  view.append(button('סנכרון עם הטלפון', async () => {
    const linked = await synchronize()
    if (linked) await show()
  }), ' · ', link('קטלוג הלימוד היומי של ספריא','#daily'))
  const latest = new Map()
  const pinned = programs && new Set(programs.map(program => program.id))
  records.sort((a,b) => (b.position?.updatedAt ?? b.updatedAt) - (a.position?.updatedAt ?? a.updatedAt))
  for (const record of records) {
    if (pinned && !pinned.has(record.program)) continue
    if (!latest.has(record.program)) latest.set(record.program, record)
  }
  if (!latest.size && !programs?.length) {
    view.append(node('p', 'הלימודים יופיעו כאן אחרי שגרסת קידומן המעודכנת בטלפון תשלח אותם. בטלפון פתח צימוד וסנכרון, לחץ על סנכרון עכשיו ואז לחץ כאן על סנכרון עם הטלפון.'))
    return
  }
  const grid = node('div', '', {className:'grid'})
  const seenPrograms = new Set()
  for (const record of latest.values()) {
    seenPrograms.add(record.program)
    const source = records.find(item=>item.program===record.program && item.date===record.date && isStudySource(item))
    const label = source?.title || programs?.find(item=>item.id===record.program)?.name ||
      (isStudySource(record) ? record.title : record.refs[0])
    grid.append(card(label || record.refs[0], record.date + ' · ' + record.refs.join(' · '),
      () => { location.hash = 'continue/' + encodeURIComponent(studyId(record)) }))
  }
  for (const program of programs || []) {
    if (seenPrograms.has(program.id)) continue
    const day = localDate(zone())
    const id = JSON.stringify([program.id,day,'source'])
    grid.append(card(program.name,day,() => { location.hash = 'continue/' + encodeURIComponent(id) }))
  }
  view.append(grid)
}

async function daily(ticket, date, program) {
  dailyDate = date || dailyDate
  heading('קטלוג הלימוד היומי של ספריא')
  const dateLabel = node('label', 'תאריך לימוד')
  const dateInput = node('input', '', {type:'date', value:dailyDate})
  dateLabel.append(dateInput)
  const controls = node('div', '', {className:'controls inline'})
  controls.append(dateLabel, button('היום', () => {
    dailyDate = localDate(zone())
    location.hash === '#daily' ? show() : location.hash = 'daily'
  }))
  dateInput.onchange = () => {
    if (!dateInput.value) return
    dailyDate = dateInput.value
    location.hash === '#daily' ? protect(show) : location.hash = 'daily'
  }
  view.append(controls)
  status('טוען לוח לימוד…')
  const data = await calendar(dailyDate, preferences.region, zone())
  if (ticket !== revision) return
  status()
  const items = data.calendar_items.filter(item => item.ref && calendarProgram(item))
  if (program) {
    const item = items.find(entry => calendarProgram(entry) === program)
    if (!item) throw new Error('המסלול הזה אינו זמין בתאריך שנבחר.')
    const entry = {ref:item.ref, type:'daily', program, day:dailyDate, region:preferences.region,
      rawSync: !['Parashat Hashavua', 'Haftarah'].includes(program)}
    const passage = await read('saved:' + entryId(entry)) || await text(item.ref)
    if (ticket !== revision) return
    await renderReader({...passage, ...entry}, ticket)
    return
  }
  const grid = node('div', '', {className:'grid'})
  grid.append(...items.map(item => {
    const study = card(item.title?.he || item.category, item.displayValue?.he || item.heRef || item.ref,
      () => { location.hash = dailyLink(calendarProgram(item), dailyDate) })
    if (vilnaReference(item.ref)) study.append(link('צורת הדף', vilnaLink(item.ref)))
    return study
  }))
  view.append(grid)
}

const siddurOptions = {publicPrayer:false, meal:'regular', purim:0, notes:true, accents:true, headings:true, ...await read('siddur-options')}
let siddurLocation = await read('siddur-location')
let prayerExpanded = new Set(['Beit Yaakov'])

function selectOption(label, options, value, update) {
  const field = node('label',label)
  const select = node('select','',{'value':''})
  for (const [option,caption] of options) select.append(node('option',caption,{value:String(option)}))
  select.value=String(value)
  select.onchange=()=>protect(()=>update(select.value))
  field.append(select)
  return field
}

function prayerHref(prayer, edition) {
  return '#prayer/'+new URLSearchParams({service:prayer,nusach:edition})
}

async function setSiddurOption(key,value,apply) {
  siddurOptions[key]=value
  await write('siddur-options',siddurOptions)
  await apply()
}

function siddurControls(edition, clock, refresh, prayer, state, purimDate) {
  const controls = node('div','',{className:'controls inline'})
  controls.append(
    selectOption('נוסח',nusach.map(([caption,name])=>[travelNusach.get(name),caption]),edition,async value=>{
      selectedNusach=nusach.find(([,name])=>travelNusach.get(name)===value)[1]
      await write('nusach',selectedNusach)
      prayerExpanded = new Set(['Beit Yaakov'])
      history.replaceState(null,'',prayer ? prayerHref(prayer,value) : '#siddur')
      if (state) toolsDialog.close()
      await show()
    }),
    selectOption('מנהג לפי אזור',[['Israel','ארץ ישראל'],['diaspora','חוץ לארץ']],preferences.region,async value=>{
      preferences.region=value
      await write('preferences',preferences)
      await refresh()
    }),
    selectOption(prayer==='birkatHamazon'?'זימון':'אופן התפילה',
      prayer==='birkatHamazon'?[[0,'בלי זימון'],[1,'עם זימון']]:[[0,'יחיד'],[1,'ציבור']],Number(siddurOptions.publicPrayer),
      value=>{
        prayerExpanded.delete('zimun')
        return setSiddurOption('publicPrayer',value==='1',refresh)
      })
  )
  if (prayer==='birkatHamazon') controls.append(selectOption('סוג הסעודה',
    [['regular','רגילה'],['wedding','שבע ברכות'],['brit','ברית מילה']],siddurOptions.meal,
    value=>setSiddurOption('meal',value,refresh)))
  if (purimDate) controls.append(selectOption('קריאת המגילה',
    [[0,'לפי בחירה בפורים'],[14,'י״ד באדר'],[15,'ט״ו באדר']],siddurOptions.purim,
    value=>setSiddurOption('purim',Number(value),refresh)))
  if (!prayer) {
    const locate = button('התאמת זמני תפילה למיקום שלי',()=>{
      if (!navigator.geolocation) throw new Error('הדפדפן אינו מאפשר גישה למיקום.')
      const report=controls.querySelector('[role=status]')
      report.textContent='ממתין לאישור מיקום…'
      navigator.geolocation.getCurrentPosition(({coords})=>protect(async()=>{
        siddurLocation={lat:coords.latitude,lon:coords.longitude}
        await write('siddur-location',siddurLocation)
        await refresh()
      }),()=>{report.textContent='המיקום לא התקבל. אפשר להמשיך לקרוא לפי ברירת המחדל.'},{timeout:10000})
    })
    controls.append(locate,node('p',clock.approximate?'מעבר היום משוער. אפשר להתאים אותו למיקום.':'',{className:'meta',role:'status'}))
  }
  return controls
}

async function siddur(ticket, nusachKey) {
  const edition = [...travelNusach.values()].includes(nusachKey) ? nusachKey : travelNusach.get(selectedNusach) || 'ashkenaz'
  const clock = prayerClock(preferences.region,siddurLocation)
  const table = await loadSiddurCalendar()
  if (ticket!==revision) return
  const day = siddurDay(table,clock.day,preferences.region==='Israel','shacharit',siddurOptions.purim,clock.motzaei)
  heading('סידור')
  $('#view-title').prepend(readerIcon('source'))
  const label = new Intl.DateTimeFormat('he-IL-u-ca-hebrew',{dateStyle:'full',timeZone:'UTC'})
  view.append(node('p',label.format(new Date(clock.day*86400000)),{className:'meta'}),
    siddurControls(edition,clock,show,undefined,undefined,day.purimDate))
  const prayers = Object.keys(prayerNames).slice(4)
  if (day.closed) view.append(node('p','הסידור מיועד לתפילות חול. כעת שבת או יום טוב.',{className:'meta'}))
  else {
    prayers.unshift(...[0,1,2].map(offset=>weekdayPrayers[(clock.suggested+offset)%3]),...(day.musaf?['musaf']:[]))
  }
  const list=node('div','',{className:'grid siddur-prayers'})
  for (const prayer of prayers) {
    if (prayer==='havdalah' && (day.closed || !clock.motzaei)) continue
    const item=link(prayerNames[prayer],prayerHref(prayer,edition))
    item.className='card'
    item.prepend(readerIcon(prayer==='travelPrayer'?'source':'prayer'))
    list.append(item)
  }
  view.append(list)
}

async function openBundledPrayer(prayer, edition, ticket) {
  if (!Object.hasOwn(prayerNames,prayer) || ![...travelNusach.values()].includes(edition)) throw new Error('התפילה או הנוסח אינם זמינים.')
  const clock=prayerClock(preferences.region,siddurLocation)
  const table=await loadSiddurCalendar()
  if (ticket!==revision) return
  const israel=preferences.region==='Israel'
  const service=prayer==='musaf'?'shacharit':prayer
  let date=clock.day
  let day=siddurDay(table,date,israel,service,siddurOptions.purim,clock.motzaei)
  if (prayer==='arvit' && clock.earlyArvit && !day.closed) {
    day=siddurDay(table,++date,israel,service,siddurOptions.purim,clock.motzaei)
  }
  const dated=weekdayPrayers.includes(prayer) || prayer==='musaf'
  if (dated && day.closed || prayer==='musaf' && !day.musaf || prayer==='havdalah' && (!clock.motzaei || day.closed)) {
    heading(prayerNames[prayer])
    status('התפילה הזאת אינה מופיעה בסידור להיום.')
    view.append(link('בחירת תפילה','#siddur/'+edition))
    return
  }
  if (dated && day.needsPurimChoice) {
    heading(prayerNames[prayer])
    status('בחר את יום קריאת המגילה כדי להציג את התפילה המתאימה.')
    view.append(selectOption('קריאת המגילה',[[0,'בחירה'],[14,'י״ד באדר'],[15,'ט״ו באדר']],0,
      value=>setSiddurOption('purim',Number(value),show)))
    return
  }
  status('טוען תפילה…')
  const entry = await bundledPrayer(edition,prayer,day,{...siddurOptions,expanded:prayerExpanded})
  const editionName=nusach.find(([,name])=>travelNusach.get(name)===edition)[0]
  await renderReader({...entry,type:'prayer',title:prayerNames[prayer]+' · '+editionName,
    ref:edition+':'+prayer, prayer, edition, prayerDay:day, bundled:true,
    region:preferences.region, day:date},ticket)
}

async function reloadPrayer(state) {
  const offset=currentOffset(state)
  if (toolsDialog.open) toolsDialog.close()
  await pin(state,offset)
  await show()
}

async function togglePrayerSection(state,key,anchor) {
  if (prayerExpanded.has(key)) prayerExpanded.delete(key)
  else prayerExpanded.add(key)
  const entry=await bundledPrayer(state.entry.edition,state.entry.prayer,state.entry.prayerDay,
    {...siddurOptions,expanded:prayerExpanded})
  if (reader!==state) return
  stopSpeech()
  state.rows=entry.rows.map(row=>({...row,offset:row.stable+1}))
  state.raw=state.rows.map(row=>row.text).join('\n')
  state.entry.hasAccents=entry.hasAccents
  state.pager.container.hidden=state.rows.length<=80
  jumpTo(state,anchor)
  refreshReadingRail(state)
}

function appendPrayerContents(state,content) {
  for (const row of state.rows.filter(item=>item.contentsTitle || item.heading && item.showInContents!==false && !item.toggle?.startsWith('repetition:')))
    content.append(button(row.contentsTitle || row.text,()=>{
      toolsDialog.close()
      if (!siddurOptions.headings && row.toggle && !(row.open ?? prayerExpanded.has(row.toggle)))
        return togglePrayerSection(state,row.toggle,row.offset)
      jumpTo(state,row.offset)
    },'siddur-toc'))
}

async function saved(ticket) {
  heading('הספרים שלי')
  const tools = node('div', '', {className:'controls inline'})
  const fileInput = node('input', '', {type:'file', accept:'.txt,text/plain', hidden:true})
  fileInput.onchange = () => protect(async () => {
    const file = fileInput.files?.[0]
    if (!file) return
    if (file.size > 4 * 1024 * 1024) throw new Error('בחר קובץ טקסט בנפח של עד 4 מגה־בייט.')
    const value = await file.text()
    if (!value.trim()) throw new Error('קובץ הטקסט ריק.')
    const hash = await fingerprint(value)
    await write('personal:' + hash, {hash, type:'personal', title:file.name.replace(/\.txt$/i, ''), text:value})
    location.hash = 'personal/' + hash
  })
  tools.append(button('פתיחת קובץ טקסט', () => fileInput.click()), fileInput)
  view.append(tools)
  const savedKeys = (await keys('saved:', 'saved:\uffff')).concat(await keys('personal:', 'personal:\uffff'))
  const records = await Promise.all(savedKeys.map(read))
  if (ticket !== revision) return
  if (!records.length) {
    view.append(node('p', 'ספרים וקטעים ששמרת לקריאה בלי אינטרנט יופיעו כאן.', {className:'empty'}))
    return
  }
  const grid = node('div', '', {className:'grid'})
  records.forEach((entry, i) => {
    if (!entry) return
    const type = entry.type === 'personal' ? 'קובץ אישי' : entry.type === 'daily' ? 'לימוד יומי' : entry.type === 'prayer' ? 'סידור' : 'ספרייה'
    const item = card(entry.title, type, () => {
      location.hash = entry.type === 'personal' ? 'personal/' + entry.hash : 'saved/' + encodeURIComponent(savedKeys[i])
    })
    item.append(button('הסרה מהרשימה', async () => {
      if (!confirm('להסיר את הטקסט מהספרים שלי?')) return
      await remove(savedKeys[i])
      await show()
    }))
    grid.append(item)
  })
  view.append(grid)
}

function entryId(entry) {
  if (entry.type === 'personal') return 'personal:' + entry.hash
  const key = [entry.type, entry.program, entry.day, entry.region, entry.ref]
  if (entry.syncTab) key.push(entry.syncTab)
  return JSON.stringify(key)
}

function anchorOffset(raw, record) {
  if (!record) return null
  if (!record.anchor) return record.offset < raw.length ? record.offset : null
  const anchor = record.anchor.replace(/[\u0591-\u05c7]/g, '').trim().split(/\s+/)
  if (!anchor.some(Boolean)) return null
  const expression = anchor.map(word => Array.from(word, char =>
    char.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[\u0591-\u05c7]*'
  ).join('')).join('\\s+')
  const scope = Math.max(0, record.offset - 2000)
  const matches = raw.slice(scope, record.offset + 2000).matchAll(new RegExp(expression, 'g'))
  let closest = null
  for (const match of matches) {
    const offset = scope + match.index
    if (closest === null || Math.abs(offset - record.offset) < Math.abs(closest - record.offset)) closest = offset
  }
  return closest
}

async function renderReader(entry, ticket) {
  if (ticket !== revision) return
  status()
  let length = 0
  let raw = ''
  const personal = entry.type === 'personal'
  const lines = personal ? entry.text.split('\n').map(line => ({text:line})) : entry.rows
  const rows = lines.map(line => {
    const prefix = line.address ? line.address + '  ' : ''
    const row = {...line, offset:entry.bundled ? line.stable+1 : length}
    raw += prefix + line.text + '\n'
    length = raw.length
    return row
  })
  if (personal) raw = entry.text
  else raw = raw.trim()

  const actions = node('div', '', {className:'reader-actions'})
  const readerPanel = node('div', '', {className:'reader'})
  const article = node('article', '')
  const id = entryId(entry)
  const key = 'progress:' + id
  const local = await read(key)
  const openingSyncTab = entry.openingTab?.startsWith('comment:')
    ? 'commentary:'+entry.openingTab.slice(8) : entry.openingTab || entry.syncTab
  const synced = await remote(addressFor({...entry,syncTab:openingSyncTab}))
  if (ticket !== revision) return
  const available = !personal ? await read('saved:' + id) : null
  if (ticket !== revision) return
  const mark = synced?.updatedAt > (local?.updatedAt || 0)
    ? anchorOffset(raw, synced) ?? (entry.syncTab && synced.offset < raw.length ? synced.offset : local?.offset ?? 0) : local?.offset || 0
  const state = {entry, article, rows, raw, key, mark, positionChanges:[], viewed:false, page:0,
    refs:entry.bundled ? [] : passageRefs(entry),mode:entry.syncedMode?.mode || 'source',extras:entry.syncedMode?.extras || new Map(),
    sourceStyle:entry.syncedMode?.sourceStyle,
    recipes:new Map(entry.syncedRecipes), edits:{}, layout:readerPanel,
    activeTab:entry.openingTab || 'source',
    phoneTabs:entry.phoneTabs || [], selectedCommentaries:[], tabsKey:'reader-tabs:' + id,
    bookmarkKey:'bookmarks:' + id, bookmarks:await read('bookmarks:' + id) || [],
    modeKey:'reading-mode:' + id}
  if (ticket !== revision) return
  if (entry.type === 'daily' || entry.type === 'library') {
    state.vilnaRef = [entry.ref, ...state.refs].find(vilnaReference)
  }
  reader = state
  document.body.classList.add('reading-view')
  if (!personal && !entry.bundled) {
    const saveButton = button(available ? 'נשמר לקריאה בלי אינטרנט' : 'שמירה לקריאה בלי אינטרנט', async () => {
      await write('saved:' + id, entry)
      saveButton.disabled = true
      saveButton.textContent = 'נשמר לקריאה בלי אינטרנט'
      status('הטקסט זמין עכשיו בספרים שלי.')
    })
    saveButton.disabled = Boolean(available)
    actions.append(saveButton)
  }

  if (entry.type==='daily') {
    const setDone=async next=>{
      await writeStudyDone(entry,entry.day,next)
      await refreshStudyHeader(state)
    }
    state.completion=button('סיימתי',async()=>{
      state.completion.disabled=true
      try { await setDone(!state.studyDone) } finally { state.completion.disabled=false }
    })
    state.advance=button('סיום ומעבר ליום הבא',async()=>{
      state.advance.disabled=true
      try {
        if (!state.studyDone) await setDone(true)
        location.hash=studyDayLink(entry,followingDay(entry.day))
      } finally { state.advance.disabled=false }
    },'primary')
    actions.append(state.completion,state.advance)
  }
  const top = node('div', '', {className:'inline'})
  if (!entry.bundled && entry.type === 'prayer') top.append(link('תוכן עניינים', '#siddur'))
  if (entry.type === 'library' && entry.prev) top.append(button('הקטע הקודם', () => openRef(entry.prev)))
  if (entry.type === 'library' && entry.next) top.append(button('הקטע הבא', () => openRef(entry.next)))
  if (top.childElementCount) actions.prepend(top)
  readerPanel.append(article)
  state.progress = node('progress', '', {max:100, value:0})
  state.progress.setAttribute('aria-label', 'התקדמות בקריאה')
  state.progress.className='reader-progress'
  readingTools(state)
  state.toolbar=readerHeader(state)
  if (entry.type==='daily') {
    state.completion.disabled=state.advance.disabled=true
    protect(async()=>{
      await refreshStudyHeader(state)
      state.completion.disabled=state.advance.disabled=false
    })
  }
  const pages = node('div', '', {className:'reader-actions'})
  const previous = button('עמוד קודם', async () => { await pin(state, state.rows[(state.page - 1) * 80].offset); jumpTo(state, state.mark) })
  const next = button('עמוד הבא', async () => { await pin(state, state.rows[(state.page + 1) * 80].offset); jumpTo(state, state.mark) })
  state.pager = {previous, next, container:pages}
  pages.append(previous, next)
  pages.hidden = rows.length <= 80
  state.tabs = node('div','',{className:'comment-tabs'})
  state.tabs.setAttribute('role','group')
  state.tabs.setAttribute('aria-label','מקור ופירושים')
  state.region = node('div','',{className:'reader-region'})
  state.region.dataset.toolsSide = preferences.toolsSide
  state.region.append(state.rail,readerPanel)
  view.replaceChildren(state.toolbar)
  if (entry.type==='daily') view.append(node('h1',entry.title,{className:'daily-reader-title'}))
  view.append(actions,state.tabs,state.region,pages,state.progress)
  if (state.fullscreenDate) view.append(state.fullscreenDate)
  placeReaderHeader(state)
  if (entry.type==='daily' || entry.prayer==='bedtimeShema') state.progress.classList.add('show-in-fullscreen')
  if (entry.type==='daily') readerPanel.prepend(button('הצג סוף הלימוד הקודם',() => showPreviousStudy(state),'previous-study'))
  renderArrows(state)
  if (entry.type === 'library' && entry.next) view.append(button('הקטע הבא', () => openRef(entry.next)))
  if (entry.version) {
    const attribution = node('p', entry.version + (entry.license ? ' · ' + entry.license : '') + ' · ', {className:'meta'})
    attribution.append(link('ספריא', 'https://www.sefaria.org/' + encodeURIComponent(entry.sourceRef || entry.ref)))
    if (entry.torahSource) {
      const [credit, source, license] = entry.torahSource.split('\n')
      attribution.append(' · ',link(credit,source),' · ',link('CC BY-SA 4.0',license))
    }
    if (entry.selichotSources) {
      for (const source of entry.selichotSources) attribution.append(' · ',link('מקור סדר הסליחות',source))
      attribution.append(' · ',link('CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/'))
    }
    if (entry.seasonalSources) {
      for (const [label,url] of entry.seasonalSources) attribution.append(' · ',link(label,url))
      attribution.append(' · ',link('CC BY-SA 4.0','https://creativecommons.org/licenses/by-sa/4.0/'))
    }
    view.append(attribution)
  }
  state.article.dataset.readingMode = state.mode
  renderPage(state, rowOffset(rows, mark))
  const [mode,savedTabs,prayerTabs] = entry.type === 'prayer' && !prayerCommentaryEnabled
    ? []
    : await Promise.all([read(state.modeKey),read(state.tabsKey),entry.bundled ? read(state.tabsKey+':prayer') : null])
  if (ticket !== revision || reader !== state) return
  if (savedTabs) {
    state.recipe = savedTabs.recipe
    state.edits = savedTabs.edits || {}
    for (const [tab,recipe] of state.recipes) state.recipes.set(tab,state.edits[tab] || recipe)
    state.selectedCommentaries = savedTabs.selected || []
    if (savedTabs.overrideSelection) { state.phoneTabs=[];state.overrideSelection=true }
  } else if (mode?.commentaries) state.selectedCommentaries = mode.commentaries
  state.prayerCommentaryTabs=prayerTabs || []
  const savedTab=mode?.activeTab || (mode?.mode==='combined'?'combined':'source')
  const knownTab=savedTab==='source'
    || (savedTab==='all-commentaries' && state.selectedCommentaries.length > 0)
    || state.selectedCommentaries.some(name=>savedTab==='selected:'+name)
    || [...(state.recipe?.components || []),...state.phoneTabs].some(part=>savedTab==='comment:'+part.id)
    || state.recipes.has(savedTab)
    || (savedTab==='prayer:combined' && state.prayerCommentaryTabs.length>1)
    || state.prayerCommentaryTabs.some(item=>savedTab==='prayer:'+item.ref)
    || (savedTab==='combined' && Boolean(state.recipe))
  if (mode && knownTab && !state.viewed) {
    state.mode = mode.mode
    state.extras = new Map(mode.extras)
    state.activeTab = savedTab
    state.sourceStyle = mode.sourceStyle
    state.article.dataset.readingMode = mode.mode
    renderPage(state,rowOffset(rows,mark))
  }
  refreshCommentTabs(state)
  if (mark && !state.viewed) requestAnimationFrame(() => { if (reader === state) jumpTo(state, mark) })
}

function displayReadingText(value,style) {
  return readingText(value,style?.stripNiqqud ? 'plain' : preferences.vocalization)
}

function applyComponentStyle(element,style) {
  if (!style) return
  const color = value => '#' + (value & 0xffffff).toString(16).padStart(6,'0')
  if (style.color) element.style.color = color(style.color)
  if (style.background) element.style.backgroundColor = color(style.background)
  else if (style.backgroundStep)
    element.style.backgroundColor = `color-mix(in srgb,var(--reader-paper),${style.backgroundStep>0?'white':'black'} ${Math.abs(style.backgroundStep)*12}%)`
  if (style.bold) element.style.fontWeight = 'bold'
  if (style.italic) element.style.fontStyle = 'italic'
  if (style.scale) element.style.fontSize = style.scale + 'em'
}

function renderPage(state, target) {
  state.page = Math.floor(target / 80)
  const start = state.page * 80
  state.article.replaceChildren()
  let pendingSiddurBreak = false
  state.rows.slice(start, start + 80).forEach(row => {
    const paragraph = node('p', '')
    paragraph.dataset.offset = row.offset
    const labels=state.bookmarks.filter(item=>item.offset===row.offset).map(item=>item.name)
    const showPersonal=()=>{
      if (!labels.length) return
      const personal=node('small','✎ '+labels.join('\n✎ '))
      personal.style.display='block'
      personal.style.whiteSpace='pre-wrap'
      personal.style.overflowWrap='anywhere'
      personal.style.fontSize='.88em'
      paragraph.append(personal)
    }
    if (state.entry.bundled && row.heading) {
      const text=node('strong',row.text)
      paragraph.className='siddur-heading'
      paragraph.hidden=!siddurOptions.headings && !['Beit Yaakov','zimun'].includes(row.toggle)
      pendingSiddurBreak=paragraph.hidden
      if (row.toggle) {
        const expanded=row.open ?? prayerExpanded.has(row.toggle)
        const toggle=button(row.text+' '+(expanded?'▴':'▾'),()=>togglePrayerSection(state,row.toggle,row.offset))
        toggle.setAttribute('aria-expanded',String(expanded))
        paragraph.append(toggle)
      } else paragraph.append(text)
      showPersonal()
      state.article.append(paragraph)
      return
    }
    if (row.note) {
      paragraph.className='siddur-rubric'
      paragraph.hidden=!siddurOptions.notes
    } else if (row.rain) paragraph.className='siddur-rain'
    if (row.subheading && siddurOptions.headings) {
      const title=node('strong',row.subheading,{className:'siddur-heading'})
      title.style.display='block'
      paragraph.append(title)
    }
    const prayerSource = prayerCommentaryEnabled && state.entry.type==='prayer' && (row.sourceRef || row.linkedSources?.length)
    const address = readingAddress(row.address, preferences.addressStyle)
    if (address) {
      const marker = row.sourceRef && state.refs.length
        ? button(address,() => passageCommentaries(state,row.offset),'address')
        : node('bdi',address,{className:'address'})
      if (marker.tagName==='BUTTON') marker.setAttribute('aria-label','פירושים · '+address)
      paragraph.append(marker,document.createTextNode(' '))
    }
    if (prayerSource) {
      const citation = iconTool('passage','מקורות ופירושים '+(address || row.address || ''),()=>siddurSources(state,row),'siddur-citation')
      paragraph.append(citation)
    }
    if (state.entry.bundled) {
      paragraph.classList.add('siddur-body')
      if (!paragraph.hidden) {
        if (pendingSiddurBreak || row.paragraphStart || row.subheading && !siddurOptions.headings) paragraph.classList.add('siddur-paragraph-start')
        pendingSiddurBreak=false
      }
    }
    const visibleText = state.entry.bundled ? displayPrayerRow(row,siddurOptions.accents) : state.siddurAccents?.get(row.offset) || row.text
    if (row.offset === state.mark) paragraph.classList.add('last-position')
    if (labels.length) paragraph.classList.add('bookmarked')
    const extras = state.extras.get(start + state.article.childElementCount) || []
    const source = value => {
      const presented = (state.siddurAccents?.has(row.offset) || state.entry.bundled && siddurOptions.accents) && preferences.vocalization==='vowels' && !state.sourceStyle?.stripNiqqud
        ? value : displayReadingText(value,state.sourceStyle)
      const span = node('span',presented,{className:'reader-source'})
      if (row.noteRanges?.length) {
        let start=0
        span.replaceChildren()
        for (const [from,to] of row.noteRanges) {
          if (from<start || to>row.text.length) continue
          const textPart=(a,b)=>displayReadingText(displayPrayerRow({text:row.text.slice(a,b),
            accents:row.accents?.filter(([pos])=>pos>a&&pos<=b).map(([pos,value])=>[pos-a,value])},siddurOptions.accents))
          span.append(textPart(start,from))
          if (siddurOptions.notes) span.append(node('small',textPart(from,to),{className:'siddur-rubric'}))
          start=to
        }
        const last={text:row.text.slice(start),accents:row.accents?.filter(([pos])=>pos>start).map(([pos,value])=>[pos-start,value])}
        span.append(displayReadingText(displayPrayerRow(last,siddurOptions.accents)))
      }
      if (!row.note) span.dataset.speech=state.entry.bundled ? row.text : value
      applyComponentStyle(span,state.sourceStyle)
      paragraph.append(span)
    }
    const note = ([name,value,style]) => {
      const span = node('span','',{className:style?.inline ? 'reader-note inline-note' : 'reader-note'})
      if (style?.showName !== false) span.append(node('strong',name + ' · '))
      const body=node('span',displayReadingText(value,style),{className:'reader-note-body'})
      body.dataset.speech=value
      span.append(body)
      applyComponentStyle(span,style)
      paragraph.append(span)
    }
    const inline = extras.filter(item => item[3] !== undefined)
      .sort((left,right) => left[3] - right[3])
    let from = 0
    for (const item of inline) {
      source(row.text.slice(from,item[3]))
      note(item)
      from = item[3]
    }
    source(visibleText.slice(from) || '\u00a0')
    if (state.mode === 'shnayim') {
      const repeat=node('span',displayReadingText(row.text),{className:'reader-repeat'})
      repeat.dataset.speech=row.text
      paragraph.append(repeat)
    }
    for (const item of extras) if (item[3] === undefined) note(item)
    showPersonal()
    if (speaking?.state === state && speaking.index === start + state.article.childElementCount)
      paragraph.classList.add('speech-row')
    state.article.append(paragraph)
  })
  updateReaderProgress(state)
  state.pager.previous.disabled = state.page === 0
  state.pager.next.disabled = start + 80 >= state.rows.length
}

function jumpTo(state, offset) {
  let target = rowOffset(state.rows, offset)
  if (state.entry.bundled && !siddurOptions.headings && state.rows[target]?.toggle!=='Beit Yaakov' && state.rows[target]?.heading) {
    const next = state.rows.findIndex((row,index) => index > target && !row.heading && (siddurOptions.notes || !row.note))
    if (next !== -1) target = next
  }
  renderPage(state, target)
  const paragraph = state.article.children[target % 80]
  if (!paragraph) return
  const toolbar = state.toolbar
  if (!toolbar.classList.contains('toolbar-bottom') && toolbar.offsetHeight) {
    paragraph.style.scrollMarginBlockStart = `calc(${toolbar.offsetHeight + 8}px + env(safe-area-inset-top,0px))`
  }
  paragraph.scrollIntoView({block:'start'})
}

async function pin(state, offset, remember = true) {
  if (offset === state.mark && state.viewed) return
  if (remember && offset !== state.mark) {
    const now = Date.now()
    state.positionChanges = state.positionChanges.filter(change => change.at > now - 60000)
    state.positionChanges.push({at:now,offset:state.mark})
  }
  state.mark = offset
  state.viewed = true
  for (const row of state.article.children) row.classList.toggle('last-position', Number(row.dataset.offset) === offset)
  updateReaderProgress(state)
  await write(state.key, {offset, updatedAt:Date.now()})
  const anchor = state.entry.type === 'personal' ? '' : state.raw.slice(offset, offset + 100).replace(/[\u0591-\u05c7]/g, '').replace(/\s+/g, ' ').trim()
  const syncTab = state.recipes.has(state.activeTab) ? state.activeTab
    : state.activeTab.startsWith('comment:') ? 'commentary:'+state.activeTab.slice(8)
    : state.entry.syncTab
  if (state.activeTab!=='combined') await queue(addressFor({...state.entry,syncTab}),offset,anchor)
  scheduleSync()
}

let scrollTimer
window.addEventListener('scroll', () => {
  if (!reader?.article?.childElementCount) return
  const state = reader
  positionArrows(state)
  clearTimeout(scrollTimer)
  scrollTimer = setTimeout(() => {
    const edge = Math.max(0,state.toolbar.getBoundingClientRect().bottom)
    if (state !== reader || state.article.getBoundingClientRect().top > edge + 16) return
    const rows = [...state.article.children]
    const visible = rows.find(row => row.getBoundingClientRect().bottom > edge)
    if (visible && preferences.autoPosition) protect(() => pin(state, Number(visible.dataset.offset)))
  }, 240)
}, {passive:true})

async function show(syncOnEntry = true) {
  const ticket = ++revision
  stopSpeech()
  if (document.fullscreenElement) await document.exitFullscreen().catch(() => {})
  if (ticket !== revision) return
  reader = null
  document.body.classList.remove('reading-fullscreen','reading-view')
  status()
  const fragment = location.hash.slice(1)
  const splitAt = fragment.indexOf('/')
  const route = (splitAt < 0 ? fragment : fragment.slice(0, splitAt)) || 'home'
  const parameter = splitAt < 0 ? '' : fragment.slice(splitAt + 1)
  const current = ['read', 'prayer', 'personal'].includes(route)
    ? {read:'library', prayer:'siddur', personal:'saved'}[route] : route
  document.querySelectorAll('nav a').forEach(item => {
    if (item.hash === '#' + current) item.setAttribute('aria-current', 'page')
    else item.removeAttribute('aria-current')
  })
  window.scrollTo(0, 0)
  home.hidden = route !== 'home'
  view.hidden = route === 'home'
  if (route === 'home') return
  if (route === 'daily') {
    const [date, program] = parameter.split('/')
    await daily(ticket, date, program && decodeURIComponent(program))
    return
  }
  if (route === 'reminders' || route === 'tasks') {
    if (syncOnEntry) startAutomaticSync()
    return route === 'reminders' ? reminders(ticket)
      : tasks(ticket, /^\d{4}-\d{2}-\d{2}$/.test(parameter) ? parameter : undefined)
  }
  if (route === 'continue') return syncedStudy(ticket, parameter)
  if (route === 'siddur') return siddur(ticket, parameter)
  if (route === 'saved' && !parameter) return saved(ticket)
  if (['read','prayer','personal','saved'].includes(route)) {
    heading(route === 'prayer' ? 'סידור' : 'קריאה')
    status('טוען טקסט…')
    let entry
    const prayerParams=route==='prayer' ? new URLSearchParams(parameter) : null
    if (prayerParams?.has('service') || prayerParams?.has('travel'))
      return openBundledPrayer(prayerParams.get('service') || 'travelPrayer',
        prayerParams.get('nusach') || prayerParams.get('travel'),ticket)
    if (route === 'read' || route === 'prayer') {
      const ref = route === 'read' ? decodeURIComponent(parameter) : new URLSearchParams(parameter).get('ref')
      if (!ref) throw new Error('בחר טקסט מהספרייה או מהסידור.')
      const existing = await read('saved:' + entryId({type:route === 'read' ? 'library' : 'prayer', ref}))
      entry = existing || {...await text(ref), type:route === 'read' ? 'library' : 'prayer'}
    } else {
      const ref = decodeURIComponent(parameter)
      entry = await read(route === 'personal' ? 'personal:' + ref : ref)
      if (!entry) throw new Error('הטקסט לא נמצא בספרים שלי.')
    }
    await renderReader(entry, ticket)
    return
  }
  library()
}

function currentOffset(state) {
  const edge = Math.max(0,state.toolbar.getBoundingClientRect().bottom)
  const visible = [...state.article.children].find(row => row.getBoundingClientRect().bottom > edge)
  return Math.max(0, Number(visible?.dataset.offset ?? state.mark))
}

function updateReaderProgress(state) {
  const last = Math.max(1, state.rows.length - 1)
  state.progress.value = Math.round(rowOffset(state.rows,state.mark) / last * 100)
}

function readerDialog(title) {
  $('#reader-dialog-exit').hidden = !document.body.classList.contains('reading-fullscreen')
  $('#reader-tool-title').textContent = title
  const content = $('#reader-tool-content')
  content.replaceChildren()
  if (!toolsDialog.open) toolsDialog.showModal()
  return content
}

async function showPreviousStudy(state) {
  const day = followingDay(state.entry.day,-1)
  const content = readerDialog('סוף הלימוד הקודם')
  const report = node('p','טוען את הלימוד הקודם…',{role:'status'})
  content.append(report)
  const previousDone=button('',async()=>{
    previousDone.disabled=true
    try {
      await writeStudyDone(state.entry,day,!previousStudied)
      previousStudied=!previousStudied
      updateCaption()
      await refreshStudyHeader(state)
    } finally { previousDone.disabled=false }
  })
  let previousStudied=await studyDone(state.entry,day)
  const updateCaption=()=>{previousDone.textContent=previousStudied?'בטל סימון לימוד קודם':'סמן שהלימוד הקודם נלמד'}
  if (!toolsDialog.open || !report.isConnected) return
  updateCaption()
  content.prepend(previousDone)
  try {
    let refs = state.entry.previousRefs
    if (!refs?.length) {
      const item = await calendarStudy(state.entry.program,day)
      if (item) refs = [item.ref]
    }
    if (!refs?.length) {
      report.textContent = 'מראה המקום של הלימוד הקודם עדיין לא סונכרן מהטלפון.'
      return
    }
    const parts = await Promise.all(refs.map(text))
    const tail = parts.flatMap(part=>part.rows).slice(-8)
    if (!report.isConnected) return
    if (!tail.length) { report.textContent = 'לא נמצא טקסט ללימוד הקודם.'; return }
    const panel = node('div','',{className:'reader'})
    const article = node('article','')
    for (const row of tail) {
      const address = readingAddress(row.address,preferences.addressStyle)
      const paragraph = node('p',displayReadingText(row.text))
      if (address) paragraph.prepend(node('bdi',address+' ',{className:'address'}))
      article.append(paragraph)
    }
    panel.append(article)
    report.textContent = day + ' · ' + refs.join(' · ')
    content.append(panel)
  } catch (error) { report.textContent = error.message || 'טעינת הלימוד הקודם נכשלה.' }
}

async function toggleSiddurAccents(state) {
  if (state.siddurAccents) {
    const offset=currentOffset(state)
    state.siddurAccents=null
    jumpTo(state,offset)
    refreshReadingRail(state)
    return
  }
  status('טוען את טעמי המקרא לציטוטים התואמים…')
  const links=await prayerLinks(state.entry.canonical || state.entry.ref)
  const overrides=await accentedQuotes(state.rows,links)
  if (reader!==state) return
  if (!overrides.size) { status('בקטע הזה אין ציטוטים עם התאמת טעמים ודאית.');return }
  const offset=currentOffset(state)
  state.siddurAccents=overrides
  jumpTo(state,offset)
  refreshReadingRail(state)
  status()
}

function prayerSections(state) {
  const sections = []
  let section
  for (const row of state.rows) {
    if (!section || row.heading || row.sectionHeading && row.sectionHeading!==section.title) {
      const title = row.sectionHeading || (row.heading ? row.text : state.entry.title)
      section = {start:row.offset,title,source:row.sectionName,rows:[]}
      sections.push(section)
    }
    if (!row.heading && !row.note) section.rows.push(row)
  }
  return sections.filter(section => section.rows.length)
}

async function siddurSources(state, selected, commentaryOnly=false) {
  const sections = prayerSections(state).filter(section=>!commentaryOnly ||
    sectionCommentaries(section.source,section.title).length)
  const offset = selected?.offset ?? currentOffset(state)
  const section = sections.findLast(item=>item.start<=offset) || sections[0]
  const content = readerDialog(commentaryOnly?'בחירת פירוש לתפילה':'מקורות ופירושים בסידור')
  if (!section) {
    content.append(node('p',commentaryOnly?'אין פירוש ממופה לתפילה זו.':'אין טקסט להצגה בקטע הזה.'))
    return
  }
  if (sections.length > 1) content.append(selectOption('מקטע בתפילה',
    sections.map(item=>[String(item.start),item.title]),String(section.start),
    value=>siddurSources(state,{offset:Number(value)},commentaryOnly)))
  content.append(node('h3',section.title))
  const passage = node('div','',{className:'card'})
  let current
  for (const row of section.rows) {
    const value = state.entry.bundled ? displayPrayerRow(row,siddurOptions.accents)
      : state.siddurAccents?.get(row.offset) || row.text
    const paragraph = node('p',displayReadingText(value))
    if (row.offset === offset) {
      paragraph.classList.add('last-position')
      current = paragraph
    }
    passage.append(paragraph)
  }
  if (!commentaryOnly) content.append(passage)
  if (current && current !== passage.firstElementChild) current.scrollIntoView({block:'nearest'})

  const report = node('p','טוען מקורות…',{role:'status'})
  content.append(report)
  try {
    const matches = new Map()
    const add = item => { if (!matches.has(item.ref)) matches.set(item.ref,item) }
    const rows = [...section.rows]
    const selectedIndex = rows.findIndex(row=>row.offset===offset)
    if (selectedIndex>0) rows.unshift(...rows.splice(selectedIndex,1))
    if (state.entry.bundled) {
      if (!commentaryOnly) for (const row of rows)
        for (const [ref,name] of row.linkedSources || []) add({ref,name})
      for (const item of sectionCommentaries(section.source,section.title)) add(item)
    } else {
      const links = await prayerLinks(state.entry.canonical || state.entry.ref)
      for (const row of rows)
        for (const item of sourcesForRow(links,row)) add(item)
    }
    if (!report.isConnected) return
    report.textContent = matches.size ? '' : 'אין מקורות או פירושים מקושרים למקטע הזה.'
    if (!matches.size) return
    if (commentaryOnly) {
      const selected = new Map((state.prayerCommentaryTabs || []).map(item=>[item.ref,item]))
      for (const item of matches.values()) {
        const control=node('input','',{type:'checkbox',checked:selected.has(item.ref)})
        const label=node('label',item.name)
        label.prepend(control)
        control.onchange=()=>control.checked
          ? selected.set(item.ref,{...item,offset:section.rows[0].offset})
          : selected.delete(item.ref)
        content.append(label)
      }
      content.append(button('שמירה בטאבים',async()=>{
        state.prayerCommentaryTabs=[...selected.values()]
        await write(state.tabsKey+':prayer',state.prayerCommentaryTabs)
        await setReadingMode(state,'source',new Map())
        toolsDialog.close()
        if(document.body.classList.contains('reading-fullscreen'))await toggleFullscreen(state)
      }))
      return
    }
    const list = node('ul','',{className:'siddur-source-list'})
    for (const item of matches.values()) {
      const line = node('li','')
      if (item.language) {
        const source = link(item.name+' ('+item.language+')','https://www.sefaria.org/'+encodeURIComponent(item.ref.replaceAll(' ','_')))
        line.append(source)
      } else {
        line.append(button(item.name,async()=>{
          const source = readerDialog(item.name)
          const feedback = node('p','טוען את המקור…',{role:'status'})
          source.append(feedback)
          try {
            const result = await text(item.ref)
            if (!feedback.isConnected) return
            feedback.remove()
            source.append(...result.rows.slice(0,12).map(row=>node('p',displayReadingText(row.text))))
            const full = link('הצגת המקור המלא בספרייה','#read/'+encodeURIComponent(item.ref))
            full.onclick = ()=>toolsDialog.close()
            source.append(full)
            if (result.rows.some(row=>row.sourceRef)) source.append(iconTool('notes','פירושים למקור',()=>passageCommentaries({
              ...state,rows:result.rows.map((row,index)=>({...row,offset:index})),
              refs:[item.ref]
            },0)))
          } catch (error) { if (feedback.isConnected) feedback.textContent=error.message }
          if (toolsDialog.open && $('#reader-tool-title').textContent===item.name)
            source.append(button('חזרה למקטע בתפילה',()=>siddurSources(state,selected || {offset},commentaryOnly)))
        }))
      }
      list.append(line)
    }
    content.append(list)
  } catch (error) { if (report.isConnected) report.textContent=error.message }
}

async function passageCommentaries(state, offset = currentOffset(state)) {
  const passages = state.rows.filter(row=>row.sourceRef)
  if (!passages.length) return
  const start = state.rows[rowOffset(state.rows,offset)]
  const content = readerDialog('פירושים לפי פסוק')
  const select = node('select','')
  select.setAttribute('aria-label','פסוק או קטע')
  select.append(...passages.map((row,i)=>node('option',
    readingAddress(row.address,preferences.addressStyle) || row.sourceRef,{value:String(i)})))
  select.value = String(Math.max(0,passages.indexOf(start)))
  const panel = node('div','',{className:'reader'})
  const article = node('article','')
  panel.append(article)
  const report = node('p','',{role:'status'})
  content.append(select,panel,report)
  let request = 0
  const load = async () => {
    const ticket = ++request
    const row = passages[Number(select.value)]
    article.replaceChildren(node('p',displayReadingText(row.text)))
    report.textContent = 'טוען פירושים…'
    try {
      const available = await commentaries([row.sourceRef],[row])
      const selectedNames = new Set([...state.selectedCommentaries,...state.phoneTabs.map(part=>part.name)])
      const ordered = [...available.keys()].sort((a,b)=>
        Number(selectedNames.has(b))-Number(selectedNames.has(a)) || a.localeCompare(b,'he'))
      if (ticket !== request || !report.isConnected) return
      report.textContent = ordered.length ? '' : 'אין פירושים זמינים לפסוק הזה.'
      for (const name of ordered) {
        const item = node('details','')
        item.append(node('summary',name))
        item.addEventListener('toggle',async () => {
          if (!item.open || item.childElementCount > 1) return
          const body = node('p','טוען…')
          item.append(body)
          try {
            const result = (await selectCommentaries(available,[name])).get(0)
            body.textContent = result?.map(([,value])=>displayReadingText(value)).join('\n\n') ||
              'לא התקבל טקסט לפירוש הזה.'
          } catch (error) { body.textContent = error.message }
        })
        content.insertBefore(item,report)
      }
    } catch (error) { if (ticket === request) report.textContent = error.message }
  }
  select.onchange = () => {
    for (const detail of content.querySelectorAll('details')) detail.remove()
    return load()
  }
  await load()
}

function findInReader(state) {
  const content = readerDialog('חיפוש בטקסט')
  const field = node('input', '', {type:'search', required:true, placeholder:'מילה או ביטוי'})
  field.setAttribute('aria-label', 'מה לחפש')
  const form = node('form', '', {className:'inline'})
  const results = node('p', '', {role:'status'})
  let lastQuery = '', index = -1
  function search(direction) {
    const query = searchText(field.value)
    if (!query) return
    const matches = state.rows.filter(row => searchText(row.text).includes(query))
    if (query !== lastQuery) index = direction > 0 ? -1 : 0
    lastQuery = query
    if (!matches.length) { results.textContent = 'לא נמצאו התאמות.'; return }
    index = (index + direction + matches.length) % matches.length
    jumpTo(state,matches[index].offset)
    const match = matches[index]
    results.textContent = (index + 1) + ' מתוך ' + matches.length + ' · ' + match.text.slice(0,140)
  }
  form.onsubmit = event => { event.preventDefault(); search(1) }
  form.append(field, node('button','הבא',{type:'submit'}), button('הקודם', () => search(-1)))
  content.append(form,results)
  field.focus()
}

function showBookmarks(state) {
  const hasContents = state.entry.bundled && state.rows.some(row => row.heading)
  const content = readerDialog(hasContents ? 'סימניות ותוכן עניינים' : 'סימניות')
  if (hasContents) {
    const contents = node('details','')
    contents.open = true
    contents.append(node('summary','תוכן עניינים'))
    appendPrayerContents(state,contents)
    const saved = node('details','')
    saved.open=state.bookmarks.length>0
    saved.append(node('summary','סימניות והערות אישיות'))
    content.append(saved,contents)
    renderBookmarks(state,saved)
  } else renderBookmarks(state,content)
}

function renderBookmarks(state,content) {
  let editing=null
  const list = node('ul', '', {className:'bookmark-list'})
  const render = () => {
    list.replaceChildren()
    for (const item of state.bookmarks) {
      const row = node('li', '')
      row.append(button(item.name, () => { toolsDialog.close(); jumpTo(state,item.offset) }),
        button('עריכה',()=>{ editing=item; name.value=item.name; name.focus() }),
        button('הסרה', async () => {
          if (editing===item) {editing=null;name.value=''}
          const kept=state.bookmarks.filter(bookmark=>bookmark!==item)
          await write(state.bookmarkKey,kept)
          state.bookmarks=kept
          renderPage(state, rowOffset(state.rows,currentOffset(state)))
          render()
        }))
      list.append(row)
    }
    if (!list.childElementCount) list.append(node('li','אין סימניות בקטע הזה.'))
  }
  const form = node('form', '', {className:'inline'})
  const name = node('textarea','',{required:true,maxLength:4000,placeholder:'שם לסימנייה או הערה אישית',rows:3})
  name.setAttribute('aria-label','שם לסימנייה או הערה אישית')
  form.append(name,node('button','שמירה',{type:'submit'}))
  form.onsubmit = event => {
    event.preventDefault()
    protect(async () => {
      const label = name.value.trim()
      if (!label) return
      const first=rowOffset(state.rows,currentOffset(state))
      const target=state.rows.slice(first).find(row=>!row.heading && !row.note)
      if (!editing && !target) throw new Error('יש לעבור לשורת לימוד לפני השמירה')
      const offset=editing?.offset ?? target.offset
      const updated=[...state.bookmarks.filter(item=>item!==editing),{name:label,offset}]
        .sort((a,b)=>a.offset-b.offset)
      await write(state.bookmarkKey,updated)
      state.bookmarks=updated
      editing=null
      renderPage(state,rowOffset(state.rows,currentOffset(state)))
      name.value = ''
      render()
    })
  }
  content.append(node('p','הערה חדשה תוצג ליד שורת הלימוד העליונה ותישמר בדפדפן הזה.'),form,list)
  render()
}

function pageScroll(state, direction) {
  const top = Math.max(0,state.toolbar.getBoundingClientRect().bottom)
  const bottom = window.visualViewport?.height || window.innerHeight
  const article = state.article.getBoundingClientRect()
  const height = Math.max(1,bottom-top)
  const lastPage = Math.floor((state.rows.length-1)/80)
  if (direction>0 && article.bottom <= bottom+1 && state.page<lastPage) {
    jumpTo(state,state.rows[(state.page+1)*80].offset)
  } else if (direction<0 && article.top >= top-1 && state.page>0) {
    renderPage(state,(state.page-1)*80)
    window.scrollBy({top:state.article.getBoundingClientRect().bottom-bottom,behavior:'instant'})
  } else {
    const left = direction>0 ? Math.max(0,article.bottom-bottom) : Math.max(0,top-article.top)
    window.scrollBy({top:direction*Math.min(height,left),behavior:'instant'})
  }
  const edge = Math.max(0,state.toolbar.getBoundingClientRect().bottom)
  state.article.querySelector('.revealed-line')?.remove()
  const range = document.createRange()
  for (const row of state.article.children) {
    const bounds = row.getBoundingClientRect()
    if (!bounds.height || bounds.bottom<=edge || bounds.top>=bottom) continue
    range.selectNodeContents(row)
    const lines = [...range.getClientRects()].filter(rect=>rect.height && rect.bottom>edge && rect.top<bottom)
    const line = lines.sort((a,b)=>a.top-b.top)[0]
    if (!line) continue
    const marker = node('span','',{className:'revealed-line'})
    marker.setAttribute('aria-hidden','true')
    marker.style.top = Math.max(0,line.top-bounds.top)+'px'
    marker.style.height = line.height+'px'
    row.append(marker)
    return pin(state,Number(row.dataset.offset))
  }
}

function positionArrows(state) {
  const group = state.arrows
  const edge = group.classList.contains('at-edge')
  const center = preferences[edge ? 'edgeArrowCenter' : 'toolbarArrowCenter']
  group.classList.toggle('docked',!edge && Number.isFinite(center))
  if (!edge && !group.classList.contains('docked')) return
  const rect = state.article.getBoundingClientRect()
  const {top,span,margin} = arrowSpace(state,edge)
  const shift = margin + (center ?? .5) * (span-2*margin)
  if (edge) {
    group.style.left = Math.max(2,rect.left-44)+'px'
    group.style.top = top+'px'
    group.style.height = span+'px'
    group.style.setProperty('--arrow-center',shift+'px')
  } else {
    group.style.top = top+shift+'px'
  }
  group.style.right = Math.max(2,document.documentElement.clientWidth-state.rail.getBoundingClientRect().right-34)+'px'
}

function arrowSpace(state,edge) {
  const top = Math.max(0,state.toolbar.getBoundingClientRect().bottom)
  const viewportHeight = window.visualViewport?.height || window.innerHeight
  const bottom = Math.max(top,viewportHeight-8)
  const span = Math.max(1,bottom-top)
  return {top,span,margin:Math.min(edge?28:46,span/2)}
}

function bindArrowDrag(state,group) {
  let gesture
  let suppressClick = false
  group.addEventListener('pointerdown',event => {
    const button = event.target.closest('button')
    if (!button || event.button!==0 || !event.isPrimary) return
    const edge = group.classList.contains('at-edge')
    const key = edge ? 'edgeArrowCenter' : 'toolbarArrowCenter'
    const {top,span,margin} = arrowSpace(state,edge)
    const start = preferences[key]
    const initial = Number.isFinite(start)
      ? top+margin+start*(span-2*margin)
      : edge ? top+span/2 : group.getBoundingClientRect().top+group.offsetHeight/2
    gesture = {button,key,edge,start,initial,pointer:event.pointerId,y:event.clientY,moved:false}
    suppressClick = false
    button.setPointerCapture(event.pointerId)
  })
  group.addEventListener('pointermove',event => {
    if (!gesture || gesture.pointer!==event.pointerId) return
    const delta = event.clientY-gesture.y
    if (!gesture.moved && Math.abs(delta)<7) return
    gesture.moved = true
    const {top,span,margin} = arrowSpace(state,gesture.edge)
    preferences[gesture.key] = Math.max(0,Math.min(1,(gesture.initial+delta-top-margin)/Math.max(1,span-2*margin)))
    positionArrows(state)
  })
  const finish = (event,commit) => {
    if (!gesture || gesture.pointer!==event.pointerId) return
    const {key,start,moved} = gesture
    gesture = null
    if (!moved) return
    suppressClick = true
    if (commit) protect(() => write('preferences',preferences))
    else {
      preferences[key] = start
      positionArrows(state)
    }
  }
  group.addEventListener('pointerup',event=>finish(event,true))
  group.addEventListener('pointercancel',event=>finish(event,false))
  group.addEventListener('lostpointercapture',event=>finish(event,false))
  group.addEventListener('click',event=>{
    if (!suppressClick || event.detail===0) return
    suppressClick = false
    event.preventDefault()
    event.stopImmediatePropagation()
  },true)
}

window.addEventListener('resize',()=>{if (reader) positionArrows(reader)})

function renderArrows(state) {
  const group = state.arrows
  const arrows = {up:() => button('↑',() => pageScroll(state,-1)),
    down:() => button('↓',() => pageScroll(state,1))}
  const side = (name, directions) => {
    const container = node('div','',{className:name + (directions.length === 2 ? ' split' : '')})
    container.append(...directions.map(direction => arrows[direction]()))
    return container
  }
  const layout = preferences.arrowLayout
  const pairs = {
    split:[['up'],['down']], reverse:[['down'],['up']],
    right:[['up','down'],[]], left:[[],['up','down']], both:[['up','down'],['up','down']]
  }
  const [right,left] = pairs[layout] || pairs.both
  group.className = 'reader-arrows ' + (preferences.arrows === 'edge' ? 'at-edge' : 'inline')
  group.replaceChildren(...(preferences.arrows === 'toolbar'
    ? [arrows.up(),arrows.down()] : [side('right',right),side('left',left)]))
  state.region.classList.toggle('edge-paging',preferences.arrows==='edge')
  if (preferences.arrows==='edge') {
    state.layout.prepend(group)
    positionArrows(state)
  } else {
    group.style.removeProperty('left')
    group.style.removeProperty('right')
    group.style.removeProperty('top')
    group.style.removeProperty('height')
    state.rail.append(group)
    positionArrows(state)
  }
  for (const control of group.querySelectorAll('button')) {
    control.setAttribute('aria-label',control.textContent === '↑' ? 'גלילה למעלה' : 'גלילה למטה')
    control.title = 'אפשר לגרור את שני החצים יחד למעלה או למטה'
    const inside=node('span','')
    inside.append(readerIcon(control.textContent==='↑'?'up':'down'))
    control.replaceChildren(inside)
  }
}

let speaking = null

function stopSpeech() {
  if (!speaking) return
  const current = speaking
  speaking = null
  speechSynthesis.cancel()
  current.state.article.querySelector('.speech-row')?.classList.remove('speech-row')
  speechButton(current.control,false)
  refreshReadingRail(current.state)
}

function speechButton(control, playing) {
  const label = playing ? 'עצירת הקראה' : 'הקראה'
  setToolLabel(control,playing?'stop':'audio',label)
}

function readAloud(state, control) {
  if (speaking?.state === state) { stopSpeech(); return }
  if (!('speechSynthesis' in window)) throw new Error('הדפדפן הזה לא תומך בהקראה.')
  stopSpeech()
  const voice = speechSynthesis.getVoices().find(voice => /^(he|iw)(-|$)/i.test(voice.lang))
  if (!voice && speechSynthesis.getVoices().length) throw new Error('אין קול עברי זמין בדפדפן הזה.')
  const session = {state, control, index:rowOffset(state.rows,currentOffset(state))}
  speaking = session
  speechButton(control,true)
  refreshReadingRail(state)
  const speakNext = () => {
    if (speaking !== session) return
    if (session.index >= state.rows.length) { stopSpeech(); return }
    const row = state.rows[session.index]
    jumpTo(state,row.offset)
    const paragraph = state.article.children[session.index % 80]
    const selector = state.mode === 'commentaries' ? '.reader-note-body' : '.reader-source[data-speech],.reader-repeat,.reader-note-body'
    const value = [...paragraph.querySelectorAll(selector)].map(part => part.dataset.speech).join(' ').trim()
    if (!value) { session.index++; queueMicrotask(speakNext); return }
    const speech = new SpeechSynthesisUtterance(preferences.speechIgnoreNiqqud ? readingText(value,'plain') : value)
    speech.lang = 'he-IL'
    if (voice) speech.voice = voice
    speech.rate = preferences.speechRate
    speech.onend = () => { session.index++; speakNext() }
    speech.onerror = () => {
      if (speaking !== session) return
      stopSpeech()
      status('לא ניתן להמשיך בהקראה. בדוק שקול עברי מותקן במכשיר.')
    }
    protect(() => pin(state,row.offset))
    speechSynthesis.speak(speech)
  }
  status('הקראה במהירות ×' + preferences.speechRate)
  speakNext()
}

async function readingCommentaries(state) {
  const content = readerDialog('פירושים')
  const report = node('p','טוען פירושים…',{role:'status'})
  content.append(report)
  try {
    const available = await commentaries(state.refs,state.rows)
    if (reader !== state || !toolsDialog.open) return
    if (!available.size) { report.textContent = 'ספריא לא החזירה פירושים מתאימים לקטע הזה.'; return }
    const choices = node('div','',{className:'commentary-choices'})
    const selected = new Set([...state.selectedCommentaries,...state.phoneTabs.map(tab=>tab.name)])
    const list = [...available.keys()].sort((a,b) => a.localeCompare(b,'he'))
    for (const name of list) {
      const check = node('input','',{type:'checkbox',checked:selected.has(name)})
      check.onchange = () => check.checked ? selected.add(name) : selected.delete(name)
      const label = node('label','',{className:'check'})
      label.append(check,document.createTextNode(name))
      choices.append(label)
    }
    const actions = node('div','',{className:'inline'})
    const apply = async (mode) => {
      if (mode !== 'source' && !selected.size) { report.textContent = 'בחר פירוש אחד לפחות.'; return }
      const buttons = [...actions.querySelectorAll('button')]
      for (const control of buttons) control.disabled = true
      report.textContent = mode === 'source' ? '' : 'טוען את הפירושים שבחרת…'
      try {
        const result = mode === 'source' ? new Map() : await selectCommentaries(available,selected)
        if (reader !== state || !toolsDialog.open) return
        if (mode !== 'source' && !result.size) { report.textContent = 'לא ניתן לטעון את הטקסט של הפירושים האלה.'; return }
        state.selectedCommentaries = [...selected]
        await saveCommentTabs(state)
        await setReadingMode(state,mode,result,'all-commentaries')
        toolsDialog.close()
      } finally {
        for (const control of buttons) control.disabled = false
      }
    }
    report.textContent = ''
    actions.append(button('שמור בחירה',async () => {
      state.selectedCommentaries=[...selected]
      state.phoneTabs=[]
      state.overrideSelection=true
      await saveCommentTabs(state)
      if ((state.activeTab.startsWith('selected:') && !selected.has(state.activeTab.slice(9)))
        || (state.activeTab==='all-commentaries' && !selected.size)
        || (state.activeTab.startsWith('comment:') && !state.recipe?.components.some(part=>state.activeTab==='comment:'+part.id)))
        await setReadingMode(state,'source',new Map())
      toolsDialog.close()
    }),button('הצג פירושים',() => apply('commentaries')),
      button('יצירת פירוש משולב',() => {
        state.selectedCommentaries=[...selected]
        toolsDialog.close()
        return editComposition(state,available)
      }))
    content.append(choices,actions)
  } catch (error) {
    report.textContent = error.name === 'TimeoutError' ? 'ספריא לא השיבה בזמן. נסה לפתוח קטע קצר יותר.' : error.message || 'טעינת הפירושים נכשלה.'
  }
}

async function saveCommentTabs(state) {
  await write(state.tabsKey,{selected:state.selectedCommentaries,recipe:state.recipe,edits:state.edits,
    overrideSelection:state.overrideSelection})
  refreshCommentTabs(state)
}

function combinedRecipe(state, tab = state.activeTab) {
  return tab==='combined' ? state.recipe : state.recipes.get(tab)
}

async function applySyncedCommentaryFont(state) {
  const tab = state.activeTab
  if (!state.entry.program || !crypto.subtle) return
  const id = tab.startsWith('comment:') ? tab.slice(8)
    : tab.startsWith('selected:') ? state.phoneTabs.find(part=>part.name===tab.slice(9))?.id
    : null
  if (!id) return
  const key = await crypto.subtle.digest('SHA-256',
    new TextEncoder().encode(state.entry.program + '\ncommentary:' + id))
  const suffix = Array.from(new Uint8Array(key), byte=>byte.toString(16).padStart(2,'0')).join('')
  const saved = await remote({program:'personal:reader-settings',date:'1970-01-01',tab:'commentary-font:'+suffix})
  if (reader===state && state.activeTab===tab && saved && Object.hasOwn(fonts,saved.anchor))
    state.article.style.fontFamily = fonts[saved.anchor]
}

function refreshCommentTabs(state) {
  if (!state.tabs) return
  const add = (label,id,run) => {
    const tab=button(label,async () => {
      if (state.activeTab===id) return
      tab.disabled=true
      try { await run() } finally { tab.disabled=false }
    })
    tab.setAttribute('aria-pressed',String(id===state.activeTab))
    state.tabs.append(tab)
  }
  state.tabs.replaceChildren()
  state.article.style.fontFamily = fonts[combinedRecipe(state)?.font] || ''
  applySyncedCommentaryFont(state).catch(() => {})
  state.tabs.hidden = !state.prayerCommentaryTabs?.length && !state.selectedCommentaries.length && !state.recipe && !state.phoneTabs.length && !state.recipes.size
  if (state.tabs.hidden) { refreshReadingRail(state); return }
  add('מקור','source',() => setReadingMode(state,'source',new Map()))
  const prayerTabs = state.prayerCommentaryTabs || []
  const openPrayerTabs = async (items,id) => {
    const extras = new Map()
    for (const item of items) {
      const result=await text(item.ref)
      const passage=result.rows.map(row=>row.text).join('\n')
      const index=state.rows.findIndex(row=>row.offset===item.offset)
      if(index>=0 && passage) extras.set(index,[...(extras.get(index)||[]),[item.name,passage]])
    }
    if(!extras.size)throw new Error('לא נמצא טקסט לפירוש.')
    if(reader===state)await setReadingMode(state,'combined',extras,id)
  }
  for(const item of prayerTabs)
    add(item.name,'prayer:'+item.ref,()=>openPrayerTabs([item],'prayer:'+item.ref))
  if(prayerTabs.length>1) add('משולב','prayer:combined',()=>openPrayerTabs(prayerTabs,'prayer:combined'))
  for (const name of state.selectedCommentaries) {
    add(name,'selected:'+name,async () => {
      const result=await selectCommentaries(await commentaries(state.refs,state.rows),[name])
      if (!result.size) throw new Error('ספריא לא החזירה טקסט לפירוש הזה.')
      if (reader===state) await setReadingMode(state,'commentaries',result,'selected:'+name)
    })
  }
  if (state.selectedCommentaries.length) add('כל הפירושים','all-commentaries',async () => {
    const result=await selectCommentaries(await commentaries(state.refs,state.rows),state.selectedCommentaries)
    if (!result.size) throw new Error('ספריא לא החזירה טקסט לפירושים שנבחרו.')
    if (reader===state) await setReadingMode(state,'commentaries',result,'all-commentaries')
  })
  const shown=new Set(state.selectedCommentaries)
  const ids=new Set()
  const parts=[...(state.recipe?.components || []),...state.phoneTabs]
  for (const component of parts) {
    const id='comment:'+component.id
    if (ids.has(id) || (shown.has(component.name) && state.activeTab!==id)) continue
    ids.add(id)
    shown.add(component.name)
    add(component.name,id,async () => {
      const result=await syncedComposition({layout:'commentary',components:[component]},state.refs,state.rows)
      if (reader===state) await setReadingMode(state,result.mode,result.extras,id)
    })
  }
  const recipes = [...state.recipes]
  if (state.recipe && state.recipe.layout!=='commentary') recipes.push(['combined',state.recipe])
  for (const [id,recipe] of recipes) {
    add(recipe.title || 'פירוש משולב',id,async () => {
      const result=await syncedComposition(recipe,state.refs,state.rows)
      if (reader===state) await setReadingMode(state,result.mode,result.extras,id,result.sourceStyle)
    })
  }
  if (combinedRecipe(state)) state.tabs.append(button('עריכת משולב',() => editComposition(state,undefined,state.activeTab)))
  refreshReadingRail(state)
}

function confirmRemoveComposition(state, tab, recipe) {
  const synced=state.recipes.has(tab)
  const label=synced?'הסר מהאתר':'הסר פירוש משולב'
  const content=readerDialog(label)
  content.append(node('p',synced ? 'הפירוש המשולב יוסר מתצוגת הלימוד בדפדפן הזה.' :
    'להסיר את הפירוש המשולב שנשמר בדפדפן?'))
  const removeButton=button(label,async()=>{
    removeButton.disabled=true
    try {
      if (synced) {
        const hidden=new Set(await read(hiddenCombinationsKey) || [])
        hidden.add(combinationIdentity(tab))
        await write(hiddenCombinationsKey,[...hidden])
        state.recipes.delete(tab)
        delete state.edits[tab]
      } else state.recipe=undefined
      await saveCommentTabs(state)
      if (reader!==state) return
      const orphan=state.activeTab.startsWith('comment:') &&
        ![...(state.recipe?.components || []),...state.phoneTabs].some(component=>state.activeTab==='comment:'+component.id)
      if (state.activeTab===tab || orphan) await setReadingMode(state,'source',new Map())
      toolsDialog.close()
      status('הפירוש המשולב הוסר.')
    } finally { removeButton.disabled=false }
  })
  content.append(node('strong',recipe.title || 'פירוש משולב'),
    node('div','',{className:'inline'}))
  content.lastElementChild.append(button('ביטול',()=>toolsDialog.close()),removeButton)
}

async function editComposition(state,available, tab = 'combined') {
  const old = combinedRecipe(state,tab)
  const content=readerDialog(old?'עריכת פירוש משולב':'יצירת פירוש משולב')
  const feedback=node('p','טוען פירושים…',{role:'status'})
  if (old) content.append(button(state.recipes.has(tab)?'הסר מהאתר':'הסר פירוש משולב',
    ()=>confirmRemoveComposition(state,tab,old)))
  content.append(feedback)
  try {
    available ||= await commentaries(state.refs,state.rows).catch(error=>{if (!old) throw error;return new Map()})
    if (reader!==state || !toolsDialog.open || !feedback.isConnected) return
    const candidates=new Map()
    for (const [name,byRow] of available) {
      const id=[...byRow.values()].flat().find(link=>link.id)?.id
      if (id && !candidates.has(id)) candidates.set(id,{id,name,style:{}})
    }
    if (torahReferences(state.refs) && !candidates.has('Onkelos'))
      candidates.set('Onkelos',{id:'Onkelos',name:'אונקלוס',style:{}})
    const ordered=(old?.components || []).map(part=>({...part,style:{...part.style}}))
    const sourceStyle={...old?.sourceStyle}
    if (!old) for (const name of [...new Set([...state.selectedCommentaries,...state.phoneTabs.map(part=>part.name)])]) {
      const part=[...candidates.values()].find(candidate=>candidate.name===name)
      if (part) ordered.push({...part,style:{}})
    }
    const labeled=(text,control) => {
      const label=node('label',text)
      label.append(control)
      return label
    }
    const select=(options,value)=>{
      const control=node('select','')
      control.append(...options.map(([key,label])=>node('option',label,{value:key})))
      control.value=value
      return control
    }
    const title=node('input','',{value:old?.title||'פירוש משולב',maxLength:100})
    const layout=select([['verse','אחרי הפסוק'],['quotes','לפי ציטוטים'],...(old?.layout==='whole'?[['whole','אחרי הפסוק במלואו']]:[])],old?.layout||'verse')
    const font=select([['','גופן הקריאה'],['system','גופן מערכת'],['serif','Noto Serif Hebrew (טעמים)'],
      ['sans','Noto Sans Hebrew (טעמים)'],['david_libre','דוד ליברה'],['semi_stam','שלמה סמי־סת״ם']],old?.font||'')
    const choice=select([['','בחר פירוש'],...[...candidates.values()].map(part=>[part.id,part.name])],'')
    const list=node('div','')
    const appearance=(field,style,commentary)=>{
        const options=[['bold','מודגש',false],['italic','נטוי',false],['stripNiqqud','הסר ניקוד',false]]
        if (commentary) options.push(['inline','באותה שורה',false],['showName','הצג שם',true])
        for (const [key,label,fallback] of options) {
          const box=node('input','',{type:'checkbox',checked:style[key]??fallback})
          box.onchange=()=>{style[key]=box.checked}
          const labelRow=labeled(label,box);labelRow.className='check';field.append(labelRow)
        }
        for (const [key,label] of [['color','צבע טקסט'],['background','צבע רקע']]) {
          const color=node('input','',{type:'color',value:'#'+((style[key] || 0) & 0xffffff).toString(16).padStart(6,'0')})
          color.onchange=()=>{style[key]=(0xff000000|parseInt(color.value.slice(1),16))}
          field.append(labeled(label,color),button('איפוס '+label,()=>{delete style[key];color.value='#000000'}))
        }
        const sizes=[.8,1,1.15,1.3,1.5]
        if (style.scale && !sizes.includes(style.scale)) sizes.push(style.scale)
        const scale=select(sizes.sort((a,b)=>a-b).map(value=>[value,Math.round(value*100)+'%']),style.scale||1)
        scale.onchange=()=>{style.scale=Number(scale.value)}
        field.append(labeled('גודל יחסי',scale))
        if (!commentary) return
        const detect=select([['auto','אוטומטי'],['pointed','לפי ניקוד'],['line','תחילת שורה'],['opening','דיבור מתחיל']],style.detect||'auto')
        detect.onchange=()=>{style.detect=detect.value}
        field.append(labeled('זיהוי ציטוט',detect))
    }
    const sourceAppearance=node('details','')
    sourceAppearance.append(node('summary','עיצוב המקור'))
    appearance(sourceAppearance,sourceStyle,false)
    const render=()=>{
      list.replaceChildren()
      ordered.forEach((part,index)=>{
        const field=node('fieldset','')
        field.append(node('legend',part.name))
        const row=node('div','',{className:'inline'})
        const move=(delta)=>{[ordered[index],ordered[index+delta]]=[ordered[index+delta],ordered[index]];render()}
        const up=button('העלה',()=>move(-1)), down=button('הורד',()=>move(1))
        up.disabled=index===0;down.disabled=index===ordered.length-1
        row.append(up,down,button('הסר',()=>{ordered.splice(index,1);render()}))
        field.append(row)
        appearance(field,part.style,true)
        list.append(field)
      })
    }
    const actions=node('div','',{className:'inline'})
    const perform=async (previewOnly) => {
      if (save.disabled) return
      if (!ordered.length || !title.value.trim()) { feedback.textContent='הזן שם ובחר לפחות פירוש אחד.';return }
      const recipe={title:title.value.trim(),layout:layout.value,font:font.value,sourceStyle,components:ordered}
      save.disabled=previewButton.disabled=true
      feedback.textContent='טוען את הטקסטים…'
      try {
        const result=await syncedComposition(recipe,state.refs,state.rows)
        if (reader!==state || !toolsDialog.open || !feedback.isConnected) return
        if (previewOnly) {
          const first=result.extras.entries().next().value
          const preview=node('div','',{className:'reader'})
          preview.style.fontFamily=fonts[recipe.font] || ''
          if (first) {
            const original=node('p',displayReadingText(state.rows[first[0]].text,sourceStyle))
            applyComponentStyle(original,sourceStyle)
            preview.append(original)
            for (const [name,value,style] of first[1]) {
              const note=node('p',(style?.showName===false?'':name+' · ')+displayReadingText(value,style))
              applyComponentStyle(note,style);preview.append(note)
            }
          }
          content.querySelector('.composition-preview')?.remove()
          preview.classList.add('composition-preview')
          content.append(preview);feedback.textContent='תצוגה מקדימה';preview.scrollIntoView({block:'nearest'})
          return
        }
        if (state.recipes.has(tab)) {
          state.edits[tab]=recipe
          state.recipes.set(tab,recipe)
        } else state.recipe=recipe
        await saveCommentTabs(state)
        await setReadingMode(state,result.mode,result.extras,tab,result.sourceStyle)
        toolsDialog.close()
      } catch(error) { feedback.textContent=error.message }
      finally { save.disabled=previewButton.disabled=false }
    }
    const save=button('שמור משולב',()=>perform(false),'primary')
    const previewButton=button('תצוגה מקדימה',()=>perform(true))
    actions.append(choice,button('הוסף פירוש',()=>{
      if (!choice.value || ordered.some(part=>part.id===choice.value)) return
      ordered.push({...candidates.get(choice.value),style:{}});choice.value='';render()
    }))
    feedback.textContent=''
    content.append(labeled('שם המשולב',title),labeled('אופן השילוב',layout),labeled('גופן המשולב',font),sourceAppearance,actions,list,previewButton,save)
    render()
  } catch(error) { feedback.textContent=error.message || 'טעינת הפירושים נכשלה.' }
}

async function setReadingMode(state, mode, extras, activeTab = 'source', sourceStyle) {
  const offset = currentOffset(state)
  stopSpeech()
  state.mode = mode
  state.activeTab = activeTab
  state.sourceStyle = sourceStyle
  state.extras = extras
  refreshCommentTabs(state)
  state.article.dataset.readingMode = mode
  jumpTo(state,offset)
  await write(state.modeKey,{mode,extras:[...extras],activeTab,sourceStyle,commentaries:state.selectedCommentaries || []})
}

function updateFullscreen(state, active) {
  document.body.classList.toggle('reading-fullscreen',active)
  state.railShortcuts.hidden=!active || state.railControls.hidden
  setToolLabel(state.railExit,active?'exit':'fullscreen',active?'יציאה ממסך מלא':'מסך מלא')
  positionArrows(state)
  setToolLabel(state.fullscreen,active?'exit':'fullscreen',active?'יציאה ממסך מלא':'מסך מלא')
  $('#reader-dialog-exit').hidden = !active
  state.fullscreen.setAttribute('aria-pressed',String(active))
  refreshReadingRail(state)
}

async function toggleFullscreen(state) {
  const active = !document.body.classList.contains('reading-fullscreen')
  const offset=currentOffset(state)
  if (active && document.documentElement.requestFullscreen) {
    await document.documentElement.requestFullscreen().catch(() => {})
  } else if (!active && document.fullscreenElement) {
    await document.exitFullscreen().catch(() => {})
  }
  if (reader===state) {
    updateFullscreen(state,active)
    jumpTo(state,offset)
  }
}

document.addEventListener('fullscreenchange',() => {
  if (reader && !document.fullscreenElement) updateFullscreen(reader,false)
})

function setToolLabel(control, icon, label) {
  const caption = node('span',label,{className:'tool-label'})
  control.replaceChildren(readerIcon(icon),caption)
  control.setAttribute('aria-label',label)
  control.title = label
}

function iconTool(icon,label,action,className='') {
  const control = button('',action,'icon-tool '+className)
  setToolLabel(control,icon,label)
  return control
}

function readerHome() {
  for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close()
  location.hash = 'home'
}

async function shareContent(data) {
  if (navigator.share) {
    try { await navigator.share(data); return }
    catch (error) { if (error.name==='AbortError') return }
  }
  const value = [data.text,data.url].filter(Boolean).join('\n')
  try {
    await navigator.clipboard.writeText(value)
    status(data.url ? 'הקישור הועתק.' : 'הטקסט הועתק.')
  } catch {
    const content = readerDialog('שיתוף')
    const field = node('textarea',value,{readOnly:true,rows:5})
    field.setAttribute('aria-label','תוכן להעתקה')
    content.append(field)
    field.select()
  }
}

function movementTools(state) {
  const tabs = [...state.tabs.querySelectorAll('button[aria-pressed]')]
  const current = tabs.findIndex(tab=>tab.getAttribute('aria-pressed')==='true')
  const tools = []
  if (tabs.length) {
    const go = (index,icon,label)=>{
      const control = iconTool(icon,label,()=>tabs[index]?.click())
      control.disabled = !tabs[index] || index===current
      return control
    }
    tools.push(go(0,'source','חזרה למקור'),go(current-1,'previous','הפירוש הקודם'),go(current+1,'next','הפירוש הבא'))
  }
  return tools
}

function showPositionTools(state) {
  const content = readerDialog('מיקום וסימוני קריאה')
  const changes = state.positionChanges.filter(change => change.at > Date.now() - 60000)
  const action = (label, work) => button(label, () => {
    toolsDialog.close()
    return work()
  })
  const last = action('מעבר למיקום האחרון', () => jumpTo(state,state.mark))
  const reset = action('איפוס מיקום הקריאה', async () => {
    await pin(state,0)
    status('מיקום הקריאה אופס.')
  })
  const undo = action('ביטול שינויי מיקום מהדקה האחרונה', async () => {
    state.positionChanges = []
    await pin(state,changes[0].offset,false)
    status('מיקום הקריאה הקודם שוחזר.')
  })
  last.disabled = reset.disabled = !state.mark
  undo.disabled = !changes.length
  const mark = action('סימון המיקום הנוכחי', async () => {
    await pin(state,currentOffset(state))
    status('מיקום הקריאה סומן.')
  })
  const automatic = action(preferences.autoPosition ? 'השהיית סימון אוטומטי' : 'הפעלת סימון אוטומטי', () => {
    preferences.autoPosition = !preferences.autoPosition
    return saveDesign('autoPosition')
  })
  const actions = node('div','',{className:'controls'})
  actions.append(last,mark,automatic,undo,reset)
  content.append(actions)
}

function readerControls(state) {
  const controls = [
    ...(!document.body.classList.contains('reading-fullscreen') ? [iconTool('home','בית',readerHome)] : []),
    iconTool('appearance','הגדרות קריאה',()=>readingSettings.showModal()),
    iconTool('search','חיפוש בטקסט',()=>findInReader(state)),
    iconTool('bookmark',state.entry.bundled?'סימניות ותוכן עניינים':'סימניות והערות אישיות',()=>showBookmarks(state)),
    iconTool('mark','מיקום וסימוני קריאה',()=>showPositionTools(state)),
    iconTool('share','שיתוף הטקסט',()=>shareContent({title:state.entry.title,text:window.getSelection()?.toString()||state.raw})),
    iconTool(speaking?.state===state?'stop':'audio',speaking?.state===state?'עצירת הקראה':'הקראה',()=>readAloud(state,state.aloud)),
    iconTool('headings',preferences.addressStyle==='hidden'?'הצגת מראי מקום':'הסתרת מראי מקום',()=>{
      preferences.addressStyle=preferences.addressStyle==='hidden'?'numbers':'hidden'
      return saveDesign('addressStyle')
    }),
    ...(state.entry.type==='prayer' ? [] : [iconTool('type',preferences.vocalization==='all'?'הסתרת טעמים':'הצגת טעמים',()=>{
      preferences.vocalization=preferences.vocalization==='all'?'vowels':'all'
      return saveDesign('vocalization')
    })]),
    iconTool('sync','סנכרון עכשיו',async()=>{
      if (!await connection()) {
        settings.showModal()
        return syncUI()
      }
      const message = await syncNow()
      if (message) status(message)
    }),
    ...movementTools(state)
  ]
  if (speaking?.state===state) for (const delta of [-.1,.1]) controls.push(
    iconTool(delta<0?'minus':'plus',delta<0?'האטת הקראה':'האצת הקראה',async()=>{
      preferences.speechRate=Math.round(Math.min(2,Math.max(.6,preferences.speechRate+delta))*10)/10
      await saveDesign('speechRate')
      status('הקטע הבא יוקרא במהירות ×'+preferences.speechRate)
    }))
  if (state.refs.length) controls.push(
    iconTool('list','בחירת פירושים לטאבים',()=>readingCommentaries(state)),
    iconTool('passage','פירושים לפי פסוק',()=>passageCommentaries(state)),
    iconTool('combined','פירוש משולב',()=>editComposition(state,undefined,combinedRecipe(state)?state.activeTab:'combined')))
  if (state.entry.bundled) {
    const redraw = ()=>{jumpTo(state,currentOffset(state));refreshReadingRail(state)}
    controls.unshift(
      iconTool('prayer','הגדרות תפילה',()=>readerDialog('הגדרות תפילה')
        .append(siddurControls(state.entry.edition,{},()=>reloadPrayer(state),state.entry.prayer,state,state.entry.prayerDay.purimDate))),
      iconTool('headings',siddurOptions.headings?'הסתרת כותרות':'הצגת כותרות',
        ()=>setSiddurOption('headings',!siddurOptions.headings,redraw)),
    )
    if (prayerCommentaryEnabled) controls.push(
      iconTool('passage','מקורות ופירושים בסידור',()=>siddurSources(state)),
      iconTool('list','בחירת פירוש לתפילה',()=>siddurSources(state,undefined,true)))
    if (state.entry.hasAccents) controls.push(iconTool('type',siddurOptions.accents?'הסתרת טעמי המקרא בציטוטים':'הצגת טעמי המקרא בציטוטים',
      ()=>setSiddurOption('accents',!siddurOptions.accents,redraw)))
    if (state.rows.some(row=>row.note||row.noteRanges?.length)) controls.push(iconTool('footnotes',
      siddurOptions.notes?'הסתרת הערות':'הצגת הערות',()=>setSiddurOption('notes',!siddurOptions.notes,redraw)))
  }
  if (!state.entry.bundled && state.entry.type==='prayer' && state.rows.some(row=>row.sourceRef)) {
    if (prayerCommentaryEnabled) controls.push(iconTool('notes','מקורות ופירושים בסידור',()=>siddurSources(state)))
    controls.push(iconTool('type',state.siddurAccents?'הסתרת טעמי המקור':'טעמי המקרא בציטוטים',()=>toggleSiddurAccents(state)))
  }
  if (state.entry.type==='daily') controls.push(iconTool('previous','הצג סוף הלימוד הקודם',()=>showPreviousStudy(state)))
  if (state.vilnaRef) controls.unshift(iconTool('source','צורת הדף',()=>
    window.open(vilnaLink(state.vilnaRef),'_blank','noopener')))
  if (torahReferences(state.refs)) controls.push(iconTool('source','שניים מקרא ואחד תרגום',async()=>{
    if (state.mode==='shnayim') { await setReadingMode(state,'source',new Map()); return }
    const translation=await onkelos(state.refs,state.rows)
    if (reader===state) await setReadingMode(state,'shnayim',new Map([...translation].map(([row,value])=>[row,[['אונקלוס',value]]])))
  }))
  return controls
}

function refreshReadingRail(state) {
  const list = state.railControls
  if (!list) return
  const focused = document.activeElement
  const label = list.contains(focused) ? focused.getAttribute('aria-label') : null
  const index = [...list.children].indexOf(focused)
  const controls = readerControls(state)
  list.replaceChildren(...controls)
  if (label) (controls.find(control=>control.getAttribute('aria-label')===label) || controls[index])?.focus({preventScroll:true})
}

function readingTools(state) {
  state.arrows = node('div','')
  bindArrowDrag(state,state.arrows)
  state.aloud = iconTool('audio','הקראה',()=>readAloud(state,state.aloud),'reader-speech')
  state.fullscreen = iconTool('fullscreen','מסך מלא',()=>toggleFullscreen(state),'reader-fullscreen')
  state.fullscreen.setAttribute('aria-pressed','false')
  const rail = node('div','',{className:'reader-rail'})
  rail.setAttribute('role','group')
  rail.setAttribute('aria-label','כלי קריאה')
  const items = node('div','',{className:'reader-rail-controls',id:'reader-rail-controls'})
  const toggle = iconTool('close','הסתרת כלי קריאה',() => {
    items.hidden = !items.hidden
    help.hidden=items.hidden
    state.railShortcuts.hidden=items.hidden || !document.body.classList.contains('reading-fullscreen')
    toggle.setAttribute('aria-expanded',String(!items.hidden))
    setToolLabel(toggle,items.hidden?'tools':'close',items.hidden?'הצגת כלי קריאה':'הסתרת כלי קריאה')
  })
  toggle.setAttribute('aria-expanded','true')
  toggle.setAttribute('aria-controls',items.id)
  const help = iconTool('help','עזרה בכלי הקריאה',() => {
    const content = readerDialog('עזרה בכלי הקריאה')
    const legend = node('ul','',{className:'reading-tool-grid reader-tool-legend'})
    for (const control of readerControls(state)) {
      const item = node('li','',{className:'icon-tool'})
      item.append(...control.children)
      legend.append(item)
    }
    content.append(legend)
  })
  help.setAttribute('aria-haspopup','dialog')
  state.railExit=iconTool('exit','יציאה ממסך מלא',()=>toggleFullscreen(state))
  state.railShortcuts=node('div','',{className:'reader-rail-shortcuts',hidden:true})
  state.railShortcuts.append(state.railExit,iconTool('home','בית',readerHome))
  rail.append(state.railShortcuts,toggle,help,items)
  state.rail = rail
  state.railControls = items

}

$('#reader-dialog-home').replaceChildren(readerIcon('home'))
$('#reader-dialog-home').onclick = readerHome
$('#reader-dialog-exit').replaceChildren(readerIcon('exit'))
$('#reader-dialog-exit').onclick = () => {
  toolsDialog.close()
  if (reader && document.body.classList.contains('reading-fullscreen')) protect(()=>toggleFullscreen(reader))
}
$('#share-site').onclick = () => protect(()=>shareContent({title:'קידומן',url:document.querySelector('link[rel=canonical]').href}))
$('.skip').onclick = event => {
  event.preventDefault()
  $('#main').focus()
}

window.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return
  if (document.body.classList.contains('reading-fullscreen')) {
    if (reader) protect(() => toggleFullscreen(reader))
  }
})

function applyPreferences() {
  applyDesign(preferences)
  $('#theme').value = preferences.theme
  $('#region').value = preferences.region
  for (const field of readFields) {
    const control = $('#' + field)
    if (control.type === 'checkbox') control.checked = preferences[field]
    else control.value = preferences[field]
  }
  if ($('#spacing-value')) $('#spacing-value').value = Math.round(Number($('#spacing').value) * 100) + '%'
  $('#dayInk').value = preferences.dayInk || '#000000'
  $('#nightInk').value = preferences.nightInk || '#ffffff'
  for (const swatch of readingSettings.querySelectorAll('[data-reader-paper]')) {
    const pressed = preferences.readingTheme === swatch.dataset.readerPaper &&
      (swatch.dataset.paperColor ?? '#000000') ===
        (preferences.readingTheme === 'night' ? preferences.nightPaper : preferences.dayPaper)
    swatch.setAttribute('aria-pressed',String(pressed))
  }
  $('#arrow-layout-field').hidden = preferences.arrows !== 'edge'
  $('#today').textContent = new Intl.DateTimeFormat('he-IL-u-ca-hebrew', {day:'numeric', month:'long', year:'numeric', timeZone:zone()}).format()
}

async function saveDesign(property) {
  const offset = reader && currentOffset(reader)
  await write('preferences',preferences)
  applyPreferences()
  if (!reader) return
  if (['addressStyle','vocalization'].includes(property)) jumpTo(reader,offset)
  if (['arrows','arrowLayout'].includes(property)) renderArrows(reader)
  if (property==='toolsSide') reader.region.dataset.toolsSide = preferences.toolsSide
  if (property==='width' || property==='toolsSide') positionArrows(reader)
  refreshReadingRail(reader)
}


let googleScript
function loadGoogle() {
  if (!googleScript) googleScript = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.onload = resolve
    script.onerror = () => reject(new Error('לא ניתן לטעון את כניסת Google. בדוק את החיבור ונסה שוב.'))
    document.head.append(script)
  })
  return googleScript
}

let googleButtonAt = 0
async function googleButton() {
  // The sign-in request behind a button lasts ten minutes, so a fresh button is left in place.
  if (Date.now() - googleButtonAt < 540000) return
  googleButtonAt = Date.now()
  const holder = $('#google-signin')
  holder.replaceChildren()
  try {
    const [{nonce, clientId}] = await Promise.all([googleChallenge(), loadGoogle()])
    google.accounts.id.initialize({
      client_id: clientId, nonce, ux_mode: 'popup', auto_select: false,
      callback: response => protect(async () => {
        googleButtonAt = 0
        if (!response.credential) { await syncUI('הכניסה עם Google בוטלה.'); return }
        try { await googleConnect(response.credential, nonce) }
        catch (error) { await syncUI(error.message); return }
        await syncNow()
        if (location.hash === '#continue' || reader && !reader.viewed) await show()
      })
    })
    google.accounts.id.renderButton(holder, {
      type: 'standard', theme: 'outline', size: 'large', text: 'signin_with', shape: 'rectangular',
      logo_alignment: 'center', locale: 'he', width: Math.min(400, Math.max(200, holder.clientWidth))
    })
  } catch (error) {
    googleButtonAt = 0
    holder.textContent = error.message || 'הכניסה עם Google לא זמינה כרגע.'
  }
}

async function syncUI(message) {
  const linked = await connection()
  $('#pair-form').hidden = Boolean(linked)
  $('#google-signin').hidden = Boolean(linked)
  $('#sync-actions').hidden = !linked
  const state = linked?.via === 'google' ? 'מחובר עם Google' + (linked.email ? ': ' + linked.email : '') + '.'
    : linked ? 'הדפדפן מחובר לקידומן במספר.' : ''
  $('#sync-state').textContent = [state, message].filter(Boolean).join(' ')
    || 'מתחברים עם אותו חשבון Google כמו בטלפון, והמשימות ומיקום הקריאה מסתנכרנים.'
  if (!linked && settings.open) protect(googleButton)
}

function syncNow() {
  if (!siteSync) siteSync = runSiteSync().finally(() => { siteSync = null })
  return siteSync
}

async function runSiteSync() {
  if (!await connection()) return
  await syncUI('מסנכרן…')
  try {
    const synced = await synchronize()
    if (synced) await syncBrowserReminders()
    const message = synced ? 'הסנכרון הושלם.' : undefined
    await syncUI(message)
    if (synced && reader?.dayButtons) await refreshStudyHeader(reader)
    if (synced && (location.hash === '#continue' || /^#tasks(?:\/|$)/.test(location.hash))) await show(false)
    return message
  } catch (error) {
    const message = error.message || 'הסנכרון לא הושלם.'
    await syncUI(message)
    return message
  } finally {
    if (location.hash === '#reminders') await refreshReminders(revision)
  }
}

function startAutomaticSync() {
  clearTimeout(syncTimer)
  if (navigator.onLine) protect(syncNow)
}

function scheduleSync() {
  clearTimeout(syncTimer)
  syncTimer = setTimeout(startAutomaticSync, 1400)
}

$('#prefs').onclick = () => {
  settings.showModal()
  protect(syncUI)
}
$('#pair-form').onsubmit = event => {
  event.preventDefault()
  protect(async () => {
    const input = $('#pair-code')
    const code = input.value.trim()
    const submit = event.currentTarget.querySelector('button')
    submit.disabled = true
    try { await pair(code); input.value = '' } catch (error) { await syncUI(error.message); return }
    finally { submit.disabled = false }
    await syncNow()
    if (location.hash === '#continue' || reader && !reader.viewed) await show()
  })
}
$('#sync-now').onclick = () => protect(async () => {
  await syncNow()
  if (location.hash === '#continue' || reader && !reader.viewed) await show()
})
$('#disconnect').onclick = () => protect(async () => {
  await disconnect()
  await syncUI()
  if (location.hash === '#reminders') await refreshReminders(revision)
})
$('#reading-prefs').onclick = () => { settings.close(); readingSettings.showModal() }
$('#spacing')?.addEventListener('input', event => {
  $('#spacing-value').value = Math.round(Number(event.target.value) * 100) + '%'
})
for (const field of [...readFields,'dayInk','nightInk']) {
  const input = $('#' + field)
  input.onchange = () => protect(async () => {
    preferences[field] = input.type === 'checkbox' ? input.checked
      : input.type === 'range' ? Number(input.value) : input.value
    await saveDesign(field)
  })
}
$('#automatic-ink').onclick = () => protect(async () => {
  preferences.dayInk = ''
  preferences.nightInk = ''
  await saveDesign('ink')
})
watchSystemTheme(applyPreferences)
for (const [selector, property] of [['#theme', 'theme'], ['#region', 'region']]) {
  $(selector).onchange = () => protect(async () => {
    preferences[property] = $(selector).value
    await write('preferences', preferences)
    applyPreferences()
    if (property === 'region') {
      dailyDate = localDate(zone())
      if (location.hash.startsWith('#daily')) {
        if (location.hash === '#daily') await show()
        else location.hash = 'daily'
      }
    }
  })
}
window.addEventListener('hashchange', () => protect(show))
window.addEventListener('online', startAutomaticSync)
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return
  protect(checkReminders)
  startAutomaticSync()
})
navigator.serviceWorker?.register('./sw.js').catch(() => {})
applyPreferences()
setInterval(() => protect(checkReminders),15000)
startAutomaticSync()
await protect(() => show(false))
await protect(checkReminders)
