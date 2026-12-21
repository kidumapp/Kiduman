import {studyNumber} from './study-link.mjs?v=2'

const tractates = new Map([
  ['berakhot', 'berachos'], ['ברכות', 'berachos'],
  ['shabbat', 'shabbos'], ['שבת', 'shabbos'],
  ['eruvin', 'eruvin'], ['עירובין', 'eruvin'],
  ['pesachim', 'pesachim'], ['פסחים', 'pesachim'],
  ['shekalim', 'shekalim'], ['שקלים', 'shekalim'],
  ['jerusalem talmud shekalim', 'shekalim'], ['שקלים', 'shekalim'],
  ['yoma', 'yoma'], ['יומא', 'yoma'],
  ['sukkah', 'sukkah'], ['סוכה', 'sukkah'],
  ['beitzah', 'beitzah'], ['ביצה', 'beitzah'],
  ['rosh hashanah', 'rosh-hashanah'], ['ראש השנה', 'rosh-hashanah'],
  ['taanit', 'taanis'], ['תענית', 'taanis'],
  ["ta'anit", 'taanis'], ['תענית', 'taanis'],
  ['megillah', 'megillah'], ['מגילה', 'megillah'],
  ['moed katan', 'moed-katan'], ['מועד קטן', 'moed-katan'],
  ['chagigah', 'chagigah'], ['חגיגה', 'chagigah'],
  ['yevamot', 'yevamos'], ['יבמות', 'yevamos'],
  ['ketubot', 'kesubos'], ['כתובות', 'kesubos'],
  ['nedarim', 'nedarim'], ['נדרים', 'nedarim'],
  ['nazir', 'nazir'], ['נזיר', 'nazir'],
  ['sotah', 'sotah'], ['סוטה', 'sotah'],
  ['gittin', 'gittin'], ['גיטין', 'gittin'],
  ['kiddushin', 'kiddushin'], ['קידושין', 'kiddushin'],
  ['bava kamma', 'bava-kamma'], ['בבא קמא', 'bava-kamma'],
  ['bava metzia', 'bava-metzia'], ['בבא מציעא', 'bava-metzia'],
  ['bava batra', 'bava-basra'], ['בבא בתרא', 'bava-basra'],
  ['sanhedrin', 'sanhedrin'], ['סנהדרין', 'sanhedrin'],
  ['makkot', 'makkos'], ['מכות', 'makkos'],
  ['shevuot', 'shevuos'], ['שבועות', 'shevuos'],
  ['avodah zarah', 'avodah-zarah'], ['עבודה זרה', 'avodah-zarah'],
  ['horayot', 'horayos'], ['הוריות', 'horayos'],
  ['zevachim', 'zevachim'], ['זבחים', 'zevachim'],
  ['menachot', 'menachos'], ['מנחות', 'menachos'],
  ['chullin', 'chullin'], ['חולין', 'chullin'],
  ['bekhorot', 'bechoros'], ['בכורות', 'bechoros'],
  ['arakhin', 'arachin'], ['ערכין', 'arachin'],
  ['temurah', 'temurah'], ['תמורה', 'temurah'],
  ['keritot', 'kereisos'], ['כריתות', 'kereisos'],
  ['meilah', 'meilah'], ['מעילה', 'meilah'],
  ['kinnim', 'kinim'], ['קינים', 'kinim'],
  ['tamid', 'tamid'], ['תמיד', 'tamid'],
  ['middot', 'middos'], ['מידות', 'middos'],
  ['niddah', 'niddah'], ['נידה', 'niddah'],
])

export function vilnaReference(value) {
  const ref = String(value || '').normalize('NFD').replace(/\p{M}/gu,'')
    .replace(/_/g,' ').replace(/([a-z])\.(?=\d)/gi,'$1 ')
    .trim().replace(/^(?:תלמוד בבלי|בבלי|מסכת)\s+/u,'')
  for (const [name, tractate] of tractates) {
    if (!ref.toLowerCase().startsWith(name + ' ')) continue
    const address = ref.slice(name.length).trim()
    const latin = /^(\d{1,3})([ab])?(?=[:.\s–-]|$)/iu.exec(address)
    const hebrew = /^(?:דף\s+)?([א-ת׳״'"]{1,6})(?:\s+(?:ע[״"׳']?)?([אב])|([.:]))?(?=[:.\s–-]|$)/u.exec(address)
    if (!latin && !hebrew) continue
    const daf = latin ? Number(latin[1]) : studyNumber(hebrew[1])
    if (!Number.isInteger(daf) || daf < 2 || daf > 176) continue
    const amud = latin ? (latin[2] || 'a').toLowerCase() : hebrew[2] === 'ב' || hebrew[3] === ':' ? 'b' : 'a'
    return {tractate, daf, amud}
  }
  return null
}

// E-Daf's picker numbers each scanned amud consecutively within a tractate.
// The first scan is 2a. The count prevents crossing into the next tractate.
const edafScans = {
  berachos:[1,125], shabbos:[126,312], eruvin:[438,207], pesachim:[645,240],
  shekalim:[885,42], yoma:[927,173], sukkah:[1100,110], beitzah:[1210,78],
  'rosh-hashanah':[1288,68], taanis:[1356,59], megillah:[1415,61],
  'moed-katan':[1476,55], chagigah:[1531,51], yevamos:[1582,242],
  kesubos:[1824,222], nedarim:[2046,180], nazir:[2226,130], sotah:[2356,96],
  gittin:[2452,178], kiddushin:[2630,162], 'bava-kamma':[2792,236],
  'bava-metzia':[3028,235], 'bava-basra':[3263,350], sanhedrin:[3613,224],
  makkos:[3837,46], shevuos:[3883,96], 'avodah-zarah':[3979,150],
  horayos:[4129,25], zevachim:[4154,238], menachos:[4392,217], chullin:[4609,281],
  bechoros:[4890,119], arachin:[5009,65], temurah:[5074,65], kereisos:[5139,54],
  meilah:[5193,42], niddah:[5265,143],
}

export function vilnaScan({tractate, daf, amud}) {
  const pages = edafScans[tractate]
  const offset = (daf - 2) * 2 + Number(amud === 'b')
  const pdf = new URL('https://www.shas.org/daf-pdf/api/')
  pdf.search = new URLSearchParams({masechta:tractate, daf:String(daf), amud})
  if (!pages) return {href:pdf.href}
  const [first, count] = pages
  if (offset < 0 || offset >= count) return null
  const params = new URLSearchParams({ID:String(first + offset), size:'2'})
  return {
    href:'https://e-daf.com/index.asp?' + params,
    image:'https://images.e-daf.com/DafImg.asp?' + params,
    pdf:pdf.href,
  }
}
