import { canonicalZone, fieldsAt, nextHour, readHash, resolveTime, writeHash } from './time.js'
import { describeZone, findZone, placeView, shiftLabel, zoneList } from './zones.js'

const MOST_PLACES = 12
const zones = zoneList()
const byZoneId = new Map(zones.map((zone) => [zone.id, zone]))
const viewer = canonicalZone(Intl.DateTimeFormat().resolvedOptions().timeZone ?? '') ?? 'UTC'
const twelveHour = Boolean(new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hour12)

let state = { date: '', time: '', from: viewer, second: false, places: [] }

const byId = (id) => document.getElementById(id)
const zoneFor = (id) => byZoneId.get(id) ?? describeZone(id)

function write(id, text) {
  byId(id).textContent = text
}

function element(tag, className, text = '') {
  const node = document.createElement(tag)
  node.className = className
  node.textContent = text
  return node
}

function dayStrip(hour) {
  const strip = element('div', 'strip')
  strip.setAttribute('aria-hidden', 'true')
  for (let cell = 0; cell < 24; cell += 1) {
    const night = cell < 7 || cell >= 22 ? ' night' : ''
    strip.append(element('span', `cell${night}${cell === hour ? ' now' : ''}`))
  }
  return strip
}

function removeButton(id) {
  const button = element('button', 'remove', 'Remove')
  button.type = 'button'
  button.setAttribute('aria-label', `Remove ${zoneFor(id).city}`)
  button.addEventListener('click', () => update({ places: state.places.filter((place) => place !== id) }))
  return button
}

function row({ id, name, instant, fullDate, removable }) {
  const view = placeView(instant, id, state.date, twelveHour)
  const item = element('li', 'place')
  const heading = element('h2', 'name', name)
  heading.append(element('span', 'offset', view.offset))
  const shift = shiftLabel(view.shift)
  const date = fullDate ? [view.date, shift] : shift ? [shift, view.date] : []
  item.append(heading, element('p', 'clock', view.time), element('p', shift ? 'day differs' : 'day', date.filter(Boolean).join(', ')), dayStrip(view.hour))
  if (removable) item.append(removeButton(id))
  return item
}

function rows(instant) {
  const list = [{ id: viewer, name: `Your time, ${zoneFor(viewer).city}`, instant, fullDate: true }]
  if (state.from !== viewer) list.push({ id: state.from, name: zoneFor(state.from).city, instant })
  const others = state.places.filter((id) => id !== viewer && id !== state.from)
  for (const id of others) list.push({ id, name: zoneFor(id).city, instant, removable: true })
  return list.map(row)
}

function clockNote(found) {
  const city = zoneFor(state.from).city
  if (found.kind === 'gap') {
    const moved = placeView(found.instant, state.from, state.date, twelveHour).time
    return `${state.time} does not exist in ${city} on that day, because the clocks jump forward. Showing ${moved} instead.`
  }
  return found.kind === 'repeated' ? `${state.time} happens twice in ${city} on that day, because the clocks go back. Choose which one you mean.` : ''
}

function showClockNote(found) {
  write('note', found.error ? '' : clockNote(found))
  const repeated = found.kind === 'repeated'
  byId('twice').hidden = !repeated
  if (!repeated) return
  const [first, second] = found.choices.map((instant) => placeView(instant, state.from, state.date, twelveHour).offset)
  write('first-label', `The first time (${first})`)
  write('second-label', `The second time (${second})`)
  byId(state.second ? 'second' : 'first').checked = true
}

function render() {
  const found = resolveTime(state.date, state.time, state.from, state.second)
  write('error', found.error ?? '')
  showClockNote(found)
  byId('copy').disabled = Boolean(found.error)
  if (found.error) return byId('rows').replaceChildren()
  byId('rows').replaceChildren(...rows(found.instant))
  history.replaceState(null, '', writeHash({ instant: found.instant, from: state.from, places: state.places }))
}

function update(changes) {
  state = { ...state, ...changes }
  write('status', '')
  render()
}

function showInputs() {
  byId('date').value = state.date
  byId('time').value = state.time
  byId('from').value = zoneFor(state.from).label
}

function load() {
  const linked = readHash(location.hash)
  if (linked && !linked.error) {
    const from = linked.from ?? viewer
    state = { from, places: linked.places, ...fieldsAt(linked.instant, from) }
  } else {
    state = { ...state, ...nextHour(Date.now(), state.from) }
  }
  showInputs()
  render()
  if (linked?.error) write('error', linked.error)
}

function changeSource() {
  const found = findZone(byId('from').value, zones)
  if (found.error) return write('error', found.error)
  update({ from: found.id, second: false })
  showInputs()
}

function addPlace(submitted) {
  submitted.preventDefault()
  const found = findZone(byId('place').value, zones)
  if (found.error) return write('add-error', found.error)
  const shown = [viewer, state.from, ...state.places].includes(found.id)
  if (shown) return write('add-error', `${zoneFor(found.id).city} is already shown.`)
  if (state.places.length >= MOST_PLACES) return write('add-error', `That is ${MOST_PLACES} places. Remove one before adding another.`)
  write('add-error', '')
  byId('place').value = ''
  update({ places: [...state.places, found.id] })
}

async function copyLink() {
  try {
    await navigator.clipboard.writeText(location.href)
    write('status', 'Link copied. Whoever opens it sees their own local time.')
  } catch {
    write('status', 'Could not copy. Copy the address from the address bar instead.')
  }
}

function start() {
  byId('zones').replaceChildren(...zones.map((zone) => new Option(zone.id, zone.label)))
  byId('date').addEventListener('input', () => update({ date: byId('date').value, second: false }))
  byId('time').addEventListener('input', () => update({ time: byId('time').value, second: false }))
  byId('from').addEventListener('change', changeSource)
  byId('from').addEventListener('focus', () => byId('from').select())
  byId('first').addEventListener('change', () => update({ second: false }))
  byId('second').addEventListener('change', () => update({ second: true }))
  byId('pick').addEventListener('submit', (submitted) => submitted.preventDefault())
  byId('add').addEventListener('submit', addPlace)
  byId('copy').addEventListener('click', copyLink)
  addEventListener('hashchange', load)
  load()
}

start()
