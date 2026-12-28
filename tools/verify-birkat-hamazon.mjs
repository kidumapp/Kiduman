import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {bundledPrayer, loadSiddurCalendar, siddurDay} from '../bundled-siddur.mjs'

globalThis.fetch = async input => {
  const url = new URL(input)
  url.search = ''
  return new Response(await readFile(url))
}
const calendar = await loadSiddurCalendar()
const plain = text => text.replace(/[\u0591-\u05bd\u05bf-\u05c7]/gu,'')
async function meal(rite,date,options={}) {
  const day = siddurDay(calendar,Date.parse(date)/864e5,true,'birkatHamazon',14,false)
  const {rows} = await bundledPrayer(rite,'birkatHamazon',day,
    {publicPrayer:false,meal:'regular',expanded:new Set(),...options})
  assert.equal(new Set(rows.map(row=>row.stable)).size,rows.length)
  return rows
}
const headings = rows => rows.filter(row=>row.heading).map(row=>row.text)
const has = (rows,words) => rows.some(row=>!row.heading && plain(row.text).includes(words))

for (const rite of ['ashkenaz','sefard']) {
  // Weekday; Friday; Rosh Chodesh; Chanukah; Purim; Chol HaMoed.
  for (const [date,shir] of [['2026-12-17',false],['2026-12-18',false],['2026-12-11',true],
    ['2026-12-10',true],['2027-03-23',true],['2027-04-25',true]]) {
    const rows = await meal(rite,date)
    assert.equal(headings(rows).includes('שיר המעלות'),shir,rite+date)
    assert.equal(headings(rows).includes('על נהרות בבל'),!shir,rite+date)
    assert.equal(has(rows,'היינו כחלמים'),shir)
    assert.equal(has(rows,'שם ישבנו'),!shir)
  }
  for (const special of ['wedding','brit'])
    assert.ok(headings(await meal(rite,'2026-12-17',{meal:special})).includes('שיר המעלות'))
}
for (const rite of ['ashkenaz','sefard','mizrach']) {
  const response = 'שאכלנו משלו'
  for (const [publicPrayer,toggled,open] of [[false,false,false],[false,true,true],[true,false,true],[true,true,false]]) {
    const rows = await meal(rite,'2026-12-17',{publicPrayer,expanded:new Set(toggled?['zimun']:[])})
    const zimun = rows.findIndex(row=>row.toggle==='zimun')
    const blessing = rows.findIndex(row=>row.text==='ברכת הזן')
    assert.ok(zimun>=0 && zimun<blessing,rite)
    assert.equal(rows[zimun].open,open)
    assert.equal(blessing-zimun>1,open)
    assert.equal(has(rows.slice(zimun,blessing),response),open)
    assert.ok(!has(rows.slice(blessing),response))
    assert.ok(has(rows.slice(blessing),'הזן'))
  }
  for (const special of ['wedding','brit']) {
    const rows = await meal(rite,'2026-12-17',{meal:special})
    assert.ok(headings(rows).includes('זימון') && !rows.some(row=>row.toggle==='zimun'))
  }
}
console.log('Birkat Hamazon sections passed')
