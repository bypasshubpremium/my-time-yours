import test from 'node:test'
import assert from 'node:assert/strict'
import { findZone, offsetLabel, placeView, shiftLabel, zoneList } from '../zones.js'

const zones = zoneList(['Europe/Istanbul', 'America/New_York', 'America/Argentina/Buenos_Aires', 'Asia/Calcutta', 'Asia/Tokyo', 'America/Santiago', 'America/Santarem', 'Europe/Zurich'])
const hour = 3600000

test('every zone has a readable city and UTC is listed', () => {
  const byId = Object.fromEntries(zones.map((zone) => [zone.id, zone]))
  assert.equal(byId['America/New_York'].label, 'New York (America)')
  assert.equal(byId['America/Argentina/Buenos_Aires'].label, 'Buenos Aires (America, Argentina)')
  assert.equal(byId['Asia/Calcutta'].city, 'Kolkata')
  assert.equal(byId.UTC.label, 'UTC')
})

test('a place is found by id, label or city in any spelling of the letters', () => {
  const cases = {
    'Europe/Istanbul': ['Europe/Istanbul', 'europe/istanbul', 'İstanbul', 'ISTANBUL', 'ıstanbul', '  Istanbul  '],
    'America/New_York': ['new york', 'New York (America)', 'America/New_York', 'new_york'],
    'Asia/Calcutta': ['Kolkata', 'Calcutta', 'Asia/Kolkata'],
    'Europe/Zurich': ['Zürich'],
    'Asia/Tokyo': ['tok'],
    UTC: ['utc'],
  }
  for (const [id, inputs] of Object.entries(cases)) for (const input of inputs) assert.equal(findZone(input, zones).id, id, input)
})

test('an unclear or unknown place says what to do', () => {
  assert.match(findZone('san', zones).error, /Santiago.*Santarem|Santarem.*Santiago/)
  assert.match(findZone('Atlantis', zones).error, /largest city/)
  assert.match(findZone('', zones).error, /Type/)
  assert.ok(findZone('x'.repeat(1000000), zones).error.length < 200)
})

test('offsets are written with hours and minutes', () => {
  assert.equal(offsetLabel(0), 'UTC')
  assert.equal(offsetLabel(3 * hour), 'UTC+3')
  assert.equal(offsetLabel(-3.5 * hour), 'UTC−3:30')
  assert.equal(offsetLabel(5.75 * hour), 'UTC+5:45')
})

test('a moment is shown as the place sees it, with the day when it differs', () => {
  const instant = Date.UTC(2026, 2, 15, 13, 0)
  assert.deepEqual(placeView(instant, 'Asia/Tokyo', '2026-03-15', false), { time: '22:00', date: 'Sunday 15 March 2026', shift: 0, offset: 'UTC+9', hour: 22 })
  const auckland = placeView(instant, 'Pacific/Auckland', '2026-03-15', false)
  assert.deepEqual([auckland.time, auckland.date, auckland.shift], ['02:00', 'Monday 16 March 2026', 1])
  assert.equal(placeView(instant, 'Asia/Tokyo', '2026-03-15', true).time, '10:00 pm')
})

test('the day difference is said in words', () => {
  assert.deepEqual([0, 1, -1, 2, -2].map(shiftLabel), ['', 'next day', 'previous day', '2 days later', '2 days earlier'])
})
