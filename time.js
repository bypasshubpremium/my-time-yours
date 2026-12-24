const HOUR = 3600000
const DAY = 24 * HOUR
const PROBES = [-2 * DAY, -DAY, 0, DAY, 2 * DAY]
const FIRST_YEAR = 1900
const LAST_YEAR = 9998
const MOST_PLACES = 12
const LONGEST_HASH = 2000

const formatters = new Map()

function formatterFor(zone) {
  if (!formatters.has(zone)) {
    const options = { timeZone: zone, hourCycle: 'h23', calendar: 'gregory', numberingSystem: 'latn', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }
    formatters.set(zone, new Intl.DateTimeFormat('en-US', options))
  }
  return formatters.get(zone)
}

const pad = (value, length = 2) => String(value).padStart(length, '0')

const asUtc = ({ year, month, day, hour, minute, second }) => Date.UTC(year, month - 1, day, hour, minute, second)

/**
 * The canonical name of a time zone, or null when this browser does not know it.
 * @param {string} name
 * @returns {string|null}
 */
export function canonicalZone(name) {
  if (!/^[A-Za-z][\w+\-/]{0,63}$/.test(name)) return null
  try {
    return formatterFor(name).resolvedOptions().timeZone
  } catch {
    return null
  }
}

/**
 * What the calendar and clock in a zone show at a moment.
 * @param {number} instant milliseconds since 1970
 * @param {string} zone
 * @returns {{year: number, month: number, day: number, hour: number, minute: number, second: number}}
 */
export function wallAt(instant, zone) {
  const parts = Object.fromEntries(formatterFor(zone).formatToParts(instant).map((part) => [part.type, Number(part.value)]))
  return { year: parts.year, month: parts.month, day: parts.day, hour: parts.hour % 24, minute: parts.minute, second: parts.second }
}

/**
 * How far a zone is ahead of UTC at a moment, in milliseconds.
 * @param {number} instant
 * @param {string} zone
 * @returns {number}
 */
export function offsetAt(instant, zone) {
  return asUtc(wallAt(instant, zone)) - Math.floor(instant / 1000) * 1000
}

/**
 * Every moment at which a zone's clock shows a wall time: none, one or two, earliest first.
 * @param {{year: number, month: number, day: number, hour: number, minute: number, second: number}} wall
 * @param {string} zone
 * @returns {number[]}
 */
export function instantsFor(wall, zone) {
  const local = asUtc(wall)
  const offsets = new Set(PROBES.map((probe) => offsetAt(local + probe, zone)))
  return [...offsets]
    .map((offset) => local - offset)
    .filter((instant) => asUtc(wallAt(instant, zone)) === local)
    .sort((a, b) => a - b)
}

function parseWall(date, time) {
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  const clock = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time)
  if (!day || !clock) return { error: 'Pick a date and a time.' }
  const [year, month, dayOfMonth] = [Number(day[1]), Number(day[2]), Number(day[3])]
  if (year < FIRST_YEAR || year > LAST_YEAR) return { error: `Pick a year between ${FIRST_YEAR} and ${LAST_YEAR}.` }
  const wall = { year, month, day: dayOfMonth, hour: Number(clock[1]), minute: Number(clock[2]), second: 0 }
  if (new Date(asUtc(wall)).toISOString().slice(0, 10) !== date) return { error: 'That date does not exist. Pick another date.' }
  return { wall }
}

/**
 * Turns a typed date and time in a zone into a moment, saying whether the clocks skip or repeat it.
 * A skipped time is moved forward by the size of the jump.
 * @param {string} date YYYY-MM-DD
 * @param {string} time HH:MM
 * @param {string} zone
 * @param {boolean} [second] use the later of two moments
 * @returns {{error: string}|{kind: 'once'|'gap'|'repeated', instant: number, choices: number[]}}
 */
export function resolveTime(date, time, zone, second = false) {
  const { wall, error } = parseWall(date, time)
  if (error) return { error }
  const choices = instantsFor(wall, zone)
  if (choices.length === 1) return { kind: 'once', instant: choices[0], choices }
  if (choices.length > 1) return { kind: 'repeated', instant: choices[second ? 1 : 0], choices }
  const local = asUtc(wall)
  return { kind: 'gap', instant: local - offsetAt(local - DAY, zone), choices }
}

const toFields = ({ year, month, day, hour, minute }) => ({ date: `${pad(year, 4)}-${pad(month)}-${pad(day)}`, time: `${pad(hour)}:${pad(minute)}` })

/**
 * The values for the date and time boxes that stand for a moment in a zone.
 * @param {number} instant
 * @param {string} zone
 * @returns {{date: string, time: string, second: boolean}}
 */
export function fieldsAt(instant, zone) {
  const wall = wallAt(instant, zone)
  const choices = instantsFor(wall, zone)
  return { ...toFields(wall), second: choices.length > 1 && instant >= choices[1] }
}

/**
 * The next full hour on the clock of a zone.
 * @param {number} now
 * @param {string} zone
 * @returns {{date: string, time: string, second: boolean}}
 */
export function nextHour(now, zone) {
  const up = new Date(Math.ceil(asUtc(wallAt(now, zone)) / HOUR) * HOUR)
  const wall = { year: up.getUTCFullYear(), month: up.getUTCMonth() + 1, day: up.getUTCDate(), hour: up.getUTCHours(), minute: 0 }
  return { ...toFields(wall), second: false }
}

/**
 * Days from one YYYY-MM-DD date to another.
 * @param {string} from
 * @param {string} to
 * @returns {number}
 */
export function dayShift(from, to) {
  return Math.round((Date.parse(to) - Date.parse(from)) / DAY)
}

const encodeZone = (zone) => encodeURIComponent(zone).replaceAll('%2F', '/')

/**
 * The part of the address after #, holding the moment, the zone it was picked in and the other places.
 * @param {{instant: number, from: string, places: string[]}} state
 * @returns {string}
 */
export function writeHash({ instant, from, places }) {
  const moment = `${new Date(instant).toISOString().slice(0, 16)}Z`
  const others = places.length ? `&with=${places.map(encodeZone).join(',')}` : ''
  return `#at=${moment}&from=${encodeZone(from)}${others}`
}

function readMoment(text) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}Z$/.test(text ?? '')) return null
  const instant = Date.parse(text)
  if (Number.isNaN(instant) || `${new Date(instant).toISOString().slice(0, 16)}Z` !== text) return null
  const year = Number(text.slice(0, 4))
  return year >= FIRST_YEAR && year <= LAST_YEAR ? instant : null
}

function readZone(text) {
  try {
    return canonicalZone(decodeURIComponent(text))
  } catch {
    return null
  }
}

/**
 * Reads what `writeHash` wrote. Returns null for an empty address.
 * @param {string} hash
 * @returns {null|{error: string}|{instant: number, from: string|null, places: string[]}}
 */
export function readHash(hash) {
  if (hash.length < 2) return null
  const bad = { error: 'This link has no usable date and time. Pick them below.' }
  if (hash.length > LONGEST_HASH) return bad
  const parts = Object.fromEntries(hash.slice(1).split('&').map((part) => part.split('=')))
  const instant = readMoment(parts.at)
  if (instant === null) return bad
  const places = (parts.with ?? '').split(',').map(readZone).filter(Boolean)
  return { instant, from: readZone(parts.from ?? ''), places: [...new Set(places)].slice(0, MOST_PLACES) }
}
