// Paste into a private Google Apps Script project. Configure Script Properties
// FOLDER_ID and GROUP_EMAIL (one Google Group). Run setupStudyFolder once.
// Existing files are indexed silently. No sharing permissions are changed.
function studySettings_() {
  const store = PropertiesService.getScriptProperties()
  const id = (store.getProperty('FOLDER_ID') || '').trim()
  const email = (store.getProperty('GROUP_EMAIL') || '').trim()
  if (!/^[A-Za-z0-9_-]+$/.test(id) || !/^[^\s,;@<>]+@[^\s,;@<>]+\.[^\s,;@<>]+$/.test(email))
    throw new Error('יש להגדיר מזהה תיקייה וכתובת אחת של קבוצת Google')
  return {store,id,email}
}
function setupStudyFolder() {
  scanStudyFolder_(true)
  if (!ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()==='checkStudyFolder'))
    ScriptApp.newTrigger('checkStudyFolder').timeBased().everyMinutes(15).create()
}
function checkStudyFolder() { scanStudyFolder_(false) }

function scanStudyFolder_(setup) {
  const lock=LockService.getScriptLock()
  if (!lock.tryLock(1000)) return
  try {
    const {store,id,email}=studySettings_()
    const binding=JSON.stringify([id,email])
    if (!setup && store.getProperty('studyBinding')!==binding)
      throw new Error('ההגדרות השתנו. יש להפעיל שוב את setupStudyFolder')
    if (setup) store.deleteProperty('studyBinding')
    const files=DriveApp.getFolderById(id).getFiles()
    const known=store.getProperties()
    let count=0
    while (files.hasNext()) {
      const file=files.next()
      const key='seen:'+id+':'+file.getId()
      if (known[key]) continue
      if (!setup) {
        if (count>=20 || MailApp.getRemainingDailyQuota()<1) break
        const name=file.getName().replace(/[\r\n]/g,' ')
        const ref=studyRef(name)
        const body=[name,file.getUrl()]
        if (ref) body.push('לימוד בקידומן · '+ref,'https://kidumapp.github.io/Kiduman/#read/'+encodeURIComponent(ref))
        MailApp.sendEmail(email,'קובץ לימוד חדש בקבוצה',body.join('\n'))
        count++
      }
      store.setProperty(key,'1')
    }
    if (setup) store.setProperty('studyBinding',binding)
  } finally {lock.releaseLock()}
}
const books='בראשית שמות ויקרא במדבר דברים יהושע שופטים ישעיהו ירמיהו יחזקאל הושע יואל עמוס עובדיה יונה מיכה נחום חבקוק צפניה חגי זכריה מלאכי תהילים תהלים משלי איוב רות איכה קהלת אסתר דניאל עזרא נחמיה'.split(' ')
books.push('שיר השירים',...['שמואל','מלכים','דברי הימים'].flatMap(b=>[b+' א',b+' ב']))
const letters='אבגדהוזחטיכלמנסעפצקרשת'
function number(token) {
  if (/^[1-9]\d{0,2}$/.test(token)) return Number(token)
  const plain=token.replace(/['"׳״]/g,'')
  if (!plain || !/^[א-ת]{1,3}$/.test(plain)) return
  const values=[...plain].map(c=>letters.indexOf(c)+1)
  if (values.some(v=>!v)) return
  const sum=values.reduce((s,v)=>s+(v<=9?v:v<=18?(v-9)*10:(v-18)*100),0)
  const canonical=(sum>=100?letters[17+Math.floor(sum/100)]:'')+
    (sum%100===15?'טו':sum%100===16?'טז':
      (sum%100>=10?letters[8+Math.floor(sum%100/10)]:'')+(sum%10?letters[sum%10-1]:''))
  if (canonical===plain) return sum
}
function studyRef(value) {
  const clean=value.replace(/[\u0591-\u05bd\u05bf-\u05c7]/g,'').replace(/\.[a-z0-9]{2,5}$/i,'')
    .replace(/[_–—,:.\s-]+/g,' ').trim()
  const match=clean.match(new RegExp('(?:^| )('+books.join('|')+')[׳\x27]? (?:פרק )?(\\S+)(?: (?:פסוק )?(\\S+))?$'))
  if (!match) return
  const [,book,c,v]=match, chapter=number(c), verse=v&&number(v)
  if (!chapter || chapter>150 || v && (!verse || verse>176)) return
  return book+' '+chapter+(verse?':'+verse:'')
}
