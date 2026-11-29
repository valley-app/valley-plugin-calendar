import * as React from 'react'
import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { createMockValleyApi } from './harness'
import { initRuntime } from '../src/runtime'
import { HOUR_PX, WeekGrid } from '../src/WeekGrid'
import type { CalItem } from '../src/items'

// Seven 100px columns beside the 48px hour gutter.
const COL = 100
const days = Array.from({ length: 7 }, (_, index) => new Date(2026, 5, 8 + index))

const single: CalItem = { kind: 'event', id: 'e1', title: 'Seminar', date: '2026-06-09', startTime: '10:00', endTime: '11:00' }
const span = (date: string): CalItem => ({ kind: 'sourced', id: 's1', sourceId: 'todo', sourceOwner: 'todo', title: 'Kreisprozesse', date, spanStart: '2026-06-08', endDate: '2026-06-10', startTime: '09:00', endTime: '12:00' })
const allDay: CalItem = { kind: 'sourced', id: 'a1', sourceId: 'todo', sourceOwner: 'todo', title: 'Kolloquium', date: '2026-06-08' }
const fixed: CalItem = { kind: 'event', id: 'r1', title: 'Remote', date: '2026-06-11', startTime: '14:00', endTime: '15:00', readOnly: true }

const originalPointerEvent = window.PointerEvent
const clientWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth')

beforeAll(() => {
  window.PointerEvent = MouseEvent as typeof PointerEvent
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 48 + 7 * COL })
  globalThis.ResizeObserver = class {
    constructor(private readonly cb: ResizeObserverCallback) {}
    observe(): void { this.cb([], this as unknown as ResizeObserver) }
    unobserve(): void {}
    disconnect(): void {}
  } as unknown as typeof ResizeObserver
})

afterAll(() => {
  window.PointerEvent = originalPointerEvent
  if (clientWidth) Object.defineProperty(HTMLElement.prototype, 'clientWidth', clientWidth)
  // @ts-expect-error restore optional browser API mock
  delete globalThis.ResizeObserver
})

afterEach(() => cleanup())

function mount(items: CalItem[]) {
  initRuntime(createMockValleyApi({ manifest: { id: 'calendar' } }).api)
  const onCommit = vi.fn()
  const view = render(
    <WeekGrid days={days} items={items} dayStartHour={0} dayEndHour={24} colorFor={() => 'palette:blue'} selectedItemKey={null}
      onSelectItem={vi.fn()} onEditItem={vi.fn()} onCommit={onCommit} onCreate={vi.fn()} revealTarget={null} />
  )
  const block = (id: string, date: string) => view.container.querySelector<HTMLElement>(`.calendar-weekgrid-col:nth-of-type(${days.findIndex((d) => d.getDate() === Number(date.slice(8))) + 2}) .calendar-weekgrid-block[data-calendar-item-id="${id}"]`)!
  const drag = (target: Element, dx: number, dy: number) => {
    fireEvent.pointerDown(target, { clientX: 300, clientY: 300, pointerId: 1, button: 0 })
    fireEvent.pointerMove(target, { clientX: 300 + dx, clientY: 300 + dy, pointerId: 1 })
    fireEvent.pointerUp(target, { clientX: 300 + dx, clientY: 300 + dy, pointerId: 1 })
  }
  return { ...view, onCommit, block, drag }
}

const top = (block: Element) => block.querySelector('.calendar-weekgrid-resize--start')
const bottom = (block: Element) => block.querySelector('.calendar-weekgrid-resize:not(.calendar-weekgrid-resize--start)')

describe('week grid move and resize (28 Nov)', () => {
  it('resizes a block from its bottom and its top edge, and moves it', () => {
    const grid = mount([single])
    const block = grid.block('e1', '2026-06-09')
    grid.drag(bottom(block)!, 0, HOUR_PX)
    expect(grid.onCommit).toHaveBeenLastCalledWith(single, '2026-06-09', '10:00', '12:00')
    grid.drag(top(block)!, 0, -HOUR_PX / 2)
    expect(grid.onCommit).toHaveBeenLastCalledWith(single, '2026-06-09', '09:30', '11:00')
    grid.drag(block, COL, HOUR_PX)
    expect(grid.onCommit).toHaveBeenLastCalledWith(single, '2026-06-10', '11:00', '12:00')
  })

  it('resizes a span from its first day top and its last day bottom, and moves it by whole days', () => {
    const pieces = ['2026-06-08', '2026-06-09', '2026-06-10'].map(span)
    const grid = mount(pieces)
    const [first, middle, last] = pieces.map((piece) => grid.block('s1', piece.date))
    expect(top(first)).not.toBeNull()
    expect(bottom(first)).toBeNull()
    expect(top(middle)).toBeNull()
    expect(bottom(middle)).toBeNull()
    expect(top(last)).toBeNull()
    expect(bottom(last)).not.toBeNull()

    grid.drag(bottom(last)!, 0, HOUR_PX)
    expect(grid.onCommit).toHaveBeenLastCalledWith(pieces[2], '2026-06-10', '09:00', '13:00')
    grid.drag(top(first)!, 0, -HOUR_PX)
    expect(grid.onCommit).toHaveBeenLastCalledWith(pieces[0], '2026-06-08', '08:00', '12:00')
    // Dragged by its middle day one column on: the grabbed day moves, both ends follow in persistItemMove.
    grid.drag(middle, COL, HOUR_PX)
    expect(grid.onCommit).toHaveBeenLastCalledWith(pieces[1], '2026-06-10', '09:00', '12:00')
  })

  it('moves an all-day chip to another day', () => {
    const grid = mount([allDay])
    const chip = grid.container.querySelector('.calendar-weekgrid-alldaycol .calendar-chip')!
    fireEvent.pointerDown(chip, { clientX: 100, clientY: 10, pointerId: 1, button: 0 })
    fireEvent.pointerMove(chip, { clientX: 100 + 2 * COL, clientY: 10, pointerId: 1 })
    expect(chip).toHaveClass('dragging')
    fireEvent.pointerUp(chip, { clientX: 100 + 2 * COL, clientY: 10, pointerId: 1 })
    expect(grid.onCommit).toHaveBeenLastCalledWith(allDay, '2026-06-10', '', '')
  })

  it('puts an entry with one date, with or without a time, in the all-day row and keeps its time when dragged (29 Nov)', () => {
    const deadline: CalItem = { kind: 'sourced', id: 'h1', sourceId: 'todo', sourceOwner: 'todo', title: 'Ideale Gase', date: '2026-06-12', startTime: '12:15' }
    const morning: CalItem = { kind: 'event', id: 'm1', title: 'Breakfast', date: '2026-06-12', startTime: '08:00' }
    const openSpan = (date: string): CalItem => ({ kind: 'sourced', id: 'o1', sourceId: 'todo', sourceOwner: 'todo', title: 'Window', date, spanStart: '2026-06-08', endDate: '2026-06-09', startTime: '09:00' })
    const grid = mount([deadline, allDay, morning, openSpan('2026-06-08'), openSpan('2026-06-09')])
    expect(grid.container.querySelector('.calendar-weekgrid-block')).toBeNull()
    const column = (n: number) => grid.container.querySelectorAll('.calendar-weekgrid-alldaycol')[n]
    // Untimed first, then by time; the chip names its time.
    expect([...column(4).querySelectorAll('.calendar-chip')].map((chip) => chip.textContent)).toEqual(['08:00Breakfast', '12:15Ideale Gase'])
    // A span without an end time names its start on its first day only.
    expect(column(0).textContent).toContain('09:00Window')
    expect(column(1).textContent).toContain('Window')
    expect(column(1).textContent).not.toContain('09:00')
    const chip = [...column(4).querySelectorAll('.calendar-chip')][1]
    fireEvent.pointerDown(chip, { clientX: 500, clientY: 10, pointerId: 1, button: 0 })
    fireEvent.pointerMove(chip, { clientX: 500 - COL, clientY: 10, pointerId: 1 })
    fireEvent.pointerUp(chip, { clientX: 500 - COL, clientY: 10, pointerId: 1 })
    expect(grid.onCommit).toHaveBeenLastCalledWith(deadline, '2026-06-11', '12:15', '')
  })

  it('starts nothing on a right-click', () => {
    const grid = mount([single])
    const block = grid.block('e1', '2026-06-09')
    fireEvent.pointerDown(block, { clientX: 300, clientY: 300, pointerId: 1, button: 2 })
    fireEvent.pointerMove(block, { clientX: 300 + COL, clientY: 300, pointerId: 1 })
    fireEvent.pointerUp(block, { clientX: 300 + COL, clientY: 300, pointerId: 1, button: 2 })
    const column = grid.container.querySelector('.calendar-weekgrid-col')!
    fireEvent.pointerDown(column, { clientX: 60, clientY: 300, pointerId: 2, button: 2 })
    expect(grid.container.querySelector('.calendar-weekgrid-block--create')).toBeNull()
    fireEvent.pointerUp(column, { clientX: 60, clientY: 300, pointerId: 2, button: 2 })
    expect(grid.onCommit).not.toHaveBeenCalled()
  })

  it('leaves read-only entries where they are', () => {
    const grid = mount([fixed, { ...allDay, readOnly: true }])
    const block = grid.block('r1', '2026-06-11')
    expect(top(block)).toBeNull()
    expect(bottom(block)).toBeNull()
    grid.drag(block, COL, 0)
    const chip = grid.container.querySelector('.calendar-weekgrid-alldaycol .calendar-chip')!
    grid.drag(chip, COL, 0)
    expect(grid.onCommit).not.toHaveBeenCalled()
  })
})

describe('menus of items another plugin lists through To-Do (28 Nov)', () => {
  it('draws the provider glyph on "Open in <plugin>" and offers no Delete without an Edit entry', async () => {
    const { CALENDAR_ITEM_SOURCE_V2 } = await import('@valley/plugin-sdk')
    const { calendarItemMenuItems, canDeleteItem, sourcedToItem } = await import('../src/items')
    const { listSourcedItems } = await import('../src/itemSources')
    const mock = createMockValleyApi({ manifest: { id: 'calendar' } })
    initRuntime(mock.api)
    const icon = `data:image/svg+xml;charset=utf-8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M0 0h24v24H0z"/></svg>')}`
    mock.provideInterop(CALENDAR_ITEM_SOURCE_V2, {
      list: async () => ({ items: [{ id: 'ext:quiz:w1', title: 'Week 1', date: '2026-06-09', startTime: '12:15', editableTimes: 'start' }, { id: 't1', title: 'Task', date: '2026-06-09' }], revision: '1' }),
      update: async () => true,
      remove: async () => true,
      open: async () => {},
      actions: async (id: string) => id.startsWith('ext:') ? [{ id: 'open-source', label: 'Open in Cortex', icon: icon as 'open' }] : [{ id: 'edit', label: 'Edit', icon: 'edit' as const }],
      runAction: async () => true
    }, 'todo')
    const [foreign, own] = (await listSourcedItems(true, '2026-06-01', '2026-06-30')).map(sourcedToItem)
    expect(foreign.editableTimes).toBe('start')
    expect(own.editableTimes).toBeUndefined()
    const foreignMenu = await calendarItemMenuItems(foreign, vi.fn())
    expect(foreignMenu.map((entry) => 'label' in entry ? entry.label : '')).toEqual(['Open in Calendar', 'Open in todo', 'Open in Cortex'])
    const cortex = foreignMenu.find((entry) => 'label' in entry && entry.label === 'Open in Cortex')!
    const { container } = render(<>{'icon' in cortex ? cortex.icon : null}</>)
    expect(container.querySelector('.calendar-chip-mask')).not.toBeNull()
    expect(canDeleteItem(foreign, foreignMenu)).toBe(false)
    expect(canDeleteItem(own, await calendarItemMenuItems(own, vi.fn()))).toBe(true)
  })
})
