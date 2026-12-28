import {prayerClock, siddurDay} from './siddur-day.mjs?v=7'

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
      : name==='torah-readings.json' ? '?v=2' : name==='fast-selichot.json' ? '?v=3' : name.endsWith('-sources.bin') ? '?v=2' : ''
    const response = await fetch(new URL('./siddur-data/'+name+revision,import.meta.url))
    if (!response.ok) throw new Error('נתוני הסידור לא נטענו.')
    if (name.endsWith('.json')) return response.json()
    const decoded = new Response(response.body.pipeThrough(new DecompressionStream('gzip')))
    return type==='binary' ? new DataView(await decoded.arrayBuffer()) : decoded.json()
  })().catch(error=>{requests.delete(name);throw error}))
  return requests.get(name)
}

export const loadSiddurCalendar = () => request('calendar.bin','binary')

const shirHamaalot = "שִׁיר הַמַּעֲלוֹת. בְּשׁוּב יְהוָה אֶת שִׁיבַת צִיּוֹן הָיִינוּ כְּחֹלְמִים. אָז יִמָּלֵא שְׂחוֹק פִּינוּ וּלְשׁוֹנֵנוּ רִנָּה אָז יֹאמְרוּ בַגּוֹיִם הִגְדִּיל יְהוָה לַעֲשׂוֹת עִם אֵלֶּה. הִגְדִּיל יְהוָה לַעֲשׂוֹת עִמָּנוּ הָיִינוּ שְׂמֵחִים. שׁוּבָה יְהוָה אֶת שְׁבִיתֵנוּ כַּאֲפִיקִים בַּנֶּגֶב. הַזֹּרְעִים בְּדִמְעָה בְּרִנָּה יִקְצֹרוּ. הָלוֹךְ יֵלֵךְ וּבָכֹה נֹשֵׂא מֶשֶׁךְ הַזָּרַע בֹּא יָבֹא בְרִנָּה נֹשֵׂא אֲלֻמֹּתָיו."

const publicRow = condition => condition.split('&').includes('congregation')
const fastTitles = {gedalia:'צום גדליה',tevet:'עשרה בטבת',esther:'תענית אסתר',tamuz:'שבעה עשר בתמוז'}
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

const torahBlessingsTitle = 'ברכות העולה לתורה'
const torahBlessingRows = {ashkenaz:[15,23],sefard:[16,24],mizrach:[9,18]}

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
  const reading = (ref, aliyot=false, showTitle=true) => {
    const [title,note,secondScroll,groups] = data.readings[ref]
    if (!aliyot && showTitle) heading(title)
    if (note) append([['note',note]],true)
    groups.forEach((group,index)=>{
      if (secondScroll && (index===0 || index===secondScroll)) heading(index===0?'ספר ראשון':'ספר שני')
      if (aliyot) heading(['כהן','לוי','שלישי','רביעי'][index], false)
      append(group.map(verse=>data.verses[verse]),true)
    })
  }
  heading(data.readings[key][0])
  if (!mincha && ashkenaz && day.includes('hallel')) kaddish()
  if (ashkenaz || sefard) {
    if (!mincha && day.torahSupplication) part(1,2)
    part(3,ashkenaz?10:11)
  }
  else {
    if (day.includes('tachanun')) { if (!mincha) part(1,4) }
    else part(4,6)
    part(6,9)
  }
  heading(torahBlessingsTitle)
  part(...torahBlessingRows[nusach])
  reading(key,true)
  if (key==='tisha') { kaddish(); reading('haftarahTisha') }
  else if (mincha && (ashkenaz || sefard)) {
    heading('הגבהה וגלילה')
    part(ashkenaz?33:31,ashkenaz?36:34)
    heading(data.readings.haftarahFast[0])
    heading('ברכה לפני ההפטרה')
    append(data.fastHaftarahBlessings.slice(0,1),true)
    reading('haftarahFast',false,false)
    heading('ברכות לאחר ההפטרה')
    append(data.fastHaftarahBlessings.slice(1),true)
  }
  else if (!mincha) kaddish()
  if (mincha) heading('החזרת ספר תורה')
  if (ashkenaz) { if (!mincha) part(33,36); part(42,weekday.length) }
  if (sefard) {
    if (!mincha) part(31,34)
    if (!key.startsWith('rosh')) {
      const returning = morning.find(([name])=>name==='Returning Sefer Torah')
      if (returning) append(returning[4].slice(4,11),true)
    }
  }
  if (mincha) {
    if (!ashkenaz && !sefard) append(data.fastReturnMizrach,true)
    heading('חצי קדיש')
    kaddish()
  }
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

function musafSeason(row, rain) {
  if (typeof row !== 'string') return row
  const combined = row.match(/^בקיץ: (.+) בחורף: (.+)$/u)
  if (combined) return combined[rain ? 2 : 1]
  const single = row.match(/^(בקיץ|בחורף) (?:- )?(.+)$/u) || row.match(/^(בקיץ|בחורף): (.+)$/u)
  return single ? (single[1]==='בחורף')===rain ? single[2] : '' : row
}

function roshMusafRow(row, day) {
  if (typeof row === 'string' || !row[2] || !/בשנת העיבור|בשנה מעוברת/u.test(row[1])) return row
  const text = row[1].replace('פֶּשַׁע).','פֶּשַׁע.')
  if (day.includes('musafAtonement')) return [row[0],text,row[2]]
  return [row[0],text.replace(/[.,] (?:בשנת העיבור|בשנה מעוברת)[^.]+\./u,'.')]
}

function cholMusafRow(rows,nusach,day,index,repetition) {
  const row = rows[index]
  const sukkot = day.sukkotDate
  const hoshana = sukkot===21
  const text = value => typeof value==='string' ? value : value[1]
  const term = () => text(row).replace(/^(?:לפסח -|סוכות -|בפסח:|בסוכות:) /u,'')
  if (nusach==='ashkenaz') {
    if (inRange(index,[11,31]) && (hoshana ? index>=21 : index<=21)) return ''
    if (index===28 || index===30) return ''
    if (index===38) return text(row).replace(/ לשבת: .*? וּ /u,' ')
    if (index===48) return text(row).replace(/ לשבת .*? וְ /u,' ')
    if ([40,42,49,51].includes(index)) return (index===42 || index===51)===Boolean(sukkot) ? term() : ''
    if (inRange(index,[39,44]) || inRange(index,[50,52]) || inRange(index,[54,72]) ||
        index===75 || inRange(index,[94,98])) return ''
    if (index===73) return sukkot ? '' : row
    const formula = () => text(rows[70]).replace(/ בשבועות .*? וּשְׁנֵי תְמִידִים/u,' וּשְׁנֵי תְמִידִים')
    if (index===74) return sukkot ? '' : formula()
    if (inRange(index,[76,93])) {
      const last = 77+3*(sukkot-16)
      if (index===last || !day.israel && index===last-3) return row
      return index===last+1 ? formula() : ''
    }
    if (index===99) return text(row).replace(/ לשבת .*? מֶלֶךְ/u,' מֶלֶךְ')
    if (index===100) return text(row).replace(/ לשבת .*? קַדְּשֵׁנוּ/u,' קַדְּשֵׁנוּ')
      .replace(/ לשבת .*? בְּשמְחָה/u,' בְּשמְחָה').replace(' שַׁבָּת וּ ',' ')
    if (index===101) return text(row).replace(' הַשַּׁבָּת וְ ',' ')
    if (index===103 || index===114 || index===115 || index===116) return ''
    return row
  }
  if (nusach==='sefard') {
    if (inRange(index,[8,11]) && (hoshana ? index>=10 : index<=9)) return ''
    if (index===15 || index===20 || index===22 || index===76) return text(row).replace(/\([^)]*(?:לשבת|בשבת)[^)]*\)/gu,'').replace(/ {2,}/gu,' ').trim()
    if ([16,18,23,25].includes(index)) return (index===18 || index===25)===Boolean(sukkot) ? term() : ''
    if (index===26) return text(row).slice(text(row).indexOf('נַעֲשֶׂה'))
    if ([17,19,24].includes(index) || inRange(index,[27,41]) || inRange(index,[44,46]) ||
        inRange(index,[70,74])) return ''
    if (inRange(index,[42,43])) return sukkot ? '' : row
    if (inRange(index,[47,69])) {
      const last = 47+4*(sukkot-16)
      return index===last || !day.israel && index===last-4 || index===last+1 ? row : ''
    }
    if (index===81 && repetition) return ''
    return row
  }
  if (index===6 || index===7 || index===13 || inRange(index,[29,31])) return ''
  if (index===12) return text(row).replace(/ בשבת \([^)]*\)/u,' ')
  if (index===21) return text(row).replace(/ בשבת .*? וְ /u,' ')
  if (index===14 || index===16) return (index===16)===Boolean(sukkot)
    ? term().replace(/, אֶת יוֹם ביו"ט מוסיף .*?,/u,',') : ''
  if (index===22 || index===24) return (index===24)===Boolean(sukkot) ? term() : ''
  if ([15,17,23,25].includes(index)) return ''
  if (index===26) return text(row).replace(/ וְיוֹם ביו"ט מוסיף .*?,/u,',')
  return row
}

export function projectPrayer(edition, nusach, prayer, day, options) {
  const result = []
  const service = prayer==='musaf' ? 'shacharit' : prayer
  const {publicPrayer,meal,expanded,torah,fastSelichot,kinot,hoshanot}=options
  const sourceNusach = nusach==='mizrach' ? 'mizrach' : 'ashkenaz'
  const kinotSections = day.includes('tishaBav') ? kinot?.[sourceNusach][prayer] : null
  const hoshanaIndex = day.hoshanotIndex(nusach)
  const hoshanotSections = hoshanaIndex<0 ? null : hoshanaIndex===7
    ? hoshanot?.[sourceNusach].rabba : hoshanot?.[sourceNusach].daily[hoshanaIndex]
  function appendSeasonal(title,sections,slot) {
    if (!sections?.length) return
    let stable = slot*2048
    result.push({text:title,heading:true,stable:stable++,sectionName:title})
    for (const [heading,rows,condition] of sections) {
      if (condition && !day.includes(condition)) continue
      const visible = rows.filter(row=>typeof row==='string' || publicPrayer || !publicRow(row[0]))
      if (heading && visible.length) result.push({text:heading,heading:true,stable:stable++,sectionName:title})
      for (const row of visible) {
        const [rule,text] = typeof row==='string' ? ['',row] : row
        result.push({text,stable:stable++,note:rule.split('&').includes('note'),sectionName:title})
      }
    }
  }
  const addKinot = () => appendSeasonal(prayer==='arvit'?'איכה וקינות לליל תשעה באב':'קינות לשחרית של תשעה באב',kinotSections,101)
  const addHoshanot = () => appendSeasonal(hoshanaIndex===7?'הושענא רבה':'הושענות',hoshanotSections,102)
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
  const selichot = publicPrayer && prayer==='shacharit' && day.fastName
    ? fastSelichot?.orders?.[nusach]?.[day.fastName] : null
  const inlineWesternSelichot = selichot && nusach!=='mizrach' && day.fastName!=='gedalia'
  function addSelichot() {
    if (!selichot) return
    const title='סליחות ל'+fastTitles[day.fastName]
    // A dedicated stable range and explicit source order, independent of base row filters.
    let stable=103*2048+1500
    result.push({text:title,heading:true,stable:stable++,sectionName:title})
    for (const [heading,rows] of selichot) {
      if (heading) result.push({text:heading,heading:true,stable:stable++,sectionName:title})
      for (const row of rows) {
        const [rule,text]=typeof row==='string'?['',row]:row
        result.push({text,stable:stable++,note:rule==='note',sectionName:title})
      }
    }
  }
  if (selichot && nusach!=='mizrach' && day.fastName==='gedalia') addSelichot()
  let finishSefardTachanun = null
  for (const [sectionIndex,[name,label,condition,optional,rows]] of edition[service].entries()) {
    if (service==='mincha' && nusach==='sefard' && name.startsWith('Avinu Malk') && day.includes('tishaBav')) continue
    if (inlineWesternSelichot && nusach==='ashkenaz' && name==='Vidui and 13 Middot') continue
    if (kinotSections && prayer==='shacharit' && nusach!=='mizrach' &&
        (nusach==='ashkenaz' ? name==='Ashrei' : name==='Ashrei' && condition==='!rosh')) addKinot()
    if (kinotSections && prayer==='arvit' && nusach==='ashkenaz' && name==='Alenu') addKinot()
    if (kinotSections && prayer==='arvit' && nusach==='mizrach' && name==='Alenu') continue
    const specialSection = reading && name==='Torah Reading'
    if (specialSection && condition!==(reading.startsWith('rosh')?'rosh':'regularTorah')) continue
    if (prayer==='musaf' && name!=='Mussaf' || !specialSection && !includes(condition) || name==='Returning Sefer Torah' && !torahService) continue
    if (name==='Beit Yaakov' && nusach!=='mizrach' && ['rosh','chanukah','chol','purim','tishaBav'].some(includes)) continue
    const mizrachArvitOpening = service==='arvit' && nusach==='mizrach' && name==='Barchu'
    if (!publicPrayer && !mizrachArvitOpening && (name.includes('Kaddish') || name==='Barchu' || name.includes('Torah Reading') || name==='Returning Sefer Torah')) continue
    if (["Additions for Motza'ei Shabbat",'Motzaei Shabbat'].includes(name) && (!day.includes('motzaeiShabbat') || kinotSections && prayer==='arvit')) continue
    let order = 0
    const position = () => sectionIndex * 2048 + order++
    const heading = (text,toggle) => result.push({text,heading:true,stable:position(),toggle,sectionName:name})
    const morning = prayer==='shacharit' && morningParagraphs[nusach]?.section===name ? morningParagraphs[nusach] : null
    const append = (body, includePublic=publicPrayer, start=0, torahRows=false) => body.forEach((row,index)=>{
      const stable=position()
      if (nusach==='ashkenaz' && name==='Preparatory Prayers' &&
          inRange(start+index,[121,122]) && !includes('rosh')) return
      if (kinotSections && prayer==='arvit' && name==='Amidah' &&
          (nusach==='sefard' && start+index>=103 || nusach==='mizrach' && start+index>=59)) return
      let [rule,text,noteRanges,wedding]=typeof row==='string'?['',row]:row
      const rowIndex = start+index
      if (name==='birkatHamazon') {
        const ashkenaz = nusach==='ashkenaz', sefard = nusach==='sefard'
        const zimunStart = sefard ? 2 : 4
        const zimunEnd = ashkenaz ? 20 : sefard ? 17 : 15
        if (ashkenaz && rowIndex===0) return
        if ((ashkenaz && rowIndex===1) || (sefard && rowIndex===0)) {
          // Tachanun is also omitted at a wedding or brit meal on an ordinary weekday.
          const shir = meal==='wedding' || meal==='brit' || !day.includes('tachanun')
          const label = shir ? 'שיר המעלות' : 'על נהרות בבל'
          result.push({text:label,heading:true,stable:sectionIndex*2048+800,sectionName:label})
          if (shir) { text=shirHamaalot; noteRanges=null }
        }
        if (rowIndex>=zimunStart && rowIndex<zimunEnd) {
          const optionalZimun = meal!=='wedding' && meal!=='brit'
          // Toggling reverses the initial state, which follows the zimun preference.
          const open = !optionalZimun || Boolean(publicPrayer)!==expanded.has('zimun')
          if (rowIndex===zimunStart)
            result.push({text:'זימון',heading:true,stable:sectionIndex*2048+801,sectionName:'זימון',
              ...(optionalZimun ? {toggle:'zimun',open} : {})})
          if (!open) return
          if (optionalZimun) {
            if (sefard && rowIndex>=10) return
            rule=noteRanges?.length ? 'note' : ''
          }
        }
        // Close the zimun section before the first blessing.
        if (rowIndex===zimunEnd)
          result.push({text:'ברכת הזן',heading:true,stable:sectionIndex*2048+802,sectionName:'ברכת הזן'})
      }
      const plain = text.replace(/[\u0591-\u05bd\u05bf-\u05c7]/gu,'').trim()
      if (['The Shema','Blessings of the Shema'].includes(name) && publicPrayer && (service==='shacharit' || service==='arvit') &&
          (plain==='יחיד אומר' || /^אל מלך נאמן[:.]?$/.test(plain))) return
      if (['The Shema','Blessings of the Shema'].includes(name) && nusach!=='mizrach' &&
          !publicPrayer && /^יהוה אלהיכם אמת[:.]?$/.test(plain)) return
      if (!torahRows && name==='Torah Reading' && condition==='regularTorah') {
        if (nusach==='mizrach' && (rowIndex>=1 && rowIndex<=3 && !includes('tachanun') ||
            rowIndex>=4 && rowIndex<=5 && includes('tachanun'))) return
        if (nusach!=='mizrach' && (rowIndex===0 || rowIndex===1 && !day.torahSupplication)) return
      }
      if (plain.startsWith('בר"ח וחולו של מועד וחנוכה אומרים כאן הלל') ||
          plain.startsWith('בתעניות ציבור אומרים כאן תחנונים נוספים') ||
          plain.startsWith('בימים שאין אומרים תחנון אין אומרים תפלה לדוד')) return
      if (meal==='wedding' && wedding!==undefined) {text=wedding;noteRanges=null}
      if (name.startsWith('Avinu Malk')) {
        const ashkenaz = nusach==='ashkenaz'
        const seasonal = (ashkenaz ? 20 : 22)
        if (rowIndex===0 || rowIndex===seasonal || rowIndex===seasonal+6 || !ashkenaz && (rowIndex===4 || rowIndex===6)) return
        if ((rowIndex===(ashkenaz ? 4 : 5) || inRange(rowIndex,[seasonal+1,seasonal+5])) && !includes('repentance')) return
        if ((rowIndex===(ashkenaz ? 5 : 7) || inRange(rowIndex,[seasonal+7,seasonal+11])) &&
            (!includes('fast') || includes('repentance'))) return
        if (ashkenaz && (rowIndex===4 || rowIndex===5)) {text=text.split(': ')[1].trim(); noteRanges=null}
      }
      if (nusach==='mizrach' && service==='mincha' && name==='Vidui' && rowIndex===15) return
      if (!torahRows && name==='Torah Reading' && condition==='regularTorah' && day.includes('tishaBav')) return
      // Repetitions are prayer text even when the publisher marked them as small print.
      if (noteRanges?.length && text.includes('\n')) {
        const lines=text.split('\n').map(line=>line.trim())
        noteRanges=noteRanges.filter(([a,b])=>{
          const parts=text.slice(a,b).trim().split('\n')
          return !parts.every(line=>line.trim() && lines.filter(item=>item===line.trim()).length>=3)
        })
      }
      const fullRubric=noteRanges?.some(([a,b])=>!text.slice(0,a).trim() && !text.slice(b).trim())
      const note=rule.split('&').includes('note') || Boolean(fullRubric && !/[\u05b0-\u05bb\u05c7]/u.test(text))
      if (note && fullRubric) noteRanges=null
      const beforeNightKinot = kinotSections && prayer==='arvit' && nusach==='sefard' && inRange(rowIndex,[97,102])
      if (!beforeNightKinot && !torahRows && stable%2048<1500 && (name==='Amidah' || name==='Amida') &&
          !rule.split('&').includes('never')) rule=amidahCondition(service,nusach,rowIndex,rule)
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
      const subheading = service==='shacharit' && !note && name.startsWith('Ashrei')
        ? rule.split('&').includes('yaanecha') && plain.startsWith('למנצח') ? 'למנצח – יענך'
          : plain.startsWith('ובא לציון גואל') ? 'ובא לציון' : undefined
        : undefined
      const contentsTitle = subheading || (morning && !note ? morningContents[morning.anchors.indexOf(start+index)] : undefined)
      const paragraphStart = morning && !note && (Boolean(contentsTitle) || morning.breaks.includes(start+index))
      result.push({text,stable,note,noteRanges,subheading,contentsTitle,paragraphStart,sectionName:torahRows ? 'Torah Reading' : subsection?.[2] || name,sectionHeading:subsection?.[1],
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
    const expandable = name==='Beit Yaakov' || optional || name.includes('Korbanot') || ['Offerings','Incense Offering'].includes(name) || name.startsWith('VeYir')
    const open = !expandable || expanded.has(name)
    const minchaEnding = service==='mincha' && (name==='Tachanun' || name==='Vidui') && !day.includes('tachanun')
    heading(minchaEnding ? 'סיום התפילה' : label,expandable ? name : undefined)
    if (service==='mincha' && ['Korbanot','Offerings'].includes(name)) {
      const sefard=nusach==='sefard', ashrei=sefard?22:11, kaddish=sefard?23:14
      if (rows.length<=kaddish) { if (open) append(rows); continue }
      if (open) {
        if (sefard) {
          const kiyor = edition.shacharit.find(([section])=>section==='Korbanot')?.[4][1]
          if (typeof kiyor==='string') {
            const key = 'mincha:kiyor'
            const previous = order
            order = 850
            heading('פרשת הכיור',key)
            if (expanded.has(key)) append([kiyor])
            order = previous
          }
        }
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
    if (name==='Hallel' && nusach!=='ashkenaz' && hoshanotSections) {
      const beforeKaddish = nusach==='sefard' ? 28 : 25
      append(rows.slice(0,beforeKaddish))
      addHoshanot()
      if (publicPrayer) append(rows.slice(beforeKaddish),true,beforeKaddish)
      continue
    }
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
      const musafRow = (row,index,repetition) => musafSeason(
        condition==='chol' ? cholMusafRow(rows,nusach,day,index,repetition) : roshMusafRow(row,day),
        includes('mentionRain'))
      const dateAllows = index => !inRange(index,hanukkahRange) || includes('chanukah')
      append(rows.slice(0,afterPrayer).map((row,index)=>
        dateAllows(index) && !publicRanges.some(range=>inRange(index,range))
          ? musafRow(row,index,false) : ''),false)
      if (publicPrayer) {
        const key = 'repetition:Mussaf'
        const repeat = expanded.has(key)
        order = 512
        heading(repeat ? 'חזרת הש״ץ' : 'להציג חזרת הש״ץ?',key)
        if (repeat) {
          append(rows.slice(0,prayerEnd).map((row,index)=>
            dateAllows(index) && !inRange(index,silentRange)
              ? musafRow(row,index,true) : ''),true)
        }
      }
      order = 1 + afterPrayer
      append(rows.slice(afterPrayer).map((row,index)=>{
        const publicEnding = nusach==='sefard' && index===4 ||
          nusach==='mizrach' && (condition==='chol' ? index===1 : index<=6)
        return publicPrayer || !publicEnding ? row : ''
      }),publicPrayer,afterPrayer)
      if (nusach==='ashkenaz') addHoshanot()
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
    if (selichot && name==='Vidui' && nusach==='mizrach') {
      append(rows.slice(0,10))
      addSelichot()
      const kaddish=day.includes('longTachanun')?33:12
      order=1+kaddish
      append(rows.slice(kaddish,kaddish+1),true,kaddish)
      continue
    }
    if (inlineWesternSelichot && nusach==='sefard' && name==='Tachanun') {
      order=11
      append(rows.slice(10),publicPrayer,10)
      continue
    }
    if (service==='mincha' && nusach==='sefard' && name==='Tachanun') {
      if (includes('tachanun')) part(0,12,'וידוי ונפילת אפיים')
      const finish = () => {
        if (includes('tachanun')) part(12,17,'שומר ישראל')
        if (publicPrayer) part(17,24,'קדיש תתקבל')
        part(24,27,'עלינו לשבח')
        if (publicPrayer) part(27,32,'קדיש יתום')
        append(rows.slice(32),publicPrayer,32)
      }
      if (includes('avinu') && !day.includes('tishaBav')) finishSefardTachanun = finish
      else finish()
      continue
    }
    const amidah=amidahNames.includes(name)
    if (name==='Torah Reading' && condition==='regularTorah') {
      const [start] = torahBlessingRows[nusach]
      append(rows.slice(0,start))
      heading(torahBlessingsTitle)
      append(rows.slice(start),publicPrayer,start)
      continue
    }
    append(rows,publicPrayer && (!amidah || service==='arvit'))
    if (finishSefardTachanun && name.startsWith('Avinu Malk')) {
      finishSefardTachanun()
      finishSefardTachanun = null
    }
    if (amidah && publicPrayer && service!=='arvit' && rows.some(row=>Array.isArray(row)&&publicRow(row[0]))) {
      const key='repetition:'+name
      const repeat=expanded.has(key)
      heading(repeat?'חזרת הש״ץ':'להציג חזרת הש״ץ?',key)
      if (repeat) {
        const end = rows.findIndex(row=>/^א?ל[הו]+י[.,]?\s+נצ[וו]?ר/u.test(
          (typeof row==='string'?row:row[1]).replace(/[\u0591-\u05bd\u05bf-\u05c7]/gu,'')))
        const body = end<0 ? rows : rows.slice(0,end)
        if (day.includes('fast') && (nusach==='ashkenaz' || nusach==='sefard' && service==='shacharit')) {
          const slot = nusach==='ashkenaz' ? (service==='mincha'?40:39) : 47
          append(body.slice(0,slot),true)
          const anenu = nusach==='ashkenaz' ? fastSelichot?.anenu
            : edition.mincha.find(([section])=>section==='Amidah')[4][48]
          if (anenu) {
            const stable=sectionIndex*2048+1450
            result.push({text:anenu,stable,sectionName:name})
          }
          order++
          append(body.slice(slot+1),true,slot+1)
        } else append(body,true)
      }
    }
    if (amidah && inlineWesternSelichot) addSelichot()
    if (kinotSections && amidah && (nusach==='mizrach' || nusach==='sefard' && prayer==='arvit')) addKinot()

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
  const [edition,links,travel,torah,fastSelichot,kinot,hoshanot] = await Promise.all([request(nusach+'.bin'),request(nusach+'-sources.bin'),
    prayer==='travelPrayer'?request('travel.json'):null,
    options.publicPrayer && prayer!=='musaf' && day.torahReading?.(nusach) ? request('torah-readings.json') : null,
    options.publicPrayer && (prayer==='shacharit' && day.fastName ||
      nusach==='ashkenaz' && ['shacharit','mincha'].includes(prayer) && day.includes('fast')) ? request('fast-selichot.json') : null,
    day.includes('tishaBav') && ['arvit','shacharit'].includes(prayer) ? request('siddur-kinot.json') : null,
    day.hoshanotIndex(nusach)>=0 && (prayer==='shacharit' || prayer==='musaf' && nusach==='ashkenaz')
      ? request('siddur-hoshanot.json') : null])
  const journey=travel?.[nusach]
  const rows=journey ? [{text:journey.text,stable:0}] : projectPrayer(edition,nusach,prayer,day,{...options,torah,fastSelichot,kinot,hoshanot})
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
    torahSource:torah?.source,selichotSources:prayer==='shacharit' && options.publicPrayer && day.fastName ? [fastSelichot.orderSources[nusach][day.fastName]] : null, seasonalSources:kinot?.sources ?? hoshanot?.sources,sourceRef:journey?.ref || edition.source.title,
    hasAccents:rows.some(row=>row.accents?.length || /[\u0591-\u05af]/u.test(row.text))}
}
