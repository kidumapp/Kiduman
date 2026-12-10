import {prayerClock, siddurDay} from './siddur-day.mjs?v=2'

export {prayerClock,siddurDay}
export const prayerNames = {
  shacharit:'שחרית', mincha:'מנחה', arvit:'ערבית', musaf:'מוסף',
  birkatHamazon:'ברכת המזון', meeinShalosh:'מעין שלוש', bedtimeShema:'קריאת שמע על המיטה',
  havdalah:'הבדלה ופיוטים', praiseBlessings:'ברכות השבח', mitzvahBlessings:'ברכות המצוות', travelPrayer:'תפילת הדרך'
}
export const weekdayPrayers = ['shacharit','mincha','arvit']
const requests = new Map()

function request(name, type) {
  if (!requests.has(name)) requests.set(name,(async()=>{
    const revision = /^(ashkenaz|sefard|mizrach)\.bin$/.test(name) ? '?v=3'
      : name.endsWith('-sources.bin') ? '?v=2' : ''
    const response = await fetch(new URL('./siddur-data/'+name+revision,import.meta.url))
    if (!response.ok) throw new Error('נתוני הסידור לא נטענו.')
    if (name.endsWith('.json')) return response.json()
    const decoded = new Response(response.body.pipeThrough(new DecompressionStream('gzip')))
    return type==='binary' ? new DataView(await decoded.arrayBuffer()) : decoded.json()
  })().catch(error=>{requests.delete(name);throw error}))
  return requests.get(name)
}

export const loadSiddurCalendar = () => request('calendar.bin','binary')

const publicRow = condition => condition.split('&').includes('congregation')
const amidahNames = ['Amidah','Amida','Mussaf']
const accentMarks = /[\u0591-\u05af]/gu
// Offsets in the shared Metsudah paragraph with its inline accents removed.
// Matched letter by letter to Leviticus 6:1–6, Miqra according to the Masorah.
const terumatHadeshen = '89009cb9534d0d7f7d0cdbe9b5654df2502bc2dc41da2708e9e70bd3ac2e1727'
const terumatAccents = [
  [9,"֥"], [17,"֖"], [27,"֥"], [40,"֤"], [53,"֙"], [65,"֣"], [73,"֔"], [77,"֥"], [86,"֖"],
  [94,"֑"], [98,"֣"], [107,"֡"], [112,"֩"], [120,"֨"], [137,"֤"], [151,"֙"], [156,"֙"], [167,"֔"],
  [175,"֥"], [189,"֖"], [194,"֥"], [212,"֨"], [222,"֜"], [228,"֣"], [233,"֗"], [250,"֮"], [258,"֣"],
  [274,"֒"], [281,"֣"], [294,"֗"], [304,"֨"], [312,"֥"], [318,"֛"], [331,"֖"], [348,"֑"], [357,"֕"],
  [363,"֖"], [390,"֙"], [402,"֔"], [411,"֖"], [421,"֣"], [430,"֑"], [440,"֤"], [453,"֙"], [457,"֙"],
  [465,"֣"], [478,"֔"], [487,"֖"], [505,"֨"], [523,"֤"], [539,"֙"], [542,"֣"], [551,"֔"], [559,"֨"],
  [566,"֧"], [577,"֛"], [583,"֖"], [593,"֣"], [604,"֑"], [614,"֤"], [622,"֙"], [625,"֙"], [632,"֔"],
  [642,"֥"], [650,"֖"], [660,"֥"], [678,"֗"], [686,"֛"], [695,"֥"], [712,"֖"], [717,"֥"]
]
const terumatSources = [
  ['Leviticus 6:1-6','ויקרא ו׳:א׳–ו׳'],
  ['Olat Reiyah, Korbanot 11-21','עולת ראיה על תרומת הדשן']
]

function amidahCondition(prayer, nusach, slot, original) {
  if (prayer==='mincha') {
    const [first,last] = {ashkenaz:[89,91],sefard:[109,116],mizrach:[56,68]}[nusach]
    if (slot>=first && slot<=last) return original+'&fast'
    if (nusach==='ashkenaz' && slot===92) return '!fast'
    if (nusach==='ashkenaz' && slot===93) return 'fast'
    const [start,end] = {ashkenaz:[60,62],sefard:[72,75],mizrach:[31,33]}[nusach]
    if (slot >= start && slot < end) return 'tishaBav'
    if (slot===end) return '!tishaBav'
    if (nusach==='ashkenaz' && slot>=65 && slot<=66) return 'fast'
    if (nusach==='sefard' && slot>=47 && slot<=48 || nusach==='mizrach' && slot>=17 && slot<=19) return 'fast&congregation'
    if (nusach==='ashkenaz' && slot===40) return 'never'
  }
  if (prayer==='shacharit') {
    if (nusach==='ashkenaz' && slot===39 || nusach==='sefard' && slot===47) return 'never'
    if (nusach==='mizrach' && slot>=18 && slot<=20) return 'fast&congregation'
  }
  if (prayer==='arvit') {
    if (nusach==='sefard' && slot===96 || nusach==='mizrach' && slot===60) return 'never'
    if (nusach==='sefard' && slot>=97 && slot<=120) return original+'&!motzaeiShabbat'
    if (nusach==='mizrach' && slot===61) return original+'&motzaeiShabbat'
    if (nusach==='mizrach' && slot===31) return 'tishaBav'
  }
  return original
}

const ashkenazPreparatorySections = [
  [86,'עקדת יצחק','Akedah'],
  [89,'לעולם יהא אדם','Morning Supplications'],
  [93,'קריאת שמע','The Shema'],
  [97,'אתה הוא עד שלא נברא העולם','Morning Supplications'],
  [99,'קרבנות','Korbanot'],
  [100,'פרשת הכיור','Korbanot'],
  [101,'תרומת הדשן','Korbanot'],
  [103,'פרשת התמיד','Korbanot'],
  [109,'פטום הקטורת','Incense Offering'],
  [118,'סדר המערכה','Korbanot'],
  [119,'אנא בכח','Korbanot'],
  [120,'ריבון העולמים','Korbanot'],
  [123,'איזהו מקומן','Eizehu Mekoman'],
  [132,'ברייתא דרבי ישמעאל','B\'raita d\'Rabi Yishmael'],
  [146,'קדיש דרבנן','Kaddish']
]

function appendTorahService(edition, nusach, day, key, data, mincha, heading, append) {
  const ashkenaz = nusach === 'ashkenaz', sefard = nusach === 'sefard'
  const morning = edition.shacharit
  const weekday = morning.find(([name,,rule])=>name==='Torah Reading' && rule==='regularTorah')[4]
  const part = (from,to) => append(weekday.slice(from,to),true)
  const kaddish = () => {
    if (ashkenaz) part(28,33)
    else if (sefard) append(edition.mincha[0][4].slice(23),true)
    else part(19,21)
  }
  const reading = (ref, aliyot=false) => {
    const [title,note,secondScroll,groups] = data.readings[ref]
    if (!aliyot) heading(title)
    if (note) append([['note',note]],true)
    groups.forEach((group,index)=>{
      if (secondScroll && (index===0 || index===secondScroll)) heading(index===0?'ספר ראשון':'ספר שני')
      if (aliyot) {
        heading(['כהן','לוי','שלישי','רביעי'][index], false)
        if (ashkenaz) part(15,21)
        else if (sefard) part(16,22)
        else part(9,16)
      }
      append(group.map(verse=>data.verses[verse]),true)
      if (aliyot) {
        if (ashkenaz) part(21,23)
        else if (sefard) part(22,24)
        else part(16,18)
      }
    })
  }
  heading(data.readings[key][0])
  if (!mincha && ashkenaz && day.includes('hallel')) kaddish()
  if (ashkenaz || sefard) part(3,ashkenaz?10:11)
  else {
    if (day.includes('tachanun')) part(1,4)
    else part(4,6)
    part(6,9)
  }
  reading(key,true)
  if (key==='tisha') { kaddish(); reading('haftarahTisha') }
  else if (mincha && (ashkenaz || sefard)) reading('haftarahFast')
  else if (!mincha) kaddish()
  if (ashkenaz) { part(33,36); part(42,weekday.length) }
  if (sefard) {
    part(31,34)
    if (!key.startsWith('rosh')) {
      const returning = morning.find(([name])=>name==='Returning Sefer Torah')
      if (returning) append(returning[4].slice(4,11),true)
    }
  }
  if (mincha) kaddish()
  if (key==='purim') append([['note','לאחר הקריאה וחצי קדיש קוראים את המגילה.']],true)
}

// Paragraph and contents boundaries in the bundled morning prayer editions.
const morningParagraphs = {
  sefard: {section:'Hodu', breaks:[7,8,9,14,16,20,22,26,30,33,37,38], anchors:[12,18,24,28]},
  ashkenaz: {section:'Pesukei Dezimra', breaks:[11,16,18,21,22,24,27,30,34,35], anchors:[10,20,23,25]},
  mizrach: {section:"Pesukei D'Zimra", breaks:[2,4,7,8,10,12,14,15,16], anchors:[1,5,9,11]}
}
const morningContents = ['ברוך שאמר','אשרי','הללויה הללו את ה׳ מן השמים','הללו אל בקדשו']

// Inclusive row ranges for each bundled Mussaf edition.
const musafRows = {
  ashkenaz: {
    rosh:[67,75,[[12,20],[35,36],[46,64]],[21,22],[37,42]],
    chol:[131,139,[[11,33],[103,103],[108,109],[113,128]],[34,36]]
  },
  sefard: {
    rosh:[29,39,[[8,10],[19,20],[26,26]],[11,11],[21,23]],
    chol:[89,99,[[7,12],[78,80],[83,84],[87,87]],[13,13]]
  },
  mizrach: {
    rosh:[35,41,[[7,7],[16,16],[21,33]],null,[17,19]],
    chol:[51,57,[[6,9],[35,35],[37,49]]]
  }
}
const inRange = (index, range) => range && index >= range[0] && index <= range[1]

export function projectPrayer(edition, nusach, prayer, day, options) {
  const result = []
  const service = prayer==='musaf' ? 'shacharit' : prayer
  const {publicPrayer,meal,expanded,torah}=options
  const reading = torah && publicPrayer && prayer!=='musaf' ? day.torahReading(nusach) : ''
  const torahService=publicPrayer && prayer!=='musaf' &&
    (Boolean(reading) || edition[service].some(([name,,condition])=>name==='Torah Reading' && day.includes(condition)))
  const includes = condition => condition.split('&').every(value=>{
    if (value==='note') return true
    if (value==='torahService') return torahService
    if (value==='mealWedding') return meal==='wedding'
    if (value==='mealBrit') return meal==='brit'
    if (value==='mealSpecial') return meal==='wedding' || meal==='brit'
    if (value.startsWith('!meal')) return !includes(value.slice(1))
    return day.includes(value)
  })
  for (const [sectionIndex,[name,label,condition,optional,rows]] of edition[service].entries()) {
    const specialSection = reading && name==='Torah Reading'
    if (specialSection && condition!==(reading.startsWith('rosh')?'rosh':'regularTorah')) continue
    if (prayer==='musaf' && name!=='Mussaf' || !specialSection && !includes(condition) || name==='Returning Sefer Torah' && !torahService) continue
    if (name==='Beit Yaakov' && nusach!=='mizrach' && ['rosh','chanukah','chol'].some(includes)) continue
    const mizrachArvitOpening = service==='arvit' && nusach==='mizrach' && name==='Barchu'
    if (!publicPrayer && !mizrachArvitOpening && (name.includes('Kaddish') || name==='Barchu' || name.includes('Torah Reading') || name==='Returning Sefer Torah')) continue
    if (["Additions for Motza'ei Shabbat",'Motzaei Shabbat'].includes(name) && !day.includes('motzaeiShabbat')) continue
    let order = 0
    const position = () => sectionIndex * 2048 + order++
    const heading = (text,toggle) => result.push({text,heading:true,stable:position(),toggle,sectionName:name})
    const morning = prayer==='shacharit' && morningParagraphs[nusach]?.section===name ? morningParagraphs[nusach] : null
    const append = (body, includePublic=publicPrayer, start=0, torahRows=false) => body.forEach((row,index)=>{
      const stable=position()
      if (nusach==='ashkenaz' && name==='Preparatory Prayers' &&
          inRange(start+index,[121,122]) && !includes('rosh')) return
      let [rule,text,noteRanges,wedding]=typeof row==='string'?['',row]:row
      if (meal==='wedding' && wedding!==undefined) {text=wedding;noteRanges=null}
      const note=rule.split('&').includes('note')
      if (!torahRows && (name==='Amidah' || name==='Amida') && !rule.split('&').includes('never')) rule=amidahCondition(service,nusach,start+index,rule)
      if (!day.includes('repentance')) {
        const normalized=text.replace(/[\u0591-\u05bd\u05bf-\u05c7]/gu,'')
        if ((note || ['אם ','בכל השנה','בעשי','בעשרת ימי תשובה'].some(prefix=>normalized.startsWith(prefix))) &&
            (normalized.includes('בעשי') || normalized.includes('עשרת ימי תשובה'))) return
        const ordinary=text.replace(/\s*\([^()]*בעש[י״"׳']+[^()]*\)/gu,'')
        if (ordinary!==text) {text=ordinary; noteRanges=null}
        if (publicRow(rule) && text.includes('בעשי')) {text=text.slice(0,text.indexOf('בעשי')).trim();noteRanges=null}
      }
      if (!text || !includes(rule) || publicRow(rule) && !includePublic) return
      const subsection = nusach==='ashkenaz' && service==='shacharit' && name==='Preparatory Prayers'
        ? ashkenazPreparatorySections.findLast(([from])=>start+index>=from) : undefined
      const contentsTitle = morning && !note ? morningContents[morning.anchors.indexOf(start+index)] : undefined
      const paragraphStart = morning && !note && (Boolean(contentsTitle) || morning.breaks.includes(start+index))
      result.push({text,stable,note,noteRanges,contentsTitle,paragraphStart,sectionName:torahRows ? 'Torah Reading' : subsection?.[2] || name,sectionHeading:subsection?.[1],
        rain:rule==='mentionRain'||rule==='askRain'})
    })
    if (specialSection || reading && service==='mincha' && amidahNames.includes(name)) {
      order = 1024
      appendTorahService(edition,nusach,day,reading,torah,service==='mincha',
        (text,showInContents=true)=>result.push({text,heading:true,showInContents,stable:position(),sectionName:'Torah Reading'}),
        (body)=>append(body,true,0,true))
      if (specialSection) continue
      order = 0
    }
    const part = (from,to,title,includePublic=publicPrayer)=>{
      heading(title)
      append(rows.slice(from,to),includePublic,from)
    }
    if (mizrachArvitOpening) {
      if (day.includes('rosh')) {
        order = 1
        part(1,3,'ברכי נפשי')
      }
      if (publicPrayer) {
        order = 4
        part(3,rows.length,label)
      }
      continue
    }
    const expandable = optional || name.includes('Korbanot') || ['Offerings','Incense Offering'].includes(name) || name.startsWith('VeYir')
    const open = !expandable || expanded.has(name)
    const minchaEnding = service==='mincha' && (name==='Tachanun' || name==='Vidui') && !day.includes('tachanun')
    heading(minchaEnding ? 'סיום התפילה' : label,expandable ? name : undefined)
    if (service==='mincha' && ['Korbanot','Offerings'].includes(name)) {
      const sefard=nusach==='sefard', ashrei=sefard?22:11, kaddish=sefard?23:14
      if (rows.length<=kaddish) { if (open) append(rows); continue }
      if (open) {
        if (!sefard) { part(1,2,'לשם ייחוד');part(2,3,'למנצח על הגיתית') }
        part(sefard?0:3,sefard?3:4,'פרשת התמיד')
        part(sefard?3:4,sefard?13:ashrei,'פטום הקטורת')
        if (sefard) part(13,ashrei,'תפילת רבי נחוניא בן הקנה')
      } else order += sefard ? 25 : 14
      part(ashrei,kaddish,'אשרי')
      if (publicPrayer && !reading) part(kaddish,rows.length,'חצי קדיש')
      continue
    }
    if (!open) continue
    if (service==='arvit' && nusach==='ashkenaz') {
      if (name==='Motzaei Shabbat' && publicPrayer) {
        const halfKaddish = edition.arvit.find(([section])=>section==='Half Kaddish')
        if (halfKaddish) {
          append(halfKaddish[4],true)
        }
      }
      if (name==='Kaddish Shalem') {
        order++
        append(rows.slice(1))
        continue
      }
    }
    if (name==='Mussaf') {
      const [prayerEnd,afterPrayer,publicRanges,silentRange,hanukkahRange] = musafRows[nusach][condition]
      const dateAllows = index => !inRange(index,hanukkahRange) || includes('chanukah')
      append(rows.slice(0,afterPrayer).map((row,index)=>
        dateAllows(index) && !publicRanges.some(range=>inRange(index,range)) ? row : ''),false)
      if (publicPrayer) {
        const key = 'repetition:Mussaf'
        const repeat = expanded.has(key)
        order = 512
        heading(repeat ? 'חזרת הש״ץ' : 'להציג חזרת הש״ץ?',key)
        if (repeat) {
          append(rows.slice(0,prayerEnd).map((row,index)=>
            dateAllows(index) && !inRange(index,silentRange) ? row : ''),true)
        }
      }
      order = 1 + afterPrayer
      append(rows.slice(afterPrayer).map((row,index)=>{
        const publicEnding = nusach==='sefard' && index===4 ||
          nusach==='mizrach' && (condition==='chol' ? index===1 : index<=6)
        return publicPrayer || !publicEnding ? row : ''
      }),publicPrayer,afterPrayer)
      continue
    }
    if (name==='Returning Sefer Torah' && nusach==='sefard') {
      order += 3
      append(rows.slice(3),publicPrayer,3)
      continue
    }
    if (name==='Song of the Day' && rows.length>=4 && nusach==='sefard') {
      append(rows.slice(0,3))
      heading('הושיענו')
      const friday = edition.shacharit.find(section=>section[0]===name && section[2]==='!rosh&weekday6')
      append([Array.isArray(rows[3]) ? friday?.[4][3] ?? rows[3] : rows[3],...rows.slice(4)])
      continue
    }
    if (service==='shacharit' && name==='Korbanot (Israel)' && rows.length===19) {
      part(0,1,'קוה אל ה׳');part(1,2,'אין כאלהינו');part(2,5,'פטום הקטורת');part(5,7,'דברי חז״ל')
      if (publicPrayer) {part(7,15,'קדיש דרבנן');part(15,19,'ברכו')}
      continue
    }
    if (nusach==='sefard' && service==='shacharit' && ['Morning Prayer','Korbanot'].includes(name)) {
      const offerings=name==='Korbanot'
      const starts=offerings?[0,2,4,10,20,21,23,24,26]:[0,4,8,12]
      const titles=offerings?['פרשת הכיור','תרומת הדשן','פרשת התמיד','פטום הקטורת','סדר המערכה','תפילת רבי נחוניא בן הקנה','ריבון העולמים','קרבן ראש חודש','איזהו מקומן']
        :['עקדת יצחק','לעולם יהא אדם','שמע ישראל','אתה הוא עד שלא נברא העולם']
      starts.forEach((start,index)=>{if (start<rows.length && (!offerings || start!==24 || includes('rosh'))) part(start,starts[index+1]??rows.length,titles[index])})
      continue
    }
    if (reading && service==='mincha' && name==='Ashrei') { append(rows.slice(0,1)); continue }
    const amidah=amidahNames.includes(name)
    append(rows,publicPrayer && (!amidah || service==='arvit'))
    if (amidah && publicPrayer && service!=='arvit' && rows.some(row=>Array.isArray(row)&&publicRow(row[0]))) {
      const key='repetition:'+name
      const repeat=expanded.has(key)
      heading(repeat?'חזרת הש״ץ':'להציג חזרת הש״ץ?',key)
      if (repeat) {
        const end = rows.findIndex(row=>/^א?ל[הו]+י[.,]?\s+נצ[וו]?ר/u.test(
          (typeof row==='string'?row:row[1]).replace(/[\u0591-\u05bd\u05bf-\u05c7]/gu,'')))
        append(end<0 ? rows : rows.slice(0,end),true)
      }
    }
  }
  return result
}

export function displayPrayerRow(row, accents) {
  const body=row.replaceAccents ? row.text.replace(accentMarks,'') : row.text
  let from=0, value=''
  if (accents) {
    for (const [position,mark] of row.accents || []) {
      value += body.slice(from,position)+mark
      from=position
    }
    return value+body.slice(from)
  }
  return row.text.replace(accents === false ? accentMarks : /$^/gu,'')
}

async function digest(value) {
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))
  return Array.from(new Uint8Array(bytes),byte=>byte.toString(16).padStart(2,'0')).join('')
}

export async function bundledPrayer(nusach, prayer, day, options) {
  const [edition,links,travel,torah] = await Promise.all([request(nusach+'.bin'),request(nusach+'-sources.bin'),
    prayer==='travelPrayer'?request('travel.json'):null,
    options.publicPrayer && prayer!=='musaf' && day.torahReading?.(nusach) ? request('torah-readings.json') : null])
  const journey=travel?.[nusach]
  const rows=journey ? [{text:journey.text,stable:0}] : projectPrayer(edition,nusach,prayer,day,{...options,torah})
  await Promise.all(rows.map(async row=>{
    if (row.heading || row.note) return
    const key=await digest(row.text)
    if (key===terumatHadeshen) {
      row.linkedSources=terumatSources
      row.accents=terumatAccents
      row.replaceAccents=true
    } else if (links[key]) [row.linkedSources,row.accents]=links[key]
  }))
  return {rows, version:journey?.version || edition.source.versionTitle,license:journey?.license || edition.source.license,
    torahSource:torah?.source,sourceRef:journey?.ref || edition.source.title,
    hasAccents:rows.some(row=>row.accents?.length || /[\u0591-\u05af]/u.test(row.text))}
}
