import test from 'node:test'
import assert from 'node:assert/strict'
import { dayShift, fieldsAt, instantsFor, nextHour, offsetAt, readHash, resolveTime, wallAt, writeHash } from '../time.js'

const hour = 3600000
const iso = (instant) => new Date(instant).toISOString().slice(0, 16)
const wall = (year, month, day, hours = 0, minute = 0) => ({ year, month, day, hour: hours, minute, second: 0 })

test('the offset follows the zone and the season', () => {
  assert.equal(offsetAt(Date.UTC(2026, 0, 15), 'America/New_York'), -5 * hour)
  assert.equal(offsetAt(Date.UTC(2026, 6, 15), 'America/New_York'), -4 * hour)
  assert.equal(offsetAt(Date.UTC(2026, 0, 15), 'Asia/Kolkata'), 5.5 * hour)
  assert.equal(offsetAt(Date.UTC(2026, 0, 15), 'Asia/Kathmandu'), 5.75 * hour)
  assert.equal(offsetAt(Date.UTC(2026, 0, 15), 'UTC'), 0)
})

test('midnight is hour 0, not 24', () => {
  assert.deepEqual(wallAt(Date.UTC(2026, 0, 1), 'UTC'), wall(2026, 1, 1))
})

test('an ordinary time happens once', () => {
  assert.deepEqual(instantsFor(wall(2026, 3, 15, 9), 'America/New_York').map(iso), ['2026-03-15T13:00'])
  assert.deepEqual(instantsFor(wall(2026, 3, 29, 3, 30), 'Europe/Istanbul').map(iso), ['2026-03-29T00:30'])
})

test('a time skipped by the clocks does not exist', () => {
  assert.deepEqual(instantsFor(wall(2026, 3, 8, 2, 30), 'America/New_York'), [])
  assert.deepEqual(instantsFor(wall(2026, 3, 29, 1, 30), 'Europe/London'), [])
  assert.deepEqual(instantsFor(wall(2011, 12, 30, 12), 'Pacific/Apia'), [])
})

test('a time the clocks repeat happens twice, earliest first', () => {
  assert.deepEqual(instantsFor(wall(2026, 11, 1, 1, 30), 'America/New_York').map(iso), ['2026-11-01T05:30', '2026-11-01T06:30'])
  assert.deepEqual(instantsFor(wall(2026, 4, 5, 1, 45), 'Australia/Lord_Howe').map(iso), ['2026-04-04T14:45', '2026-04-04T15:15'])
})

test('a skipped time is moved forward by the size of the jump', () => {
  const found = resolveTime('2026-03-08', '02:30', 'America/New_York')
  assert.equal(found.kind, 'gap')
  assert.equal(iso(found.instant), '2026-03-08T07:30')
  assert.deepEqual(fieldsAt(found.instant, 'America/New_York'), { date: '2026-03-08', time: '03:30', second: false })
})

test('a repeated time gives the first unless the second is asked for', () => {
  const first = resolveTime('2026-11-01', '01:30', 'America/New_York')
  const second = resolveTime('2026-11-01', '01:30', 'America/New_York', true)
  assert.equal(first.kind, 'repeated')
  assert.equal(iso(first.instant), '2026-11-01T05:30')
  assert.equal(iso(second.instant), '2026-11-01T06:30')
  assert.deepEqual(second.choices.map(iso), ['2026-11-01T05:30', '2026-11-01T06:30'])
  assert.deepEqual(fieldsAt(second.instant, 'America/New_York'), { date: '2026-11-01', time: '01:30', second: true })
  assert.deepEqual(fieldsAt(first.instant, 'America/New_York'), { date: '2026-11-01', time: '01:30', second: false })
})

test('half typed or impossible input asks for a date and time', () => {
  for (const [date, time] of [['', '10:00'], ['2026-03-15', ''], ['2026-02-30', '10:00'], ['2026-03-15', '25:00'], ['1800-01-01', '10:00'], ['x'.repeat(100000), '10:00']]) {
    assert.match(resolveTime(date, time, 'UTC').error, /date|time|year/i, date.slice(0, 20))
  }
})

test('days apart are counted on the calendar', () => {
  assert.equal(dayShift('2026-03-15', '2026-03-16'), 1)
  assert.equal(dayShift('2027-01-01', '2026-12-31'), -1)
  assert.equal(dayShift('2026-03-15', '2026-03-15'), 0)
})

test('the first suggestion is the next full hour where the viewer is', () => {
  assert.deepEqual(nextHour(Date.UTC(2026, 11, 24, 15, 20), 'Europe/Istanbul'), { date: '2026-12-24', time: '19:00', second: false })
  assert.deepEqual(nextHour(Date.UTC(2026, 11, 24, 15, 0), 'Europe/Istanbul'), { date: '2026-12-24', time: '18:00', second: false })
  assert.deepEqual(nextHour(Date.UTC(2026, 11, 31, 18, 10), 'Asia/Kolkata'), { date: '2027-01-01', time: '00:00', second: false })
})

test('the link holds the moment and the places', () => {
  const state = { instant: Date.UTC(2026, 2, 15, 13, 0), from: 'America/New_York', places: ['Asia/Tokyo', 'Etc/GMT+3'] }
  const hash = writeHash(state)
  assert.equal(hash, '#at=2026-03-15T13:00Z&from=America/New_York&with=Asia/Tokyo,Etc/GMT%2B3')
  assert.deepEqual(readHash(hash), state)
})

test('a link with only a moment still works', () => {
  assert.deepEqual(readHash('#at=2026-03-15T13:00Z'), { instant: Date.UTC(2026, 2, 15, 13, 0), from: null, places: [] })
  assert.equal(readHash(''), null)
  assert.equal(readHash('#'), null)
})

test('a damaged link says so and unknown places are left out', () => {
  for (const bad of ['#at=tomorrow', '#at=2026-02-30T10:00Z', '#at=2026-03-15T25:00Z', '#at=9999999-01-01T00:00Z', '#from=UTC', `#at=${'9'.repeat(100000)}`]) assert.match(readHash(bad).error, /link/, bad.slice(0, 30))
  const found = readHash('#at=2026-03-15T13:00Z&from=Mars/Base&with=Asia/Tokyo,Nowhere,Asia/Tokyo,%3Cb%3E')
  assert.deepEqual([found.from, found.places], [null, ['Asia/Tokyo']])
  const many = ['Europe/Paris', 'Europe/Rome', 'Europe/Oslo', 'Europe/Madrid', 'Europe/Berlin', 'Europe/Vienna', 'Europe/Prague', 'Europe/Warsaw', 'Europe/Sofia', 'Europe/Athens', 'Europe/Dublin', 'Europe/Lisbon', 'Europe/London', 'Europe/Zurich']
  assert.equal(readHash(`#at=2026-03-15T13:00Z&with=${many.join(',')}`).places.length, 12)
})
