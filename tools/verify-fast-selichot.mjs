import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {webcrypto} from 'node:crypto'
import {bundledPrayer, loadSiddurCalendar, siddurDay} from '../bundled-siddur.mjs'
import {rowOffset} from '../study-link.mjs'
import {vilnaReference} from '../vilna-ref.mjs'

// Exercise the production loader and actual calendar/edition assets, not a synthetic prayer.
globalThis.crypto ??= webcrypto
globalThis.fetch = async input => {
  const url = new URL(input)
  url.search = ''
  return new Response(await readFile(url))
}
const calendar = await loadSiddurCalendar()
const source = JSON.parse(await readFile(new URL('../siddur-data/fast-selichot.json',import.meta.url)))
const tevet = Date.parse('2026-12-20')/864e5
const purim = Date.parse('2027-03-23')/864e5
assert.equal(siddurDay(calendar,tevet,true,'shacharit',14,false).purimDate,false)
assert.equal(siddurDay(calendar,purim,true,'shacharit',0,false).needsPurimChoice,true)
assert.equal(siddurDay(calendar,purim,true,'shacharit',14,false).purimDate,true)
assert.deepEqual(vilnaReference('Berakhot 2b:1'),{tractate:'berachos',daf:2,amud:'b'})
assert.deepEqual(vilnaReference('בבא מציעא דף כ״א ע״ב'),{tractate:'bava-metzia',daf:21,amud:'b'})
assert.deepEqual(vilnaReference('ברכות ב׳ ב'),{tractate:'berachos',daf:2,amud:'b'})
assert.equal(vilnaReference('Jerusalem Talmud Berakhot 2a'),null)
assert.equal(rowOffset([{offset:4},{offset:25},{offset:9}],24),2)

// Source comparison: do not split the word תחנתי or truncate the end of the verse.
const firstTevet = source.orders.sefard.tevet[1][1].filter(row => typeof row === 'string').join('\n')
assert.ok(firstTevet.includes('שְׁמַע תְּחִנָּתִי חִישׁ נָא יְשׁוּעָתִי\nאַל תַּעְלֵם אָזְנְךָ לְרַוְחָתִי לְשַׁוְעָתִי'))
const titles = {gedalia:'צום גדליה',tevet:'עשרה בטבת',esther:'תענית אסתר',tamuz:'שבעה עשר בתמוז'}
const counts = {ashkenaz:{gedalia:262,tevet:125,esther:133,tamuz:118},
  sefard:{gedalia:262,tevet:122,esther:130,tamuz:115},mizrach:{gedalia:37,tevet:45,esther:46,tamuz:46}}
const first = 103*2048+1500
const selected = new Map()
const plain = text => text.replace(/[\u0591-\u05bd\u05bf-\u05c7]/gu,'')
for (let d=Date.parse('2026-01-01')/864e5;d<Date.parse('2029-01-01')/864e5;d++) {
  const day=siddurDay(calendar,d,true,'shacharit',14,false)
  if (day.fastName) {
    const key=day.fastName+':'+day.includes('longTachanun')
    if (!selected.has(key)) selected.set(key,d)
  }
}
assert.equal(new Set([...selected.keys()].map(k=>k.split(':')[0])).size,4)
for (const date of ['2026-09-21','2026-07-23','2026-12-21']) {
  const day=siddurDay(calendar,Date.parse(date)/864e5,true,'shacharit',14,false)
  assert.equal(day.fastName,'',date+' must not be assigned minor-fast Selichot')
}
assert.equal(siddurDay(calendar,Date.parse('2028-09-24')/864e5,true,'shacharit',14,false).fastName,'gedalia')
let cases=0
for (const [key,epoch] of selected) {
  const fast=key.split(':')[0]
  for (const rite of Object.keys(counts)) for (const israel of [true,false]) {
    for (const prayer of ['shacharit','mincha','arvit']) for (const publicPrayer of [true,false]) {
      const day=siddurDay(calendar,epoch,israel,prayer,14,false)
      for (const repeated of prayer==='shacharit' && publicPrayer?[false,true]:[false]) {
        const expanded=new Set(repeated?['repetition:Amidah','repetition:Amida']:[])
        const {rows}=await bundledPrayer(rite,prayer,day,{publicPrayer,expanded,meal:''})
        const actual=rows.filter(r=>r.stable>=first && r.stable<first+1024)
        if (prayer==='shacharit' && publicPrayer) {
          const expected=[{text:'סליחות ל'+titles[fast],heading:true}]
          for (const [heading,body] of source.orders[rite][fast]) {
            if (heading) expected.push({text:heading,heading:true})
            for (const r of body) expected.push(typeof r==='string'?{text:r}:{text:r[1],note:true})
          }
          assert.equal(expected.length,counts[rite][fast],key+' '+rite)
          assert.deepEqual(actual.map(r=>({text:r.text,...(r.heading?{heading:true}:{}),...(r.note?{note:true}:{})})),expected,key+' '+rite)
          assert.deepEqual(actual.map(r=>r.stable),expected.map((_,i)=>first+i))
          const index=rows.indexOf(actual[0])
          const readerRows=rows.map(row=>({offset:row.stable+1}))
          assert.equal(rowOffset(readerRows,actual[0].stable+1),index,key+' contents navigation')

          assert.deepEqual(rows.slice(index,index+expected.length),actual)
          if (fast==='gedalia' && rite!=='mizrach') assert.equal(index,0)
          else assert.ok(rows.slice(0,index).some(r=>['Amidah','Amida'].includes(r.sectionName)))
          const after=rows.slice(index+expected.length)
          assert.ok(after.some(r=>r.sectionName==='Torah Reading' || /קריאת התורה/.test(r.text)),key+' Torah')
          const liturgy=plain(actual.filter(r=>!r.heading&&!r.note).map(r=>r.text).join('\n'))
          if (rite!=='mizrach' && fast!=='gedalia') {
            assert.match(liturgy,/^סלח לנו אבינו/)
            assert.match(liturgy,/השתא בעגלא ובזמן קריב\.$/)
            assert.match(liturgy,/אשמנו/)
          }
          if (rite==='mizrach') assert.match(liturgy,/שמע ישראל .* אחד\s*$/)
        } else assert.equal(actual.length,0,key+' '+rite+' '+prayer)
        if (prayer==='mincha') {
          const titles=rows.map(r=>r.heading?r.text:'')
          const before=titles.indexOf('ברכה לפני ההפטרה'), after=titles.indexOf('ברכות לאחר ההפטרה')
          const returning=titles.indexOf('החזרת ספר תורה'), hagbah=titles.indexOf('הגבהה וגלילה')
          if (publicPrayer && rite!=='mizrach') {
            assert.ok(hagbah>=0 && hagbah<before && before<after && after<returning,key+' '+rite)
            const data=JSON.parse(await readFile(new URL('../siddur-data/torah-readings.json',import.meta.url)))
            assert.equal(rows[before+1].text,data.fastHaftarahBlessings[0])
            assert.deepEqual(rows.slice(after+1,after+4).map(r=>r.text),data.fastHaftarahBlessings.slice(1))
          } else assert.equal(before,-1)
          if (publicPrayer) assert.ok(returning>=0 && titles.indexOf('חצי קדיש',returning)>returning)
          else assert.equal(returning,-1)
          if (rite==='sefard') {
            const avinu=titles.findIndex(t=>t==='אבינו מלכנו'), shomer=titles.indexOf('שומר ישראל')
            const aleinu=titles.indexOf('עלינו לשבח')
            assert.ok(avinu>=0 && avinu<aleinu,key+' אבינו מלכנו: '+titles.filter(Boolean))
            if (day.includes('tachanun')) assert.ok(avinu<shomer && shomer<aleinu)
            else assert.equal(shomer,-1)
          }
        }
        assert.equal(new Set(rows.map(r=>r.stable)).size,rows.length,key+' stable anchors '+rite+' '+prayer)
        cases++
      }
    }
  }
}
console.log('Fast Selichot: '+cases+' actual prayer projections; observed dates: '+[...selected].map(([k,d])=>k+'='+new Date(d*864e5).toISOString().slice(0,10)).join(', '))
