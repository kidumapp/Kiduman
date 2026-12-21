import assert from 'node:assert/strict'
import {test} from 'node:test'
import {vilnaReference, vilnaScan} from '../vilna-ref.mjs'

test('daily, weekly and library references resolve to the expected scans', () => {
  const cases = [
    ['Arakhin 34a', 'arachin', 34, 'a', '5073'],
    ['Nazir 23', 'nazir', 23, 'a', '2268'],
    ['נזיר כ״ג ע״ב', 'nazir', 23, 'b', '2269'],
    ['Bava_Batra.176b.3', 'bava-basra', 176, 'b', '3612'],
    ['Jerusalem Talmud Shekalim 2a', 'shekalim', 2, 'a', '885'],
  ]
  for (const [ref, tractate, daf, amud, id] of cases) {
    const match = vilnaReference(ref)
    assert.deepEqual(match, {tractate, daf, amud})
    assert.equal(new URL(vilnaScan(match).image).searchParams.get('ID'), id)
  }
})

test('an invalid amud never opens a scan from the next tractate', () => {
  assert.equal(vilnaScan(vilnaReference('Arakhin 34b')), null)
  assert.equal(vilnaScan(vilnaReference('Nazir 67a')), null)
})

test('unrelated study sources do not offer a Vilna scan', () => {
  for (const ref of ['Isaiah 8', 'Mishnah Nazir 2:1', 'Jerusalem Talmud Avodah Zarah 1:6:1', 'Nazir']) {
    assert.equal(vilnaReference(ref), null)
  }
})
