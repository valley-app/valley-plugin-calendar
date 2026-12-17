import * as React from 'react'
import { createMockValleyApi } from './harness'
import { initRuntime } from '../src/runtime'
import { describe, expect, it, vi } from 'vitest'
import { appendCalendarFile, deleteCalendarFileEntry, parseCalendarFile, editCalendarFile, saveCalendarFile } from '../src/calendarFiles'
import { dailyNoteDate, openDailyNote } from '../src/dailyNotes'

const path = 'plugins/calendar/forest.ics'
const wrap = (body: string, version = '2.0') => `BEGIN:VCALENDAR\r\nVERSION:${version}\r\nPRODID:-//Valley//Calendar//EN\r\n${body}\r\nEND:VCALENDAR\r\n`
const event = (extra = '') => `BEGIN:VEVENT\r\nUID:forest\r\nDTSTAMP:20260928T080000Z\r\nDTSTART;VALUE=DATE:20260928\r\nDTEND;VALUE=DATE:20261001\r\nSUMMARY:Canopy survey\r\n${extra}END:VEVENT`
const read = (raw: string) => parseCalendarFile(raw, path, '2026-09-01', '2026-11-30')

describe('calendar files', () => {
  it('uses exclusive all-day end dates', () => {
    expect(read(wrap(event())).entries[0]).toMatchObject({ date: '2026-09-28', endDate: '2026-09-30', startTime: undefined })
  })
  it('preserves folded Unicode, unknown fields, alarms and unrelated components while editing', () => {
    const raw = wrap(event('DESCRIPTION:Äste und\r\n  Blätter\r\nX-FOREST:keep\r\nBEGIN:VALARM\r\nACTION:DISPLAY\r\nTRIGGER:-PT15M\r\nDESCRIPTION:Observe\r\nEND:VALARM\r\n') + '\r\nBEGIN:VTODO\r\nUID:task\r\nSUMMARY:Moss\r\nEND:VTODO')
    const item = read(raw).entries[0]
    expect(item.note).toBe('Äste und Blätter')
    const saved = editCalendarFile(raw, item, { title: 'Bäume', date: item.date, endDate: item.endDate, note: item.note }, 'series')
    expect(saved).toContain('X-FOREST:keep')
    expect(saved).toContain('BEGIN:VALARM')
    expect(saved).toContain('BEGIN:VTODO')
    expect(read(saved).entries[0].title).toBe('Bäume')
  })
  it('expands recurrence and excludes canceled dates', () => {
    const raw = wrap('BEGIN:VEVENT\r\nUID:repeat\r\nDTSTART:20260928T090000Z\r\nDTEND:20260928T100000Z\r\nRRULE:FREQ=DAILY;COUNT=3\r\nEXDATE:20260929T090000Z\r\nSUMMARY:Bird count\r\nEND:VEVENT')
    expect(read(raw).entries.map(entry => entry.date)).toEqual(['2026-09-28', '2026-09-30'])
    const item = read(raw).entries[1]
    const saved = editCalendarFile(raw, item, { title: 'Revised count', date: item.date, startTime: '11:00', endTime: '12:00' }, 'occurrence')
    expect(read(saved).entries.map(entry => entry.title)).toEqual(['Bird count', 'Revised count'])
  })
  it('reads and edits free/busy duration periods without creating events', () => {
    const raw = wrap('BEGIN:VFREEBUSY\r\nUID:availability\r\nDTSTAMP:20260928T080000Z\r\nFREEBUSY;FBTYPE=BUSY-TENTATIVE:20260928T090000Z/PT1H,20260929T120000Z/PT2H\r\nEND:VFREEBUSY')
    const entries = read(raw).entries
    expect(entries).toHaveLength(2)
    expect(entries[0]).toMatchObject({ startTime: '09:00', endTime: '10:00', availability: 'BUSY-TENTATIVE' })
    const saved = editCalendarFile(raw, entries[0], { date: '2026-09-28', startTime: '10:00', endTime: '11:00' }, 'series')
    expect(read(saved).entries[0].startTime).toBe('10:00')
    expect(saved).not.toContain('VEVENT')
  })
  it('retains a legacy file version and translates supported legacy recurrence for display', () => {
    const raw = wrap('BEGIN:VEVENT\r\nUID:legacy\r\nDTSTART:20260928T090000\r\nDTEND:20260928T100000\r\nSUMMARY:Ferns\r\nEND:VEVENT', '1.0')
    const item = read(raw).entries[0]
    const saved = editCalendarFile(raw, item, { title: 'Moss', date: item.date, startTime: item.startTime, endTime: item.endTime }, 'series')
    expect(saved).toContain('VERSION:1.0')
    expect(read(raw.replace('SUMMARY:', 'RRULE:D1 #3\r\nSUMMARY:')).entries).toHaveLength(3)
  })
  it('reports malformed documents and unsupported legacy recurrence', () => {
    expect(read('invalid').errors.length).toBeGreaterThan(0)
    expect(read(wrap(event('RRULE:UNKNOWN\r\n'), '1.0')).errors.length).toBeGreaterThan(0)
  })
  it('rejects reversed time ranges', () => {
    const raw = wrap(event())
    expect(() => editCalendarFile(raw, read(raw).entries[0], { startTime: '12:00', endTime: '11:00' }, 'series')).toThrow('end after')
  })
})

describe('daily note filenames', () => {
  it('recognizes only real dates immediately inside the selected folder', () => {
    expect(dailyNoteDate('plugins/calendar/dailynotes/2028-02-29.md', 'plugins/calendar/dailynotes')).toBe('2028-02-29')
    for (const name of ['2026-02-29.md', '2026-2-02.md', '2026-09-31.md', 'nested/2026-09-28.md', '2026-09-28.txt']) expect(dailyNoteDate(`plugins/calendar/dailynotes/${name}`, 'plugins/calendar/dailynotes')).toBeNull()
  })
})

describe('calendar file mutation boundaries', () => {
  it('moves an entire recurring series relative to the selected occurrence', () => {
    const raw = wrap(event('RRULE:FREQ=DAILY;COUNT=3\r\n'))
    const item = read(raw).entries[1]
    const saved = editCalendarFile(raw, item, { title: 'Moved', date: '2026-09-30', endDate: '2026-10-02' }, 'series')
    expect(read(saved).entries.map(entry => entry.date)).toEqual(['2026-09-29', '2026-09-30', '2026-10-01'])
  })
  it('edits legacy occurrences while retaining the original recurrence syntax', () => {
    const raw = wrap(event('RRULE:D1 #3\r\n'), '1.0')
    const saved = editCalendarFile(raw, read(raw).entries[1], { title: 'Changed observation', date: '2026-09-29' }, 'occurrence')
    expect(saved).toContain('RRULE:D1 #3')
    expect(saved).not.toContain('FREQ=')
    expect(read(saved).entries.filter(entry => entry.date === '2026-09-29')).toHaveLength(1)
  })
  it('keeps embedded timezone rules and exception TZIDs across a DST boundary', () => {
    const zone = 'BEGIN:VTIMEZONE\r\nTZID:Forest/Seasonal\r\nBEGIN:STANDARD\r\nDTSTART:19701025T030000\r\nTZOFFSETFROM:+0200\r\nTZOFFSETTO:+0100\r\nRRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU\r\nEND:STANDARD\r\nBEGIN:DAYLIGHT\r\nDTSTART:19700329T020000\r\nTZOFFSETFROM:+0100\r\nTZOFFSETTO:+0200\r\nRRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU\r\nEND:DAYLIGHT\r\nEND:VTIMEZONE'
    const raw = wrap(zone + '\r\nBEGIN:VEVENT\r\nUID:seasonal\r\nDTSTART;TZID=Forest/Seasonal:20261024T090000\r\nDTEND;TZID=Forest/Seasonal:20261024T100000\r\nRRULE:FREQ=DAILY;COUNT=3\r\nSUMMARY:Dawn count\r\nEND:VEVENT')
    expect(read(raw).entries.map(entry => entry.startTime)).toEqual(['09:00', '09:00', '09:00'])
    expect(read(raw).entries[1].timeZone).toBe('Forest/Seasonal')
    const withAlarm = raw.replace('SUMMARY:Dawn count', 'BEGIN:VALARM\r\nACTION:DISPLAY\r\nTRIGGER:-PT1H\r\nEND:VALARM\r\nSUMMARY:Dawn count')
    expect(read(withAlarm).entries.map(entry => new Date(entry.alarmTimes![0].at).toISOString())).toEqual(['2026-10-24T06:00:00.000Z', '2026-10-25T07:00:00.000Z', '2026-10-26T07:00:00.000Z'])
    const saved = editCalendarFile(raw, read(raw).entries[1], { title: 'Later count', date: '2026-10-25', startTime: '11:00', endTime: '12:00' }, 'occurrence')
    expect(saved).toContain(zone)
    expect(saved).toContain('RECURRENCE-ID;TZID=Forest/Seasonal:20261025T090000')
    expect(read(saved).entries.map(entry => entry.startTime)).toEqual(['09:00', '11:00', '09:00'])
  })
})


describe('guarded calendar documents', () => {
  it('retains revisions and rejects concurrent edits without an unguarded write', async () => {
    const mock = createMockValleyApi()
    const dispose = initRuntime({ ...mock.api, React })
    for (const key of ['stat', 'readTextDocument', 'writeTextDocumentGuarded', 'createTextDocumentGuarded', 'writeFile'] as const) vi.spyOn(mock.api.realm, key)
    const raw = wrap(event())
    vi.mocked(mock.api.realm.writeTextDocumentGuarded).mockResolvedValue({ ok: false, reason: 'conflict' } as never)
    await expect(saveCalendarFile(read(raw).entries[0], { title: 'Draft', date: '2026-09-28' }, 'series', { content: raw, revisionToken: 'original' })).rejects.toThrow('draft is preserved')
    expect(mock.api.realm.writeTextDocumentGuarded).toHaveBeenCalledWith(path, expect.stringContaining('SUMMARY:Draft'), 'original')
    expect(mock.api.realm.writeFile).not.toHaveBeenCalled()
    await dispose()
  })
  it('removes one source component without changing an unrelated folded component', async () => {
    const mock = createMockValleyApi()
    const dispose = initRuntime({ ...mock.api, React })
    for (const key of ['stat', 'readTextDocument', 'writeTextDocumentGuarded', 'createTextDocumentGuarded', 'writeFile'] as const) vi.spyOn(mock.api.realm, key)
    const other = 'BEGIN:VEVENT\r\nUID:moss\r\nDTSTART;VALUE=DATE:20260930\r\nSUMMARY:Moss and\r\n  lichens\r\nEND:VEVENT'
    const raw = wrap(event() + '\r\n' + other)
    vi.mocked(mock.api.realm.readTextDocument).mockResolvedValue({ content: raw, revisionToken: 'original' } as never)
    vi.mocked(mock.api.realm.writeTextDocumentGuarded).mockResolvedValue({ ok: true } as never)
    await deleteCalendarFileEntry(read(raw).entries[0])
    const saved = vi.mocked(mock.api.realm.writeTextDocumentGuarded).mock.calls[0][1]
    expect(saved).toContain(other)
    expect(saved).not.toContain('UID:forest')
    await dispose()
  })
  it('creates events and UTC availability inside the source file', () => {
    const raw = wrap(event())
    expect(read(appendCalendarFile(raw, path, { title: 'Moss', date: '2026-09-28' })).entries).toHaveLength(2)
    const busy = appendCalendarFile(wrap(''), 'forest.ifb', { title: 'BUSY', date: '2026-09-28', startTime: '09:00', endTime: '10:00' })
    expect(busy).toContain('FREEBUSY;FBTYPE=BUSY:20260928T090000Z/20260928T100000Z')
    expect(busy).not.toContain('VEVENT')
  })
  it('opens an existing daily note without writing and creates an absent note once', async () => {
    const mock = createMockValleyApi()
    const dispose = initRuntime({ ...mock.api, React })
    for (const key of ['stat', 'readTextDocument', 'writeTextDocumentGuarded', 'createTextDocumentGuarded', 'writeFile'] as const) vi.spyOn(mock.api.realm, key)
    vi.mocked(mock.api.realm.stat).mockResolvedValue({ size: 10 } as never)
    await openDailyNote('2026-09-28')
    expect(mock.api.realm.createTextDocumentGuarded).not.toHaveBeenCalled()
    vi.mocked(mock.api.realm.stat).mockResolvedValue(null)
    vi.mocked(mock.api.realm.createTextDocumentGuarded).mockResolvedValue({ ok: true } as never)
    await openDailyNote('2026-09-29')
    expect(mock.api.realm.createTextDocumentGuarded).toHaveBeenCalledWith('plugins/calendar/dailynotes/2026-09-29.md', '# 2026-09-29\n\n')
    await expect(openDailyNote('2026-02-29')).rejects.toThrow()
    await dispose()
  })
})

it('extracts relative and absolute display alarms without adding a default alarm', () => {
  const raw = wrap('BEGIN:VEVENT\r\nUID:alarm\r\nDTSTART:20260928T090000Z\r\nDTEND:20260928T100000Z\r\nRRULE:FREQ=DAILY;COUNT=2\r\nSUMMARY:Bird count\r\nBEGIN:VALARM\r\nACTION:DISPLAY\r\nTRIGGER:-PT10M\r\nEND:VALARM\r\nEND:VEVENT')
  const entries = read(raw).entries
  expect(entries.map(entry => entry.alarmTimes?.map(alarm => new Date(alarm.at).toISOString()))).toEqual([['2026-09-28T08:50:00.000Z'], ['2026-09-29T08:50:00.000Z']])
  expect(read(wrap(event())).entries[0].alarmTimes ?? []).toEqual([])
})

describe('calendar file entry identity (landing 1.12)', () => {
  const changed = 'This entry changed in its calendar file. Nothing was changed; try again on the updated calendar.'
  const entryChanged = 'This entry changed in its calendar file. Nothing was changed; try again on the updated calendar.'
  const sharedUid = 'This series shares its UID with another series in the file. Edit the whole series instead.'
  const plain = (summary: string, day: string) => `BEGIN:VEVENT\r\nDTSTAMP:20260928T080000Z\r\nDTSTART;VALUE=DATE:${day}\r\nSUMMARY:${summary}\r\nEND:VEVENT`
  const alder = plain('Alder', '20260928'), xylem = plain('Xylem', '20260929'), birch = plain('Birch', '20260930')
  const series = (start: string, summary: string, extra = '') => `BEGIN:VEVENT\r\nUID:shared\r\nDTSTAMP:20260928T080000Z\r\nDTSTART:${start}\r\nDTEND:${start.replace('T09', 'T10')}\r\nRRULE:FREQ=DAILY;COUNT=3\r\nSUMMARY:${summary}\r\n${extra}END:VEVENT`
  const exception = (summary: string, uid = 'forest') => `BEGIN:VEVENT\r\nUID:${uid}\r\nDTSTAMP:20260928T080000Z\r\nRECURRENCE-ID;VALUE=DATE:20260929\r\nDTSTART;VALUE=DATE:20260929\r\nSUMMARY:${summary}\r\nEND:VEVENT`
  const titles = (raw: string) => read(raw).entries.map(entry => entry.title)

  it('refuses a stale entry when [A, A] became [X, A, A] and leaves the file as it was', () => {
    const second = read(wrap(`${alder}\r\n${alder}`)).entries[1]
    const now = wrap(`${xylem}\r\n${alder}\r\n${alder}`)
    expect(() => editCalendarFile(now, second, { title: 'Beech', date: second.date }, 'series')).toThrow(changed)
  })
  it('writes into the exact entry among equal entries without UID', () => {
    const raw = wrap(`${xylem}\r\n${alder}\r\n${alder}`)
    const saved = editCalendarFile(raw, read(raw).entries[2], { title: 'Beech', date: '2026-09-28' }, 'series')
    expect(titles(saved)).toEqual(['Xylem', 'Alder', 'Beech'])
    const first = editCalendarFile(raw, read(raw).entries[0], { title: 'Phloem', date: '2026-09-29' }, 'series')
    expect(titles(first)).toEqual(['Phloem', 'Alder', 'Alder'])
  })
  it('refuses an entry without UID whose place now holds another entry', () => {
    const stale = read(wrap(`${alder}\r\n${birch}`)).entries[0]
    expect(() => editCalendarFile(wrap(`${birch}\r\n${alder}`), stale, { title: 'Beech', date: stale.date }, 'series')).toThrow(changed)
  })
  it('refuses an entry changed outside between opening and saving, and allows a change to another entry', () => {
    const raw = wrap(`${event()}\r\n${alder}`)
    const opened = read(raw).entries[0]
    expect(() => editCalendarFile(raw.replace('Canopy survey', 'Canopy count'), opened, { title: 'Beech', date: opened.date }, 'series')).toThrow(changed)
    const saved = editCalendarFile(raw.replace('Alder', 'Alder grove'), opened, { title: 'Beech', date: opened.date, endDate: opened.endDate }, 'series')
    expect(titles(saved)).toEqual(['Beech', 'Alder grove'])
  })
  it('refuses an occurrence whose exception was added or changed outside', () => {
    const raw = wrap(event('RRULE:FREQ=DAILY;COUNT=3\r\n'))
    const opened = read(raw).entries[1]
    expect(() => editCalendarFile(wrap(`${event('RRULE:FREQ=DAILY;COUNT=3\r\n')}\r\n${exception('Moss')}`), opened, { title: 'Beech', date: opened.date }, 'occurrence')).toThrow(changed)
    const withException = wrap(`${event('RRULE:FREQ=DAILY;COUNT=3\r\n')}\r\n${exception('Moss')}`)
    const fromException = read(withException).entries[1]
    expect(fromException.title).toBe('Moss')
    expect(() => editCalendarFile(withException.replace('SUMMARY:Moss', 'SUMMARY:Lichen'), fromException, { title: 'Beech', date: fromException.date }, 'occurrence')).toThrow(changed)
    expect(titles(editCalendarFile(withException, fromException, { title: 'Beech', date: fromException.date }, 'occurrence'))).toEqual(['Canopy survey', 'Beech', 'Canopy survey'])
  })
  it('never writes into the exception of another series with the same UID', () => {
    const raw = wrap(`${series('20260928T090000Z', 'First')}\r\n${series('20260929T090000Z', 'Second')}\r\nBEGIN:VEVENT\r\nUID:shared\r\nDTSTAMP:20260928T080000Z\r\nRECURRENCE-ID:20260930T090000Z\r\nDTSTART:20260930T110000Z\r\nDTEND:20260930T120000Z\r\nSUMMARY:Second moved\r\nEND:VEVENT`)
    const first = read(raw).entries.find(entry => entry.component === 0 && entry.date === '2026-09-30')!
    expect(() => editCalendarFile(raw, first, { title: 'Beech', date: first.date, startTime: '09:00', endTime: '10:00' }, 'occurrence')).toThrow(sharedUid)
    const saved = editCalendarFile(raw, first, { title: 'First renamed', date: first.date, startTime: '09:00', endTime: '10:00' }, 'series')
    expect(saved).toContain('SUMMARY:Second moved')
    expect(saved).toContain('SUMMARY:First renamed')
  })
  it('still saves ordinary, occurrence and series edits, twice in a row and after an undo', () => {
    const raw = wrap(event('RRULE:FREQ=DAILY;COUNT=3\r\n'))
    const once = editCalendarFile(raw, read(raw).entries[1], { title: 'Moss', date: '2026-09-29' }, 'occurrence')
    const twice = editCalendarFile(once, read(once).entries[1], { title: 'Lichen', date: '2026-09-29' }, 'occurrence')
    expect(titles(twice)).toEqual(['Canopy survey', 'Lichen', 'Canopy survey'])
    expect(twice.match(/RECURRENCE-ID/g)).toHaveLength(1)
    const all = editCalendarFile(twice, read(twice).entries[0], { title: 'Ferns', date: '2026-09-28' }, 'series')
    expect(titles(all)).toEqual(['Ferns', 'Lichen', 'Ferns'])
    const plainRaw = wrap(event())
    const edited = editCalendarFile(plainRaw, read(plainRaw).entries[0], { title: 'Beech', date: '2026-09-28', endDate: '2026-09-30' }, 'series')
    const again = editCalendarFile(edited, read(edited).entries[0], { title: 'Birch', date: '2026-09-28', endDate: '2026-09-30' }, 'series')
    expect(titles(again)).toEqual(['Birch'])
    expect(() => editCalendarFile(plainRaw, read(edited).entries[0], { title: 'Oak', date: '2026-09-28' }, 'series')).toThrow(changed)
    expect(titles(editCalendarFile(plainRaw, read(plainRaw).entries[0], { title: 'Oak', date: '2026-09-28', endDate: '2026-09-30' }, 'series'))).toEqual(['Oak'])
  })
  it('refuses to move or delete a stale entry and writes nothing', async () => {
    const mock = createMockValleyApi()
    const dispose = initRuntime({ ...mock.api, React })
    for (const key of ['readTextDocument', 'writeTextDocumentGuarded', 'writeFile'] as const) vi.spyOn(mock.api.realm, key)
    const stale = read(wrap(`${alder}\r\n${birch}`)).entries[0]
    const now = wrap(`${birch}\r\n${alder}`)
    vi.mocked(mock.api.realm.readTextDocument).mockResolvedValue({ content: now, revisionToken: 'now' } as never)
    vi.mocked(mock.api.realm.writeTextDocumentGuarded).mockResolvedValue({ ok: true } as never)
    await expect(saveCalendarFile(stale, { date: '2026-10-01' }, 'occurrence', { content: now, revisionToken: 'now' })).rejects.toThrow(entryChanged)
    await expect(deleteCalendarFileEntry(stale)).rejects.toThrow(entryChanged)
    expect(mock.api.realm.writeTextDocumentGuarded).not.toHaveBeenCalled()
    const fresh = read(now).entries[1]
    await deleteCalendarFileEntry(fresh)
    expect(titles(vi.mocked(mock.api.realm.writeTextDocumentGuarded).mock.calls[0][1])).toEqual(['Birch'])
    await dispose()
  })
})

describe('calendar file entry identity, reader findings (landing 1.12)', () => {
  const zone = 'BEGIN:VTIMEZONE\r\nTZID:Forest/Seasonal\r\nBEGIN:STANDARD\r\nDTSTART:19701025T030000\r\nTZOFFSETFROM:+0200\r\nTZOFFSETTO:+0100\r\nRRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU\r\nEND:STANDARD\r\nBEGIN:DAYLIGHT\r\nDTSTART:19700329T020000\r\nTZOFFSETFROM:+0100\r\nTZOFFSETTO:+0200\r\nRRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU\r\nEND:DAYLIGHT\r\nEND:VTIMEZONE'
  const sharedUid = 'This series shares its UID with another series in the file. Edit the whole series instead.'
  const titles = (raw: string) => read(raw).entries.map(entry => entry.title)
  const daily = (extra = '') => `BEGIN:VEVENT\r\n${extra}DTSTAMP:20260928T080000Z\r\nDTSTART:20260928T090000Z\r\nDTEND:20260928T100000Z\r\nRRULE:FREQ=DAILY;COUNT=4\r\nSUMMARY:Daily\r\nEND:VEVENT`
  const single = 'BEGIN:VEVENT\r\nDTSTAMP:20260928T080000Z\r\nDTSTART:20260930T140000Z\r\nDTEND:20260930T150000Z\r\nSUMMARY:Single\r\nEND:VEVENT'
  const deleted = async (raw: string, entry: ReturnType<typeof read>['entries'][number]): Promise<string> => {
    const mock = createMockValleyApi()
    const dispose = initRuntime({ ...mock.api, React })
    vi.spyOn(mock.api.realm, 'readTextDocument').mockResolvedValue({ content: raw, revisionToken: 'now' } as never)
    const write = vi.spyOn(mock.api.realm, 'writeTextDocumentGuarded').mockResolvedValue({ ok: true } as never)
    try { await deleteCalendarFileEntry(entry); return write.mock.calls[0][1] } finally { await dispose() }
  }
  it('edits, moves and deletes an occurrence whose exception names its RECURRENCE-ID in UTC (F1)', async () => {
    const raw = wrap(`${zone}\r\nBEGIN:VEVENT\r\nUID:seasonal\r\nDTSTAMP:20260928T080000Z\r\nDTSTART;TZID=Forest/Seasonal:20261024T090000\r\nDTEND;TZID=Forest/Seasonal:20261024T100000\r\nRRULE:FREQ=DAILY;COUNT=3\r\nSUMMARY:Dawn count\r\nEND:VEVENT\r\nBEGIN:VEVENT\r\nUID:seasonal\r\nDTSTAMP:20260928T080000Z\r\nRECURRENCE-ID:20261025T080000Z\r\nDTSTART;TZID=Forest/Seasonal:20261025T110000\r\nDTEND;TZID=Forest/Seasonal:20261025T120000\r\nSUMMARY:Later count\r\nEND:VEVENT`)
    const later = read(raw).entries[1]
    expect(later).toMatchObject({ title: 'Later count', startTime: '11:00' })
    const edited = editCalendarFile(raw, later, { title: 'Moss count', date: later.date, startTime: '11:00', endTime: '12:00' }, 'occurrence')
    expect(titles(edited)).toEqual(['Dawn count', 'Moss count', 'Dawn count'])
    expect(edited.match(/RECURRENCE-ID/g)).toHaveLength(1)
    expect(titles(editCalendarFile(raw, later, { title: 'Ferns', date: later.date, startTime: '09:00', endTime: '10:00' }, 'series'))).toEqual(['Ferns', 'Later count', 'Ferns'])
    expect(read(await deleted(raw, later)).entries.map(entry => entry.date)).toEqual(['2026-10-24', '2026-10-26'])
  })
  it('edits, moves and deletes occurrences after a RANGE=THISANDFUTURE exception (F2)', async () => {
    const raw = wrap(`${daily('UID:forest\r\n')}\r\nBEGIN:VEVENT\r\nUID:forest\r\nDTSTAMP:20260928T080000Z\r\nRECURRENCE-ID;RANGE=THISANDFUTURE:20260929T090000Z\r\nDTSTART:20260929T110000Z\r\nDTEND:20260929T120000Z\r\nSUMMARY:Later on\r\nEND:VEVENT`)
    const entries = read(raw).entries
    expect(entries.map(entry => entry.title)).toEqual(['Daily', 'Later on', 'Later on', 'Later on'])
    expect(entries[1].exception).toBeDefined()
    const third = entries[2]
    expect(third.exception).toBeUndefined()
    expect(read(editCalendarFile(raw, third, { title: 'Moss', date: third.date, startTime: '13:00', endTime: '14:00' }, 'occurrence')).entries.find(entry => entry.date === '2026-09-30')?.title).toBe('Moss')
    expect(editCalendarFile(raw, third, { title: 'Ferns', date: third.date, startTime: '09:00', endTime: '10:00' }, 'series')).toContain('SUMMARY:Ferns')
    expect(read(await deleted(raw, third)).entries.map(entry => entry.date)).toEqual(['2026-09-28', '2026-09-29', '2026-10-01'])
    expect(() => editCalendarFile(raw.replace('SUMMARY:Later on', 'SUMMARY:Later still'), entries[1], { title: 'Moss', date: entries[1].date }, 'occurrence')).toThrow('This entry changed in its calendar file.')
  })
  it('edits an occurrence of a series without UID beside other entries without UID (F3)', () => {
    const vcs = wrap(`${daily().replace('RRULE:FREQ=DAILY;COUNT=4', 'RRULE:D1 #4')}\r\n${single}`, '1.0')
    const legacy = editCalendarFile(vcs, read(vcs).entries[1], { title: 'Daily moved', date: '2026-09-29', startTime: '11:00', endTime: '12:00' }, 'occurrence')
    expect(titles(legacy).sort()).toEqual(['Daily', 'Daily', 'Daily', 'Daily moved', 'Single'])
    const ics = wrap(`${daily()}\r\n${single}`)
    const once = editCalendarFile(ics, read(ics).entries[1], { title: 'Daily moved', date: '2026-09-29', startTime: '11:00', endTime: '12:00' }, 'occurrence')
    expect(titles(once)).toEqual(['Daily', 'Daily moved', 'Daily', 'Daily', 'Single'])
    const twice = editCalendarFile(once, read(once).entries[1], { title: 'Daily moved again', date: '2026-09-29', startTime: '11:00', endTime: '12:00' }, 'occurrence')
    expect(titles(twice)).toEqual(['Daily', 'Daily moved again', 'Daily', 'Daily', 'Single'])
    expect(twice.match(/RECURRENCE-ID/g)).toHaveLength(1)
    const two = wrap(`${daily()}\r\n${daily().replace('SUMMARY:Daily', 'SUMMARY:Other')}`)
    expect(() => editCalendarFile(two, read(two).entries[1], { title: 'Moss', date: '2026-09-28' }, 'occurrence')).toThrow(sharedUid)
  })
  it('deletes a component with others after it and keeps them byte for byte (F5)', async () => {
    const entry = (summary: string) => `BEGIN:VEVENT\r\nDTSTAMP:20260928T080000Z\r\nDTSTART;VALUE=DATE:20260928\r\nSUMMARY:${summary}\r\nEND:VEVENT`
    const tail = 'BEGIN:VEVENT\r\nUID:moss\r\nDTSTART;VALUE=DATE:20260930\r\nSUMMARY:Moss and\r\n  lichens\r\nX-FOREST:keep\r\nEND:VEVENT'
    const raw = wrap(`${entry('Alder')}\r\n${entry('Alder')}\r\n${entry('Birch')}\r\n${tail}`)
    const saved = await deleted(raw, read(raw).entries[1])
    expect(saved).toBe(wrap(`${entry('Alder')}\r\n${entry('Birch')}\r\n${tail}`))
  })
})

it('keeps URL, ATTACH and CATEGORIES with their parameters when only the title changes (G2-gods2-ui-139)', () => {
  const lines = ['URL;X-LABEL=Survey:https://example.com/survey', 'ATTACH;FMTTYPE=application/pdf:assets/map.pdf', 'CATEGORIES;LANGUAGE=de:Wald,Moos']
  const raw = wrap(event(lines.map(line => `${line}\r\n`).join('')))
  const item = read(raw).entries[0]
  const saved = editCalendarFile(raw, item, { title: 'Bäume', date: item.date, endDate: item.endDate, urls: item.urls, attachments: item.attachments, tags: item.tags }, 'series')
  for (const line of lines) expect(saved).toContain(`\r\n${line}\r\n`)
  const changed = editCalendarFile(raw, item, { title: 'Bäume', date: item.date, endDate: item.endDate, urls: [...item.urls!, 'https://example.com/more'], attachments: [], tags: ['Wald'] }, 'series')
  expect(changed).toContain('\r\nURL;X-LABEL=Survey:https://example.com/survey\r\n')
  expect(changed).toContain('\r\nURL:https://example.com/more\r\n')
  expect(changed).not.toContain('ATTACH')
  expect(read(changed).entries[0]).toMatchObject({ title: 'Bäume', tags: ['Wald'] })
})

it('counts equal URL and ATTACH values when one is removed or a duplicate is added', () => {
  const url = 'https://example.com/survey'
  const file = 'assets/map.pdf'
  const lines = [`URL;X-L=one:${url}`, `URL;X-L=two:${url}`, `ATTACH;X-L=one:${file}`, `ATTACH;X-L=two:${file}`]
  const raw = wrap(event(lines.map(line => `${line}\r\n`).join('')))
  const item = read(raw).entries[0]
  expect(item).toMatchObject({ urls: [url, url], attachments: [file, file] })
  const dropped = editCalendarFile(raw, item, { title: item.title, date: item.date, endDate: item.endDate, urls: [url], attachments: [file] }, 'series')
  expect.soft(dropped.match(/\r\nURL[;:]/g)).toHaveLength(1)
  expect.soft(dropped.match(/\r\nATTACH[;:]/g)).toHaveLength(1)
  expect.soft(read(dropped).entries[0]).toMatchObject({ urls: [url], attachments: [file] })
  const single = wrap(event(`URL:${url}\r\nATTACH:${file}\r\n`))
  const one = read(single).entries[0]
  const added = editCalendarFile(single, one, { title: one.title, date: one.date, endDate: one.endDate, urls: [url, url], attachments: [file, file] }, 'series')
  expect.soft(added.match(/\r\nURL[;:]/g)).toHaveLength(2)
  expect.soft(added.match(/\r\nATTACH[;:]/g)).toHaveLength(2)
  expect(read(added).entries[0]).toMatchObject({ urls: [url, url], attachments: [file, file] })
})
