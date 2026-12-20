# Calendar

## Events, dated notes and tasks in one calendar

Plan your days with events, dated notes and tasks in one place: a full month, week and year view beside a live agenda, and a compact calendar that follows you in the sidebar.

![Month view beside the agenda, with grouped events, note dates and deadlines](gallery/dark/month.png)

## Month, week and year

Switch between **Week**, **Month** and **Year** with one click. The **Agenda** in the left sidebar lists every dated entry by day, with search, a **Groups** filter and tasks you can tick off right there.

![Week view with timed events, all-day items and the current time](gallery/dark/week.png)

The week view shows timed events on an hourly grid, with all-day items and tasks above it and a line for the current time. Drag across empty hours to add an event, drag a block to move it, or drag its top or bottom edge to change its times.

![Editing an event with its group, place and time](gallery/dark/editor.png)

Double-click an event to change its time, group or place in a small editor right on the grid. Groups and subgroups give every entry its colour, and the Agenda can show one group at a time. For a sortable list instead of the grid, turn on **Table view** in the page's ⋯ menu.

## Always in reach

![Compact calendar in the right sidebar next to a dated meeting note](gallery/dark/sidebar.png)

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

[repository]: https://github.com/valley-app/valley-plugin-calendar
