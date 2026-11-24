import { appendCalendarFile, editCalendarFile } from './calendarFiles'
import { useCalendarFileEditor, type CalendarFileEditor } from './calendarEditor'
import { React, api } from './runtime'
import type { CSSProperties, ReactElement, ReactNode } from 'react'
import { parseAppOpenUrl } from '@valley/plugin-sdk/paths'
import { paletteCssValue } from '@valley/plugin-sdk/palette'
import {
  AttachmentCard,
  FileSearchField,
  LocationField,
  type EventLocation
} from './fields'
import { appendEvent, loadEvents, newEvent, normalizeEventUrl, updateEvent, type DocumentRevision } from './events'
import { createSourcedItem, creatableSources, updateSourcedItem } from './itemSources'
import { ChevronDown, FileText, Flag, Hash, Link, MapPin, Plus, Tags, X } from './icons'
import type { CalItem } from './items'
import { uiText } from './localization'
import { useCalendarFileActions, type CalendarFileFormState } from './fileViewCommands'
import type { MountedPluginView, UiMenuItem } from '@valley/plugin-sdk'

// ── quick-add popover ────────────────────────────────────────────────────────
//
// One composer for both kinds of dated thing. The two used to be separate JSX
// branches that had quietly drifted apart — the event grew attachments and
// links, the contributed item grew tags and a priority, and neither ever gained
// the other's. There is now a single field list; only priority is conditional,
// because only a contributed item has one.

type SourcePriority = 'normal' | 'low' | 'medium' | 'high'

const SOURCE_PRIORITIES: SourcePriority[] = ['normal', 'low', 'medium', 'high']
const PRIORITY_LABEL_KEYS: Record<SourcePriority, string> = {
  normal: 'calendar.priority.none',
  low: 'calendar.priority.low',
  medium: 'calendar.priority.medium',
  high: 'calendar.priority.high'
}

export interface QuickAddState {
  date: string
  startTime?: string
  endTime?: string
  /** `event` = the Calendar's own record; anything else is a
   *  `calendar.itemSource` id (the first creatable source is the default). */
  kind?: string
  sourceFilePath?: string
  editItem?: CalItem
  anchor?: { x: number; y: number }
}

interface EventDraft {
  fields: Map<string, unknown>
  listeners: Set<() => void>
  editor?: CalendarFileEditor
}

function eventDraft(key: string): EventDraft {
  const drafts = api.runtime.getOrCreate('calendar.eventDrafts', () => new Map<string, EventDraft>())
  let draft = drafts.get(key)
  if (!draft) {
    draft = { fields: new Map(), listeners: new Set() }
    drafts.set(key, draft)
  }
  return draft
}

function useEventField<T>(key: string, field: string, initial: T | (() => T)): [T, React.Dispatch<React.SetStateAction<T>>] {
  const draft = eventDraft(key)
  const initialRef = React.useRef(initial)
  initialRef.current = initial
  const read = React.useCallback((): T => {
    if (!draft.fields.has(field)) {
      const seed = initialRef.current
      draft.fields.set(field, typeof seed === 'function' ? (seed as () => T)() : seed)
    }
    return draft.fields.get(field) as T
  }, [draft, field])
  const value = React.useSyncExternalStore(React.useCallback((listener) => {
    draft.listeners.add(listener)
    return () => { draft.listeners.delete(listener) }
  }, [draft]), read, read)
  const setValue = React.useCallback((next: React.SetStateAction<T>) => {
    const previous = read()
    const value = typeof next === 'function' ? (next as (previous: T) => T)(previous) : next
    if (Object.is(previous, value)) return
    if (!['busy', 'error', 'expectedUpdatedAt', 'documentRevision', 'details'].includes(field) && draft.editor && !draft.editor.change()) return
    draft.fields.set(field, value)
    for (const listener of draft.listeners) listener()
  }, [draft, field, read])
  return [value, setValue]
}

/** A titled block of fields. The label is what turns a stack of grey boxes into
 *  a form you can skim. */
function Section({ title, children }: { title: string; children: ReactNode }): ReactElement {
  return (
    <div className="calendar-quickadd-section">
      <span className="calendar-quickadd-section-label">{title}</span>
      {children}
    </div>
  )
}

/** One labelled row: a leading glyph, then the control. */
function Row({ glyph, children }: { glyph: ReactNode; children: ReactNode }): ReactElement {
  return (
    <div className="calendar-quickadd-row">
      <span className="calendar-quickadd-row-glyph" aria-hidden="true">{glyph}</span>
      <div className="calendar-quickadd-row-body">{children}</div>
    </div>
  )
}

function menuDot(color: string): ReactElement {
  return (
    <svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true">
      <circle cx="5" cy="5" r="5" style={{ fill: paletteCssValue(color) }} />
    </svg>
  )
}

/**
 * Single Group button with submenu arrows for groups that have subgroups.
 * Clicking a main group selects it directly; hovering (or pressing →) opens its
 * submenu to pick any subgroup.
 */
function GroupPicker({
  value,
  groups,
  disabled,
  onChange
}: {
  value: string
  groups: readonly import('./localGroups').CalendarGroup[]
  disabled?: boolean
  onChange: (groupId: string) => void
}): ReactElement {
  const buttonRef = React.useRef<HTMLButtonElement>(null)
  const [open, setOpen] = React.useState(false)
  const openRef = React.useRef(false)
  const swallowClick = React.useRef(false)

  const mainGroups = groups.filter((group) => !group.parent || !groups.some((candidate) => candidate.id === group.parent))
  const selected = groups.find((group) => group.id === value)
  const parent = selected?.parent ? groups.find((group) => group.id === selected.parent) : undefined

  const openMenu = async (): Promise<void> => {
    const anchor = buttonRef.current
    if (!anchor || disabled || openRef.current) return
    openRef.current = true
    setOpen(true)
    const items: UiMenuItem[] = [
      {
        id: 'group:none',
        label: uiText('auto.f6b2246c64fa'),
        type: 'checkbox',
        checked: !selected,
        onSelect: () => onChange('')
      },
      ...mainGroups.map((group): UiMenuItem => {
        const subgroups = groups.filter((candidate) => candidate.parent === group.id)
        return {
          id: `group:${group.id}`,
          label: group.name,
          icon: menuDot(group.color),
          type: 'checkbox',
          checked: selected?.id === group.id,
          onSelect: () => onChange(group.id),
          ...(subgroups.length > 0 ? {
            submenu: subgroups.map((sub): UiMenuItem => ({
              id: `group:${sub.id}`,
              label: sub.name,
              icon: menuDot(sub.color),
              type: 'checkbox',
              checked: selected?.id === sub.id,
              onSelect: () => onChange(sub.id)
            }))
          } : {})
        }
      })
    ]
    try {
      await api.ui.openMenu(items, { anchor, align: 'start' })
    } finally {
      openRef.current = false
      setOpen(false)
    }
  }

  return (
    <button
      ref={buttonRef}
      type="button"
      className="calendar-quickadd-group-btn"
      role="combobox"
      aria-haspopup="menu"
      aria-expanded={open}
      aria-label={uiText('auto.dbed7864623f')}
      disabled={disabled}
      data-open={open ? 'true' : undefined}
      onMouseDown={() => { swallowClick.current = openRef.current }}
      onClick={() => {
        const swallow = swallowClick.current
        swallowClick.current = false
        if (!swallow) void openMenu()
      }}
      onKeyDown={(event) => {
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
        event.preventDefault()
        void openMenu()
      }}
    >
      {selected && (
        <span
          className="calendar-quickadd-group-dot"
          style={{ ['--dot-color' as string]: paletteCssValue(selected.color) } as CSSProperties}
          aria-hidden="true"
        />
      )}
      <span className="calendar-quickadd-group-label">
        {selected ? (
          <>
            {parent && <span className="calendar-quickadd-group-parent">{parent.name} · </span>}
            {selected.name}
          </>
        ) : uiText('auto.f6b2246c64fa')}
      </span>
      <ChevronDown className="calendar-quickadd-group-caret" aria-hidden="true" />
    </button>
  )
}

interface QuickAddProps {
  state: QuickAddState
  groups: import('./localGroups').CalendarGroup[]
  onClose: () => void
  onAdded: () => void
  fileEditor?: CalendarFileEditor
  mountedView?: MountedPluginView
  /** Filled with this editor's cancel while it is open, for calendar:close-editor. */
  closeRef?: { current: (() => Promise<boolean>) | null }
}

export function QuickAdd(props: QuickAddProps): ReactElement | null {
  const path = props.state.editItem?.file?.path ?? props.state.sourceFilePath
  const ownEditor = useCalendarFileEditor(props.fileEditor ? undefined : path)
  const initial = React.useRef({ ...props, fileEditor: props.fileEditor ?? ownEditor })
  const draftInstance = React.useRef(crypto.randomUUID())
  React.useEffect(() => {
    const current = initial.current
    const detachDraft = current.fileEditor?.attachDraft(!current.state.editItem)
    const control = { canDismiss: async () => true }
    const target = current.state.anchor ?? { x: 24, y: 76 }
    const focus = document.activeElement as HTMLElement | null
    let closePopover: (() => void) | undefined
    let mounted = true
    let finished = false
    const finish = (): void => {
      if (!mounted || finished) return
      finished = true
      current.onClose()
      focus?.focus()
    }
    void api.ui.openPopover(({ close }) => {
      closePopover = close
      return <QuickAddForm {...current} draftInstance={draftInstance.current} dismissControl={control} onDismiss={finish} onClose={() => { close(); finish() }} />
    }, target, { width: 360, className: 'calendar-editor-popover', ariaLabel: uiText('calendar.quickadd.kind'), beforeDismiss: () => control.canDismiss() })
      .then(finish)
    return () => { mounted = false; closePopover?.(); detachDraft?.() }
  }, [])
  return null
}

function QuickAddForm({ state, groups, onClose, onAdded, fileEditor, mountedView, closeRef, draftInstance, dismissControl, onDismiss }: QuickAddProps & { draftInstance: string; dismissControl: { canDismiss(): Promise<boolean> }; onDismiss: () => void }): ReactElement {
  React.useEffect(() => onDismiss, [onDismiss])
  const editing = state.editItem
  const closing = React.useRef(false)
  const sharedDraftKey = editing ? `${editing.sourceId ?? editing.kind}:${editing.id}` : `new:${state.kind ?? ''}:${state.date}:${state.startTime ?? ''}`
  const draftKey = fileEditor ? `${sharedDraftKey}:${draftInstance}` : sharedDraftKey
  eventDraft(draftKey).editor = fileEditor
  React.useEffect(() => {
    const drafts = api.runtime.getOrCreate('calendar.eventDrafts', () => new Map<string, EventDraft>())
    return () => {
      const snapshot = fileEditor?.getSnapshot()
      if (snapshot && !snapshot.dirty && snapshot.readiness === 'ready') drafts.delete(draftKey)
    }
  }, [draftKey, fileEditor])
  const editorSnapshot = React.useSyncExternalStore(
    fileEditor?.subscribe ?? (() => () => {}),
    fileEditor?.getSnapshot ?? (() => null),
    fileEditor?.getSnapshot ?? (() => null)
  )
  const frozen = Boolean(fileEditor?.locked || (editorSnapshot && editorSnapshot.readiness !== 'ready'))
  // Which sources accept new items. Read once per mount: the tab strip must not
  // reshuffle under the user's cursor if a plugin loads mid-edit.
  const [sources] = React.useState(() => creatableSources())
  const defaultKind = state.kind === 'todo' ? sources[0]?.id ?? 'event' : state.kind ?? 'event'
  // Note dates are read-only and never reach this editor — they only ever land
  // here as `undefined`, falling through to the requested kind. An edit of a
  // contributed item stays with the source that offered it.
  const [kind, setKind] = useEventField<string>(draftKey, 'kind',
    editing?.kind === 'sourced' ? editing.sourceId ?? defaultKind
      : editing?.kind === 'event' ? 'event'
      : defaultKind
  )
  const [title, setTitle] = useEventField(draftKey, 'title', editing?.title ?? (state.sourceFilePath?.endsWith('.ifb') ? 'BUSY' : ''))
  const [date, setDate] = useEventField(draftKey, 'date', editing?.file?.date ?? editing?.event?.date ?? editing?.date ?? state.date)
  const [endDate, setEndDate] = useEventField(draftKey, 'endDate', editing?.endDate ?? '')
  const [start, setStart] = useEventField(draftKey, 'start', editing?.startTime ?? state.startTime ?? (state.sourceFilePath?.endsWith('.ifb') ? '09:00' : ''))
  const [reminderOffsets] = useEventField<number[] | undefined>(draftKey, 'reminderOffsets', editing?.event?.reminderOffsets)
  const [reminderTime] = useEventField(draftKey, 'reminderTime', editing?.event?.reminderTime ?? '')
  const [end, setEnd] = useEventField(draftKey, 'end', editing?.endTime ?? state.endTime ?? (state.sourceFilePath?.endsWith('.ifb') ? '10:00' : ''))
  // Always the group's **id**. The two tabs used to store an id and a name in
  // this one slot, so switching tabs left a value that resolved in neither; the
  // name is derived at submit time, where the contributed-item contract wants it.
  const [groupId, setGroupId] = useEventField(draftKey, 'groupId', () => {
    const stored = editing?.event?.groupId ?? editing?.sourced?.group ?? ''
    return groups.find((g) => g.id === stored)?.id ?? groups.find((g) => !g.local && g.name === stored)?.id ?? ''
  })
  const [location, setLocation] = useEventField<EventLocation | undefined>(draftKey, 'location', editing?.location)
  const [note, setNote] = useEventField(draftKey, 'note', editing?.note ?? '')
  // Everything hanging off an event — a realm file, a web address, the note it
  // links. One block, the way the row reads them.
  const [urls, setUrls] = useEventField<string[]>(draftKey, 'urls', editing?.urls ?? editing?.event?.urls ?? editing?.sourced?.urls ?? [])
  const [attachments, setAttachments] = useEventField<string[]>(draftKey, 'attachments', editing?.attachments ?? editing?.event?.attachments ?? editing?.sourced?.attachments ?? [])
  const [addingAttachment, setAddingAttachment] = useEventField(draftKey, 'addingAttachment', false)
  const [addingUrl, setAddingUrl] = useEventField(draftKey, 'addingUrl', false)
  const [urlDraft, setUrlDraft] = useEventField(draftKey, 'urlDraft', '')
  // Fields only a contributed item carries.
  const [priority, setPriority] = useEventField<SourcePriority>(draftKey, 'priority',
    (editing?.sourced?.priority as SourcePriority | undefined) ?? 'normal'
  )
  const [tags, setTags] = useEventField<string[]>(draftKey, 'tags', editing?.tags ?? editing?.sourced?.tags ?? editing?.event?.tags ?? [])
  const [filePath, setFilePath] = useEventField(draftKey, 'filePath',
    editing?.sourced?.filePath ?? editing?.event?.filePath ?? ''
  )
  const [busy, setBusy] = useEventField(draftKey, 'busy', false)
  const [error, setError] = useEventField(draftKey, 'error', '')

  const [details, setDetails] = useEventField(draftKey, 'details', false)
  const [recurrenceScope, setRecurrenceScope] = useEventField<'occurrence' | 'series'>(draftKey, 'recurrenceScope', 'occurrence')
  const fileBaseline = fileEditor?.baseline

  // Enter adds the link and keeps the field open for the next one; leaving the
  // field adds what was typed and closes it (24 Nov). A bare address gets
  // https://; text that is no link stays in the field, marked, never dropped.
  const [urlInvalid, setUrlInvalid] = React.useState(false)
  const addUrl = (raw: string, keepOpen: boolean): void => {
    const typed = raw.trim()
    if (!typed) {
      setUrlDraft('')
      setUrlInvalid(false)
      if (!keepOpen) setAddingUrl(false)
      return
    }
    const next = normalizeEventUrl(typed) ?? (/^(?:[a-z0-9-]+\.)+[a-z]{2,}(?::\d+)?(?:[/?#]\S*)?$/i.test(typed) ? normalizeEventUrl(`https://${typed}`) : undefined)
    if (!next) {
      setUrlInvalid(true)
      return
    }
    if (!urls.includes(next)) setUrls([...urls, next])
    setUrlDraft('')
    setUrlInvalid(false)
    if (!keepOpen) setAddingUrl(false)
  }

  /** Both times off ⇒ all-day. Turning it on is the only way to clear a time
   *  pair in one gesture; turning it off hands back a sensible default hour. */
  const allDay = !start && !end
  const setAllDay = (next: boolean): void => {
    if (next) {
      setStart('')
      setEnd('')
    } else {
      setStart(state.startTime ?? '09:00')
      setEnd(state.endTime ?? '10:00')
    }
  }

  const [expectedUpdatedAt] = useEventField(draftKey, 'expectedUpdatedAt', editing?.event?.updatedAt)
  const [documentRevision, setDocumentRevision] = useEventField<DocumentRevision | undefined>(draftKey, 'documentRevision', undefined)
  const documentRef = editing?.kind === 'event' && !editing.readOnly
    ? { pluginId: 'calendar', sourceId: 'events', itemId: editing.id }
    : undefined
  React.useEffect(() => {
    if (!documentRef || documentRevision) return
    let active = true
    void api.documents.read(documentRef).then(document => {
      if (!active || closing.current) return
      if (!document) { setError(uiText('calendar.error.missing')); return }
      setDocumentRevision(current => current ?? { expectedRevision: document.revision, realmGeneration: document.realmGeneration })
    }, () => { if (active) setError(uiText('calendar.error.save')) })
    return () => { active = false }
  }, [editing?.id, editing?.kind, editing?.readOnly, documentRevision])
  const cancel = async (validateBeforeEffect?: () => Promise<void>, command = false): Promise<boolean> => {
    if (eventDraft(draftKey).fields.get('busy') || fileEditor?.locked || closing.current) return false
    try {
      await validateBeforeEffect?.()
      if (eventDraft(draftKey).fields.get('busy') || fileEditor?.locked || closing.current) throw Object.assign(new Error('The Calendar draft changed before cancellation.'), { outcome: 'not-applied' })
      closing.current = true
      if (documentRef) await api.documents.drafts.clear(documentRef)
      if (fileEditor && !await fileEditor.discardDraft()) throw new Error(fileEditor.error || uiText('calendar.error.save'))
      eventDraft(draftKey).fields.clear()
      onClose()
      return true
    } catch (reason) {
      closing.current = false
      setError(reason instanceof Error ? reason.message : String(reason))
      if (command) throw reason
      return false
    }
  }
  dismissControl.canDismiss = cancel
  if (closeRef) closeRef.current = () => cancel(undefined, true)
  React.useEffect(() => () => { if (closeRef) closeRef.current = null }, [closeRef])

  const submit = async (validateBeforeEffect?: () => Promise<void>, command = false): Promise<void> => {
    const trimmed = title.trim()
    if (!trimmed || eventDraft(draftKey).fields.get('busy') || frozen || editing?.readOnly) return
    const fileRevision = fileEditor?.getSnapshot().revision
    setBusy(true)
    setError('')
    try {
      const now = new Date().toISOString()
      const day = date || state.date
      // A contributed item references its group by **name** — how `@valley/plugin-sdk/groups`
      // models it, and what `CalendarSourceItem.group` documents. Only a shared group
      // can be handed over: Calendar's own groups mean nothing to another plugin.
      const groupName = groups.find((g) => g.id === groupId && !g.local)?.name
      const shared = {
        location,
        urls: editing?.file ? urls : urls.length > 0 ? urls : undefined,
        attachments: editing?.file ? attachments : attachments.length > 0 ? attachments : undefined,
        filePath: filePath.trim() || undefined,
        note
      }
      const eventExtras = { ...shared, reminderOffsets, reminderTime: reminderTime || undefined, groupId: groupId || undefined, tags }
      const sourcedExtras = { ...shared, group: groupName, tags, priority }
      if (editing) {
        if (editing.file) {
          if (!fileBaseline || !fileEditor) throw new Error(uiText('calendar.error.save'))
          const content = editCalendarFile(fileBaseline.content, editing.file, { title: trimmed, date: day, endDate: endDate || undefined, startTime: start || undefined, endTime: end || undefined, ...shared, tags }, recurrenceScope)
          await fileEditor.save(content, fileRevision!, validateBeforeEffect)
        } else if (editing.kind === 'sourced' && editing.sourceId) {
          if (!await updateSourcedItem(editing.sourceId, editing.id, { title: trimmed, date: day, startTime: start || undefined, endTime: end || undefined, ...sourcedExtras })) throw new Error(uiText('calendar.error.save'))
        } else if (editing.kind === 'event' && editing.event) {
          if (!documentRevision) throw new Error(uiText('calendar.error.save'))
          const current = (await loadEvents()).find((event) => event.id === editing.id)
          if (!current) throw new Error(uiText('calendar.error.missing'))
          if (current.updatedAt !== expectedUpdatedAt) throw new Error(uiText('calendar.error.changed'))
          const saved = await updateEvent(editing.id, {
            ...current,
            allDay: !start && !end,
            title: trimmed,
            date: day,
            endDate: endDate || undefined,
            startTime: start || undefined,
            endTime: end || undefined,
            ...eventExtras,
            updatedAt: now
          }, expectedUpdatedAt, documentRevision)
          if (!saved) throw new Error(uiText('calendar.error.save'))
        }
      } else if (state.sourceFilePath) {
        if (!fileBaseline || !fileEditor) throw new Error(uiText('calendar.error.save'))
        const content = appendCalendarFile(fileBaseline.content, state.sourceFilePath, { title: trimmed, date: day, endDate: endDate || undefined, startTime: start || undefined, endTime: end || undefined, ...shared })
        await fileEditor.save(content, fileRevision!, validateBeforeEffect)
      } else if (kind === 'event') {
        const saved = await appendEvent(
          newEvent(trimmed, day, {
            endDate: endDate || undefined,
            startTime: start || undefined,
            endTime: end || undefined,
            ...eventExtras
          })
        )
        if (!saved) throw new Error(uiText('calendar.error.save'))
      } else {
        const saved = await createSourcedItem(kind, day, {
          title: trimmed,
          startTime: start || undefined,
          endTime: end || undefined,
          ...sourcedExtras,
          completed: false
        })
        if (!saved) throw new Error(uiText('calendar.error.save'))
      }
      closing.current = true
      if (documentRef) await api.documents.drafts.clear(documentRef)
      eventDraft(draftKey).fields.clear()
      onAdded()
      onClose()
    } catch (reason) {
      closing.current = false
      setError(reason instanceof Error ? reason.message : String(reason))
      if (command) throw reason
    } finally {
      if (!closing.current) setBusy(false)
    }
  }

  const refuseForm = (): void => {
    if (!fileEditor || closing.current || busy || frozen || editing?.readOnly) throw Object.assign(new Error('The exact Calendar file draft is unavailable.'), { outcome: 'not-applied' })
  }
  const formSnapshot = (): CalendarFileFormState => {
    const fields = eventDraft(draftKey).fields
    const value = <T,>(key: string, fallback: T): T => fields.has(key) ? fields.get(key) as T : fallback
    const rawStart = value('start', start), rawEnd = value('end', end)
    return { title: value('title', title), date: value('date', date), endDate: value('endDate', endDate), start: rawStart, end: rawEnd, allDay: !rawStart && !rawEnd, location: value('location', location) ?? null, tags: value('tags', tags), note: value('note', note), urls: value('urls', urls), attachments: value('attachments', attachments), filePath: value('filePath', filePath), details: value('details', details), recurrenceScope: value('recurrenceScope', recurrenceScope), busy: value('busy', busy), frozen: Boolean(fileEditor?.locked || fileEditor?.getSnapshot().readiness !== 'ready'), readOnly: editing?.readOnly ?? false, isNew: !editing }
  }
  useCalendarFileActions(fileEditor ? mountedView : undefined, 'form', {
    snapshot: formSnapshot,
    actions: {
      'form-patch': action => {
        if (action.type !== 'form-patch') return
        refuseForm()
        const patch = action.patch
        if ((editing?.file?.availability || state.sourceFilePath?.endsWith('.ifb')) && (patch.title !== undefined || patch.allDay !== undefined)) throw Object.assign(new Error('Availability title and all-day controls are read-only.'), { outcome: 'not-applied' })
        if (patch.recurrenceScope !== undefined && !editing?.file?.recurring) throw Object.assign(new Error('Recurrence scope requires an existing recurring Calendar entry.'), { outcome: 'not-applied' })
        if (patch.allDay !== undefined && (patch.start !== undefined || patch.end !== undefined)) throw Object.assign(new Error('Set all-day or explicit times in separate draft patches.'), { outcome: 'not-applied' })
        if (patch.title !== undefined) setTitle(patch.title)
        if (patch.date !== undefined) setDate(patch.date)
        if (patch.endDate !== undefined) setEndDate(patch.endDate)
        if (patch.start !== undefined) setStart(patch.start)
        if (patch.end !== undefined) setEnd(patch.end)
        if (patch.allDay !== undefined) setAllDay(patch.allDay)
        if (patch.location !== undefined) setLocation(patch.location ?? undefined)
        if (patch.tags !== undefined) setTags(patch.tags)
        if (patch.note !== undefined) setNote(patch.note)
        if (patch.filePath !== undefined) setFilePath(patch.filePath)
        if (patch.details !== undefined) setDetails(patch.details)
        if (patch.recurrenceScope !== undefined) setRecurrenceScope(patch.recurrenceScope)
      },
      'url-add': action => { if (action.type === 'url-add') { refuseForm(); if (!normalizeEventUrl(action.value)) throw Object.assign(new Error('The Calendar URL is invalid.'), { outcome: 'not-applied' }); addUrl(action.value, false) } },
      'url-remove': action => { if (action.type === 'url-remove') { refuseForm(); if (!urls.includes(action.value)) throw Object.assign(new Error('This exact Calendar URL is missing.'), { outcome: 'not-applied' }); setUrls(urls.filter(value => value !== action.value)) } },
      'attachment-add': action => { if (action.type === 'attachment-add') { refuseForm(); if (!action.value || action.value.startsWith('/') || action.value.split('/').some(part => part === '..')) throw Object.assign(new Error('Expected a realm-relative attachment path.'), { outcome: 'not-applied' }); if (!attachments.includes(action.value)) setAttachments([...attachments, action.value]) } },
      'attachment-remove': action => { if (action.type === 'attachment-remove') { refuseForm(); if (!attachments.includes(action.value)) throw Object.assign(new Error('This exact Calendar attachment is missing.'), { outcome: 'not-applied' }); setAttachments(attachments.filter(value => value !== action.value)) } },
      'url-open': async (action, context) => { if (action.type === 'url-open') { refuseForm(); if (!urls.includes(action.value)) throw Object.assign(new Error('This exact Calendar URL is missing.'), { outcome: 'not-applied' }); const path = parseAppOpenUrl(action.value); await context.validate(); if (path) await api.workspace.openFile(path); else await api.files.openExternalUrl(action.value) } },
      'attachment-open': async (action, context) => { if (action.type === 'attachment-open') { refuseForm(); if (!attachments.includes(action.value)) throw Object.assign(new Error('This exact Calendar attachment is missing.'), { outcome: 'not-applied' }); await context.validate(); await api.workspace.openFile(action.value) } },
      cancel: async (_action, context) => { refuseForm(); if (!await cancel(() => context.validate(), true)) throw Object.assign(new Error('The Calendar draft could not be cancelled.'), { outcome: 'not-applied' }) },
      save: async (_action, context) => { refuseForm(); if (!title.trim()) throw Object.assign(new Error('The Calendar draft title is empty.'), { outcome: 'not-applied' }); await submit(() => context.validate(), true) }
    },
    targets: {
      'url-open': action => { const path = action.type === 'url-open' ? parseAppOpenUrl(action.value) : null; return path ? [{ kind: 'file', path, fileOperation: 'read' }] : [] },
      'attachment-open': action => action.type === 'attachment-open' ? [{ kind: 'file', path: action.value, fileOperation: 'read' }] : []
    }
  })

  const isEvent = kind === 'event'
  const pickableGroups = isEvent ? groups : groups.filter((g) => !g.local)
  // The host's styled controls — never a raw `<select>` or `<input type="date">`,
  // whose popups Chromium hands to the OS unthemed.
  const { DateField, TimeField, Segmented, Toggle } = api.ui.settings

  return (
    <api.ui.ScrollPanel
      className="calendar-quickadd"
      maxHeight={620}
      header={!editing && !state.sourceFilePath && <div className="calendar-quickadd-head">
            <Segmented
              value={kind}
              onChange={setKind}
              ariaLabel={uiText('calendar.quickadd.kind')}
              options={[
                { value: 'event', label: uiText('auto.ad8919ace091') },
                ...sources.map((source) => ({ value: source.id, label: source.label }))
              ]}
            />
        </div>}
      footer={<div className="calendar-quickadd-footer">
        <button className="calendar-quickadd-cancel" type="button" disabled={busy || !!fileEditor?.locked} onClick={() => void cancel()}>{uiText('auto.77dfd2135f4d')}</button>
        {!editing?.readOnly && <button className="calendar-quickadd-save" type="button" onClick={() => void submit()} disabled={!title.trim() || busy || frozen || (!!documentRef && !documentRevision) || (!!(editing?.file || state.sourceFilePath) && !fileBaseline)}>
          {editing ? uiText('auto.efc007a393f6') : uiText('auto.61cc55aa0453')}
        </button>}

      </div>}
    >
      <div className="calendar-quickadd-body"
        onBeforeInputCapture={event => { if (frozen) { event.preventDefault(); event.stopPropagation() } }}
        onPointerDownCapture={event => { if (frozen) { event.preventDefault(); event.stopPropagation() } }}
        onKeyDownCapture={event => { if (frozen) { event.preventDefault(); event.stopPropagation() } }}
        onKeyDown={event => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      void cancel()
    }}>
          <fieldset disabled={!!editing?.readOnly || frozen} style={{ display: 'contents' }}>
          <input
            data-modal-initial-focus="true"
            autoFocus
            aria-label={uiText('auto.768e0c1c6957')}
            className="calendar-quickadd-title"
            value={title}
            readOnly={!!editing?.file?.availability}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') void submit() }}
            placeholder={isEvent ? uiText('auto.0cd372226ee9') : uiText('auto.33a5a701e541')}
          />

          {(editing?.file?.timeZone || state.sourceFilePath?.toLowerCase().endsWith('.ifb')) && <div className="calendar-quickadd-section-label">{editing?.file?.timeZone === 'floating' ? uiText('calendar.time.floating') : editing?.file?.timeZone ?? 'UTC'}</div>}
          <div className="calendar-quickadd-schedule">
            <div className="calendar-quickadd-allday">
              <span>{uiText('calendar.quickadd.allDay')}</span>
              <Toggle checked={allDay} onChange={setAllDay} disabled={!!editing?.file?.availability || state.sourceFilePath?.toLowerCase().endsWith('.ifb')} label={uiText('calendar.quickadd.allDay')} />
            </div>
            <div className="calendar-quickadd-schedule-row" data-all-day={allDay}>
              <span>{uiText('calendar.quickadd.starts')}</span>
              <div className="calendar-quickadd-control">
                <DateField
                  picker="wheel"
                  value={date}
                  onChange={(next) => {
                    setDate(next)
                    if (endDate && next && next > endDate) setEndDate('')
                  }}
                  clearable={false}
                  ariaLabel={isEvent ? uiText('calendar.quickadd.startDate') : uiText('calendar.quickadd.dueDate')}
                />
              </div>
              {!allDay && <div className="calendar-quickadd-control">
                <TimeField picker="wheel" value={start} onChange={setStart} ariaLabel={uiText('auto.88d8206d586a')} />
              </div>}
            </div>
            <div className="calendar-quickadd-schedule-row" data-all-day={allDay}>
              <span>{uiText('calendar.quickadd.ends')}</span>
              <div className="calendar-quickadd-control">
                {isEvent ? <DateField picker="wheel" value={endDate || date} onChange={value => setEndDate(value === date ? '' : value)} min={date}
                  clearable={false} ariaLabel={uiText('calendar.quickadd.endDate')} />
                  : <DateField picker="wheel" value={date} onChange={setDate} clearable={false} ariaLabel={uiText('calendar.quickadd.dueDate')} />}
              </div>
              {!allDay && <div className="calendar-quickadd-control">
                <TimeField picker="wheel" value={end} onChange={setEnd} ariaLabel={uiText('auto.cd7800da7f4f')} />
              </div>}
            </div>
          </div>

          <div className="calendar-quickadd-section">
            {pickableGroups.length > 0 && !editing?.file && !state.sourceFilePath && (
              <Row glyph={<Tags />}>
                <GroupPicker
                  value={groupId}
                  groups={pickableGroups}
                  disabled={!!editing?.readOnly || frozen}
                  onChange={setGroupId}
                />
              </Row>
            )}
            <Row glyph={<MapPin />}>
              <LocationField value={location} onChange={setLocation} disabled={!!editing?.readOnly || frozen} />
            </Row>
          </div>

          {editing?.file?.recurring && <Segmented ariaLabel={uiText('calendar.recurrence.series')} value={recurrenceScope} onChange={value => setRecurrenceScope(value as 'occurrence' | 'series')} options={[
            { value: 'occurrence', label: uiText('calendar.recurrence.occurrence') }, { value: 'series', label: uiText('calendar.recurrence.series') }
          ]} />}
          <button className="calendar-quickadd-add" type="button" aria-expanded={details} onClick={() => setDetails(!details)}>{uiText('calendar.quickadd.details')}</button>
          <div hidden={!details}>
          <div className="calendar-quickadd-section">
            <Row glyph={<FileText />}>
              {filePath ? (
                <AttachmentCard relPath={filePath} onRemove={() => setFilePath('')} />
              ) : (
                <FileSearchField
                  placeholder={uiText('auto.e7de9576dc00')}
                  ariaLabel={uiText('auto.8410192cbb1f')}
                  onPick={setFilePath}
                />
              )}
            </Row>
            <Row glyph={<Hash />}>
              <api.ui.TagInput value={tags} onChange={setTags} readOnly={!!editing?.readOnly} />
            </Row>
            {/* Only a contributed item has a priority; `EventRecord` has no such
                field, so the row is left out rather than shown and dropped. */}
            {!isEvent && (
              <Row glyph={<Flag />}>
                <Segmented
                  value={priority}
                  onChange={(v) => setPriority(v as SourcePriority)}
                  ariaLabel={uiText('calendar.quickadd.priority')}
                  options={SOURCE_PRIORITIES.map((p) => ({
                    value: p,
                    label: uiText(PRIORITY_LABEL_KEYS[p])
                  }))}
                />
              </Row>
            )}
          </div>

          {/* One block for everything else hanging off the item — a realm file
              and a web address are the same thing to the person reading the
              chip, so the links sit with the files. */}
          <Section title={uiText('calendar.attachments')}>
            {attachments.map((relPath) => (
              <AttachmentCard
                key={relPath}
                relPath={relPath}
                onRemove={() => setAttachments(attachments.filter((p) => p !== relPath))}
              />
            ))}
            {urls.map((url) => (
              <div className="calendar-quickadd-url-row" key={url}>
                <button
                  className="calendar-quickadd-url"
                  type="button"
                  onClick={(event) => {
                    const relPath = parseAppOpenUrl(url)
                    if (relPath) api.workspace.openFile(relPath, undefined, { newTab: api.ui.hasModKey(event) })
                    else void api.files.openExternalUrl(url)
                  }}
                >{url}</button>
                <button
                  className="calendar-field-btn"
                  type="button"
                  title={uiText('calendar.removeUrl')}
                  aria-label={uiText('calendar.removeUrlOf', { p0: url })}
                  onClick={() => setUrls(urls.filter((u) => u !== url))}
                >
                  <X />
                </button>
              </div>
            ))}
            {addingAttachment ? (
              <FileSearchField
                autoFocus
                exclude={attachments}
                placeholder={uiText('calendar.attachmentPlaceholder')}
                ariaLabel={uiText('calendar.attachmentPath')}
                onPick={(path) => { if (!attachments.includes(path)) setAttachments([...attachments, path]) }}
                onCancel={() => setAddingAttachment(false)}
              />
            ) : null}
            {addingUrl ? (
              <div className="calendar-location-row">
                <input
                  className="calendar-location-input"
                  value={urlDraft}
                  autoFocus
                  placeholder={uiText('calendar.urlPlaceholder')}
                  aria-label={uiText('calendar.url')}
                  aria-invalid={urlInvalid || undefined}
                  onChange={(e) => { setUrlDraft(e.target.value); setUrlInvalid(false) }}
                  onBlur={(e) => addUrl(e.target.value, false)}
                  onKeyDown={(e) => {
                    if (e.nativeEvent.isComposing) return
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      e.stopPropagation()
                      addUrl(e.currentTarget.value, true)
                    } else if (e.key === 'Escape') {
                      e.preventDefault()
                      e.stopPropagation()
                      setUrlDraft('')
                      setUrlInvalid(false)
                      setAddingUrl(false)
                    }
                  }}
                />
                <button
                  className="calendar-field-btn"
                  type="button"
                  title={uiText('calendar.addUrl')}
                  aria-label={uiText('calendar.addUrl')}
                  disabled={!urlDraft.trim()}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => addUrl(urlDraft, true)}
                >
                  <Plus />
                </button>
                <button
                  className="calendar-field-btn"
                  type="button"
                  title={uiText('calendar.editor.close')}
                  aria-label={uiText('calendar.editor.close')}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => { setUrlDraft(''); setUrlInvalid(false); setAddingUrl(false) }}
                >
                  <X />
                </button>
              </div>
            ) : null}
            <div className="calendar-quickadd-adders">
              {!addingAttachment && (
                <button className="calendar-quickadd-add" type="button" onClick={() => setAddingAttachment(true)}>
                  <Plus /> {uiText('calendar.addAttachment')}
                </button>
              )}
              {!addingUrl && (
                <button className="calendar-quickadd-add" type="button" onClick={() => setAddingUrl(true)}>
                  <Link /> {uiText('calendar.addUrl')}
                </button>
              )}
            </div>
          </Section>
          <textarea
            className="calendar-quickadd-note"
            aria-label={uiText('auto.2c924e308820')}
            value={note}
            onChange={event => setNote(event.target.value)}
            onKeyDown={event => {
              if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                event.preventDefault()
                void submit()
              }
            }}
            placeholder={uiText('auto.1a29d1bf66f5')}
            rows={4}
            readOnly={!!editing?.readOnly}
          />
          </div>
          </fieldset>
        {(error || fileEditor?.error) && <div role="alert">{error || fileEditor?.error}</div>}
      </div>
    </api.ui.ScrollPanel>
  )
}
