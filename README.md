<p align="center">
  <img src="gallery/icon.svg" width="80" height="80" alt="">
</p>

<h1 align="center">Calendar</h1>

<p align="center">
  Plan your days with events, dated notes and tasks in one place: a full month, week and year view beside a live agenda, and a compact calendar that follows you in the sidebar.
</p>

<p align="center">
  <a href="https://github.com/valley-app"><img src="https://img.shields.io/badge/Valley-core%20plugin-4163e4" alt="Valley core plugin"></a>
  <a href="manifest.json"><img src="https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fvalley-app%2Fvalley-plugin-calendar%2Fmain%2Fmanifest.json&query=%24.version&label=version&color=4163e4" alt="Version"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/valley-app/valley-plugin-calendar?color=4163e4" alt="License"></a>
</p>

<p align="center">
  <a href="https://github.com/valley-app"><img src="https://github.com/valley-app.png?size=56" width="28" height="28" alt="" align="center"></a>&nbsp;
  A plugin for <a href="https://github.com/valley-app">Valley</a> by <a href="https://github.com/valley-app">valley</a>
</p>

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="gallery/dark/month.png">
  <img src="gallery/light/month.png" alt="Month view beside the agenda, with grouped events, note dates and deadlines">
</picture>

## Month, week and year

Switch between **Week**, **Month** and **Year** with one click. The **Agenda** in the left sidebar lists every dated entry by day, with search, a **Groups** filter and tasks you can tick off right there.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="gallery/dark/week.png">
  <img src="gallery/light/week.png" alt="Week view with timed events, all-day items and the current time">
</picture>

The week view shows timed events on an hourly grid, with all-day items and tasks above it and a line for the current time. Drag across empty hours to add an event, drag a block to move it, or drag its top or bottom edge to change its times.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="gallery/dark/editor.png">
  <img src="gallery/light/editor.png" alt="Editing an event with its group, place and time">
</picture>

Double-click an event to change its time, group or place in a small editor right on the grid. Groups and subgroups give every entry its colour, and the Agenda can show one group at a time. For a sortable list instead of the grid, turn on **Table view** in the page's ⋯ menu.

## Always in reach

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="gallery/dark/sidebar.png">
  <img src="gallery/light/sidebar.png" alt="Compact calendar in the right sidebar next to a dated meeting note">
</picture>

Open Calendar in the right sidebar to keep a compact month and the day's agenda next to whatever you are writing. The main calendar and the sidebar keep their own view, so changing one never resets the other.

Reminders arrive as notifications with **Open** and **Snooze**. By default you get one 10 minutes before every event that has a start time, and each event can set its own.

## Your files, your dates

- **Calendar files.** `.ics`, `.ifb` and `.vcs` files in your **Calendar files folder** appear on the calendar and open in an editable view, with recurrence, exceptions and time zones kept intact.
- **Note dates.** Notes with a date property, such as project deadlines or meeting notes, appear on their day. You choose which folders and properties count under Settings → Calendar → **Note dates**.
- **Daily notes.** Notes named `YYYY-MM-DD.md` in your **Daily notes folder** show on their day; **Open / create daily note** creates one only when that day has none.
- **From other plugins.** To-Do tasks and Contacts birthdays show up automatically, each with its own icon. Turn a plugin's items on or off under Settings → Calendar → **Plugins**.
- **Local by design.** Everything stays in your realm, and Calendar does not sign in to accounts or sync remote calendars. Its only network request loads map tiles from `tile.openstreetmap.org` for the map under an entry's place; searching for a place uses the Map plugin when it is on.

## Settings

Settings → Calendar:

| Setting | What it does | Default |
| --- | --- | --- |
| **Default reminder** | **Off** sends no reminders; **Custom** reminds you before every event with a start time, unless the event sets its own. | **Custom** |
| **Time before (hh:mm)** | How long before the start the reminder arrives, at most `168:00`. | `00:10` |
| **Open items in** | Where a click on an item from another plugin goes: **Owning plugin** or **Calendar Agenda**. | **Owning plugin** |
| **Day start hour** | First hour shown in the week grid; earlier hours scroll above it. | 7 |
| **Day end hour** | Last hour shown in the week grid; later hours scroll below it. | 22 |
| **Note dates** | Puts dates from note properties on the calendar; the pencil opens the **Note dates** page with your sources. | On |
| **Daily notes folder** | Where daily notes are found and created. | `plugins/calendar/dailynotes` |
| **Calendar files folder** | Where `.ics`, `.ifb` and `.vcs` files are read for the calendar. | `plugins/calendar` |
| **Calendar groups** | Groups and subgroups only Calendar uses, beside the shared groups, each with a name and colour. | none |

## Commands

| Command | Shortcut | What it does |
| --- | --- | --- |
| **Open Calendar page** | — | Shows the open Calendar tab, or opens the page in a new tab. |
| **Calendar: Go to today** | — | Moves every Calendar surface to today. Also in the menu bar under **Plugins → Calendar → Go to Today**. |

## Calendar in a note

````markdown
```calendar
view-mode: week
range: next-7
filter-tag: #focus
limit: 10
```
````

A `calendar` block lists the events of a time window inside a note: `range` is `today`, `this-week`, `next-7` or `next-30` (or set `start-date` and `end-date`), `view-mode: week` groups the rows by day, and a click on a row opens it in Calendar.

## Troubleshooting

- **A note date source reads "none has a usable" date.** Notes match the source, but their date property is empty or in another format: open the source under Settings → Calendar → **Note dates** and set **Format** to match your notes.
- **"This event changed elsewhere."** The event or its calendar file changed after you opened the editor. Your draft is kept; **Cancel** loads the latest version, then edit again.

---

## About this repository

Event and todo planner: left-sidebar agenda, right-sidebar compact calendar, and a full workspace page with month/week/year grids beside a live agenda column.

This repository owns the plugin’s interface, behavior, dependencies, schemas, tests, translations, and compiled releases. It uses Valley manifest API 5 and the injected SDK 8.10.

Valley ships this core plugin as a verified release artifact in its application resources and copies that exact package into the realm's `.valley/plugins/packages/core/calendar/` when the realm opens, replacing the copy whenever the bundled release differs; never edit that copy by hand. Core and external installations run with the same sandbox, permissions, and SDK/IPC contract. Ordinary realm documents and saved plugin data (`.valley/plugins/data/calendar/`) keep their existing locations.

## Installation

Calendar is a core plugin: it ships with Valley and is on in every realm. You can turn it off under Settings → **Plugins**, but not remove it.

## Package

- `manifest.json`: readable English identity, version, and paired `author` / `authorUrl` arrays.
- `config.json`: runtime entry points, permissions, contributions, and storage declarations.
- `src/`: plugin interface and background engine.
- `locales/`: English, German, Spanish, French, and Simplified Chinese catalogs.
- `tests/`: package-owned checks using the portable SDK testkit.
- `runtime/`: compiled installation artifact, including the package’s locale catalogs.
- `vendor/`: pinned SDK, testkit, and build-tool archives for independent development.

The package’s `manifest.name` and `manifest.description` catalog entries translate its identity, including while disabled. Missing translations fall back to this package’s English catalog. A plugin never falls back to Valley’s catalog or another plugin’s catalog.

## Development and releases

Use Node 24.19.0 and npm 11.17.0. From this repository, run:

```sh
npm ci
npm run check
```

The check validates types and package boundaries, runs the package tests, and rebuilds `runtime/`. It requires no Valley source checkout. Keep the rebuilt runtime, locale files, dependency lock, and vendored tools with each release. Increment the package and manifest versions together.

Valley release maintainers explicitly import the compiled artifact into the application’s `plugins.lock.json`; building Valley does not build or read this repository. All privileged work uses declared SDK capabilities, authenticated IPC, and explicit grants. Disabling or unloading the plugin releases its subscriptions and resources.

Version 3.1 shares identical in-flight event ranges and contributed-item reads across surfaces. Note-date sources load every page, and definition edits batch changed rows atomically without deleting retained definitions. A removal exceeding the host’s 1,000-operation limit reports an error before writing.

Shared groups are edited here and in To-Do using one shared realm registry. Calendar groups (Settings → Calendar → **Calendar groups**, saved as `localGroups` in Calendar's settings) exist only in Calendar and are edited like the shared list (name, colour, usage count, removal only once no event uses it): an event stores one by its `local-…` id in `groupId`. A Calendar group never sits under a shared group. Contributed items reference groups by name and resolve against the shared groups only. Calendar displays local events, note dates, and plugin-contributed items; it does not connect to accounts or synchronize remote calendars. Task completion changes in place without navigating or resetting the current view.

## Calendar documents and daily notes

Calendar indexes `.ics`, `.ifb`, and `.vcs` in the configured Calendar folder (default `plugins/calendar`). Opening a calendar file uses its own editable view; saves use revision-guarded writes and retain drafts on conflicts. Each entry carries the fingerprint of its own component (and of its occurrence's exception): a save, move, drag or delete whose component no longer matches, because the file changed after the list was read, is refused with a message and writes nothing; an occurrence of a series whose UID another series in the file shares is changed only as a whole series (17 Dec). ICAL.js handles iCalendar recurrence, exceptions, floating/UTC/embedded timezone values, and availability. Times retain their source timezone, shown in the editor. Unknown properties, alarms, attendees, and unrelated components are preserved. The vCalendar 1.0 adapter supports daily, weekly and numeric monthly/yearly rules; unsupported rules report a diagnostic without writing. Legacy occurrence edits exclude the original date and add the edited event without converting the source format.

Existing `YYYY-MM-DD.md` files in the daily notes folder (default `plugins/calendar/dailynotes`) appear across Calendar surfaces. **Open / create daily note** creates one with a heading only when the selected date has no note. Navigation creates no files. Both folder paths are configurable.

The `calendar` Markdown fence includes events, provider items, calendar files, and daily notes using the same filters. Optional `file: plugins/calendar/Forest calendar.ics` limits a block to one source document. The shared composer creates provider items through `calendar.itemSource` v2; Edit opens the provider’s own editor. Providers own task and birthday data.

## Calendar contribution schema

Plugins register `CALENDAR_ITEM_SOURCE_V2` from the injected SDK. Calendar owns every agenda row: a single left column contains the completion checkbox when `completed` is a boolean, otherwise the source plugin icon. The right column contains `title`, optional time, optional location/map action, then a plain-text preview of `note`. No provider markup, extra badge rows, or duplicate task icon is rendered.

| Field | Required format |
| --- | --- |
| `id`, `title` | Nonempty strings; IDs are unique within the source. |
| `date`, optional `endDate` | Valid `YYYY-MM-DD`; end date is inclusive and cannot precede date. |
| `startTime`, `endTime` | Optional `HH:mm` in 24-hour time; end requires start and follows it unless the item spans multiple dates. Omit both for an untimed entry. |
| `completed` | Optional boolean; requests the task control instead of the plugin icon. |
| `note` | Optional Markdown string, rendered as plain description text in the row. |
| `location` | Optional `{ name, lat?, lng? }`; coordinates must be finite and in geographic range. |
| `tags`, `urls`, `attachments` | Optional string arrays. |
| `group`, `priority`, `status`, `filePath`, `icon`, `color`, `borderColor` | Optional strings from the SDK contract. |
| `readOnly` | Optional boolean preventing Calendar mutations; provider-owned Edit may still open the original record. |
| `editableTimes` | Optional `day`, `start` or `range` (29 Nov, not yet in the SDK type): the times the owner can store. `start` (a day and a start time, no end) never gets an end edge. Absent means every time. |
| `fields` | Optional `{ key, value }` string pairs for chip hover text only; never agenda rows or context-menu entries. |
| `documentRef` | Optional `{ pluginId, sourceId, itemId }` document identity. |

`list({ startDate, endDate, limit, cursor? })` returns `{ items, revision, cursor? }`. Calendar rejects invalid items or incomplete page sequences. `create(date, patch)` receives the same typed fields without an ID; title and date are required and validated before dispatch. The provider validates its own domain rules and owns persistence. The shared compact Calendar composer is used for creation.

Clicking an agenda row opens Calendar and reveals its date/time and item. The context menu orders Edit, Open in Calendar, and Open in the source plugin before auxiliary actions. Implement `open(itemId)` for source navigation and contribute action `edit` with `runAction(itemId, 'edit')` for the owning editor. Calendar supplies Open in the source plugin from its localized integration name; `open-owner` is reserved for that action. Completion changes use `update(itemId, { completed })` without navigation. Publish the source revision after mutations.

Context menus contain actions with leading icons, including submenu entries. Calendar uses the source plugin icon when an action omits its icon or names an unsupported icon, with a visible Calendar fallback while the plugin icon is unavailable. Metadata such as age never becomes a disabled menu row. An action's icon may also be an SVG data URI, drawn in the text colour: To-Do leads Open in <plugin> on another plugin's item with that plugin's glyph. Calendar offers Delete on a contributed item only when its source has `remove` and its own menu contains Edit.

## Plugin slot

The right sidebar's month view leaves room for other plugins at the top of the selected day's list (30 Nov, SDK 8.10 plugin slots): slot `calendar.rightSidebar.monthAgenda`. Register a view for it with `api.ui.registerSlotView`; it renders in your own frame at the list's width (6px from the edges, like the day rows) and as tall as your content, above the day's entries with a small space below it that appears only while a view is drawn, and it scrolls with the list. `context.data.date` is the selected day (`YYYY-MM-DD`); a new selection redraws your view with the new date. The slot exists only in the right sidebar's Month view: never in the main page, the left sidebar, Week or Year. Weather's Main place box is its first view.

## Moving and resizing in the week grid

Which row an entry takes (29 Nov): only an entry with a start time and an end time (on one day or over several) is a block in the hours; every entry with one date, with or without a time, and a span whose end has no time sit in the all-day row, untimed first and then by time, with the time in front of the title (a span names it on its first day). This holds for every entry: Calendar's own events, calendar files, To-Do tasks and other plugins' items. Every entry that is not `readOnly` moves and resizes in the week grid: Calendar's own events, calendar-file entries and contributed items (To-Do tasks, and other plugins' items To-Do forwards when their provider can write their time). Remote calendars and note dates stay fixed. A timed block has a top edge (its start time) and a bottom edge (its end time); a block dragged by its body keeps its length. A timed entry over several days is one block: its first day's top edge changes the start time, its last day's bottom edge the end time, the days between have no edge, and a drag by any day shifts both ends by whole days. All-day chips drag sideways to another day and keep their time; an end time, added in the editor, turns one into a block. Only the primary button drags or creates; a right-click opens the menu. A move or resize is sent as one update (date, end date, start and end time); a provider that refuses it leaves the entry where it was.

## Note-date sources

Settings → Calendar → Note dates and the left sidebar share one saved source order. Search source names, folders or matching rules; filtered reordering preserves the other sources. Drag a source’s grip or use its arrow keys to reorder; chevrons reveal the matching details. The full-width standard header switch turns source visibility on or off while preserving definitions. Empty matches show neutral “0 notes found” text. **Add source**, the per-source **Use this source** switch and **Delete source** use compact aligned icon labels.

Source icons live in `.valley/assets/icons/calendar-icon/`. Missing bundled SVGs are seeded without replacing saved artwork. Added or edited SVGs are discovered automatically, and **Refresh icons** is available in settings.

## Workflow integration

The backend publishes `workflow.provider` version `1.0.0` through the injected SDK. Actions create, get, list, and update Calendar's local events; creation and update triggers contain `record`. Calendar file occurrences, note-date matches, and items contributed by other plugins remain owned by their existing sources and are outside these actions.

The interface and Workflow use the same serialized backend writer. Revision-guarded document updates preserve event relationships, while existing undo and readonly rules remain in effect. Events follow successful commits and retain the host's causal context. A Workflow action with a delivery failure after commit reports an uncertain outcome and must not be retried automatically. Interface saves retain their successful result and undo entry, with a separate event-delivery warning. Calendar must be installed and enabled; integrations never read another plugin's data files.

Event list already emits one execution item per local event. No collection selector is declared; reminders, tags, URLs and attachments remain event attributes.

## When the backend runs

The Calendar backend starts on first use and stops after ten idle minutes. Reminders are scheduled with the host, which wakes the backend for its own notification occurrences, actions and rings, for changes of the `calendar.events` dataset, its settings, `.ics`, `.ifb` and `.vcs` files and system resume, and at local midnight (a host wake time) for the next day's pass.

## License

MIT — see [LICENSE](LICENSE).
