import { dayShift, offsetAt, wallAt } from './time.js'

const RENAMED = { 'Asia/Calcutta': 'Kolkata', 'Asia/Saigon': 'Ho Chi Minh City', 'Europe/Kiev': 'Kyiv', 'Asia/Katmandu': 'Kathmandu', 'Asia/Rangoon': 'Yangon', 'America/Godthab': 'Nuuk' }
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MOST_SUGGESTIONS = 4

/**
 * A readable name for a time zone id.
 * @param {string} id
 * @returns {{id: string, city: string, label: string}}
 */
export function describeZone(id) {
  const [region, ...rest] = id.split('/')
  if (!rest.length) return { id, city: id, label: id }
  const city = RENAMED[id] ?? rest.at(-1).replaceAll('_', ' ')
  const area = [region, ...rest.slice(0, -1)].join(', ').replaceAll('_', ' ')
  return { id, city, label: `${city} (${area})` }
}

/**
 * All zones this browser knows, with UTC, sorted by city.
 * @param {string[]} [ids]
 * @returns {{id: string, city: string, label: string}[]}
 */
export function zoneList(ids = Intl.supportedValuesOf('timeZone')) {
  const all = ids.includes('UTC') ? ids : [...ids, 'UTC']
  return all.map(describeZone).sort((a, b) => a.label.localeCompare(b.label, 'en'))
}

function fold(text) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replaceAll('ı', 'i').replace(/[\s_]+/g, ' ').trim()
}

const oldName = (zone) => zone.id.split('/').at(-1)
const newId = (zone) => `${zone.id.split('/').slice(0, -1).join('/')}/${zone.city}`
const KEYS = [(zone) => zone.id, newId, (zone) => zone.label, (zone) => zone.city, oldName]

/**
 * Finds the zone meant by what was typed.
 * @param {string} input
 * @param {{id: string, city: string, label: string}[]} zones
 * @returns {{id: string}|{error: string}}
 */
export function findZone(input, zones) {
  const wanted = fold(input.slice(0, 80))
  if (!wanted) return { error: 'Type a city or a time zone, for example Tokyo.' }
  for (const key of KEYS) {
    const exact = zones.find((zone) => fold(key(zone)) === wanted)
    if (exact) return { id: exact.id }
  }
  const close = zones.filter((zone) => fold(zone.city).startsWith(wanted))
  if (close.length === 1) return { id: close[0].id }
  const typed = input.trim().slice(0, 40)
  if (!close.length) return { error: `No time zone is called “${typed}”. Try the largest city near you, for example London or Tokyo.` }
  const some = close.slice(0, MOST_SUGGESTIONS).map((zone) => zone.label).join(', ')
  return { error: `Several places start with “${typed}”: ${some}. Type more of the name.` }
}

/**
 * An offset from UTC in words, for example UTC+5:45.
 * @param {number} offset milliseconds
 * @returns {string}
 */
export function offsetLabel(offset) {
  const minutes = Math.round(Math.abs(offset) / 60000)
  if (!minutes) return 'UTC'
  const rest = minutes % 60 ? `:${String(minutes % 60).padStart(2, '0')}` : ''
  return `UTC${offset < 0 ? '−' : '+'}${Math.floor(minutes / 60)}${rest}`
}

function clockText(hour, minute, twelveHour) {
  const minutes = String(minute).padStart(2, '0')
  if (!twelveHour) return `${String(hour).padStart(2, '0')}:${minutes}`
  return `${hour % 12 || 12}:${minutes} ${hour < 12 ? 'am' : 'pm'}`
}

/**
 * Everything shown for one place at one moment.
 * @param {number} instant
 * @param {string} zone
 * @param {string} pickedDate YYYY-MM-DD, to say when the day differs
 * @param {boolean} twelveHour
 * @returns {{time: string, date: string, shift: number, offset: string, hour: number}}
 */
export function placeView(instant, zone, pickedDate, twelveHour) {
  const wall = wallAt(instant, zone)
  const day = new Date(Date.UTC(wall.year, wall.month - 1, wall.day))
  return {
    time: clockText(wall.hour, wall.minute, twelveHour),
    date: `${WEEKDAYS[day.getUTCDay()]} ${wall.day} ${MONTHS[wall.month - 1]} ${wall.year}`,
    shift: dayShift(pickedDate, day.toISOString().slice(0, 10)),
    offset: offsetLabel(offsetAt(instant, zone)),
    hour: wall.hour,
  }
}

/**
 * The day difference in words. Empty on the same day.
 * @param {number} shift
 * @returns {string}
 */
export function shiftLabel(shift) {
  if (!shift) return ''
  if (shift === 1) return 'next day'
  if (shift === -1) return 'previous day'
  return `${Math.abs(shift)} days ${shift > 0 ? 'later' : 'earlier'}`
}
