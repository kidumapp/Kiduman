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
    .replace(/_/g,' ').trim().replace(/^(?:תלמוד בבלי|בבלי|מסכת)\s+/u,'')
  for (const [name, tractate] of tractates) {
    if (!ref.toLowerCase().startsWith(name + ' ')) continue
    const address = ref.slice(name.length).trim()
    const latin = /^(\d{1,3})([ab])?(?=[:.\s–-]|$)/iu.exec(address)
    const hebrew = /^(?:דף\s+)?([א-ת׳״'"]{1,6})(?:\s+(?:ע[״"׳']?)?([אב])|([.:]))?(?=[:.\s–-]|$)/u.exec(address)
    if (!latin && !hebrew) continue
    const daf = latin ? Number(latin[1]) : studyNumber(hebrew[1])
    if (!Number.isInteger(daf) || daf < 2 || daf > 176) continue
    const amud = latin ? latin[2]?.toLowerCase() : hebrew[2] === 'ב' || hebrew[3] === ':' ? 'b' : 'a'
    return {tractate, daf, amud}
  }
  return null
}
