const books='בראשית שמות ויקרא במדבר דברים יהושע שופטים ישעיהו ירמיהו יחזקאל הושע יואל עמוס עובדיה יונה מיכה נחום חבקוק צפניה חגי זכריה מלאכי תהילים תהלים משלי איוב רות איכה קהלת אסתר דניאל עזרא נחמיה'.split(' ')
books.push('שיר השירים',...['שמואל','מלכים','דברי הימים'].flatMap(b=>[b+' א',b+' ב']))
const letters='אבגדהוזחטיכלמנסעפצקרשת'
export function studyNumber(token) {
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
export function studyRef(value) {
  const clean=value.replace(/[\u0591-\u05bd\u05bf-\u05c7]/g,'').replace(/\.[a-z0-9]{2,5}$/i,'')
    .replace(/[_–—,:.\s-]+/g,' ').trim()
  const match=clean.match(new RegExp('(?:^| )('+books.join('|')+')[׳\x27]? (?:פרק )?(\\S+)(?: (?:פסוק )?(\\S+))?$'))
  if (!match) return
  const [,book,c,v]=match, chapter=studyNumber(c), verse=v&&studyNumber(v)
  if (!chapter || chapter>150 || v && (!verse || verse>176)) return
  return book+' '+chapter+(verse?':'+verse:'')
}


// Stable Siddur offsets follow source sections and can be out of reading order.
export function rowOffset(rows, offset) {
  let index = 0
  let closest = -Infinity
  for (let at = 0; at < rows.length; at++) {
    const candidate = rows[at].offset
    if (candidate <= offset && candidate >= closest) {
      closest = candidate
      index = at
    }
  }
  return index
}
