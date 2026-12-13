# SuperDashboard for Supernote: User Guide

## 1. Overview

SuperDashboard adds a floating **house bubble** (and a toolbar button) to your Supernote. One tap opens
a **dashboard you compose yourself** from **modules**: shortcuts, a file browser, search (names,
keywords and note headings), a Contents outline of the note you're in, recent files, stars, keywords, a
clock, a calendar with daily, weekly and monthly notes, a calculator, Quick create buttons for new
notes, drawings and documents, device status, app launchers, and Note Clips and To-dos (captured from
notes, and from PDFs / EPUBs), plus your Supernote to-dos when you use the Relay app. Lay them out in 1,
2 or 3 columns, in the design, font, sizes and spacing you like. It runs **fully on-device and
offline**: no account, no network.

| A note page: a star, a clip, a to-do | The dashboard it builds |
|---|---|
| ![A source note page](docs/img/note-source.png) | ![The dashboard](docs/img/dashboard-hero2.png) |

Another layout: Clock (in a MyStyle font), Calendar with daily, weekly and monthly notes, Recent,
Calculator, Search, Quick create and more, in two columns with the Compact design and a pixel font.

![A two-column dashboard with Quick create and the calendar](docs/img/dashboard-hero3.png)

### Works with Relay

**[Relay](https://relay.kioku.uk/)** is a separate Mac app, made by u/stuffimadeuk, that syncs your
**Supernote to-dos** (the system To-do app) with Apple Reminders, Todoist, Things, Google Tasks,
TickTick or Asana, through Supernote Cloud. Plugins can't read the Supernote's to-dos, so the two
projects worked together: Relay can export your tasks to a small file on the Supernote, and
SuperDashboard's **Relay tasks** block shows them on your dashboard, grouped by due date or list, with
a tap to open the note a task came from.

SuperDashboard stays **offline**: it only reads that file and never talks to Relay or the cloud. Relay
is a paid app with a free trial, sold and supported by its author: see
**[relay.kioku.uk](https://relay.kioku.uk/)**. Setting up the block: [4.13 Relay tasks](#413--relay-tasks).

![The Relay tasks block, grouped by list](docs/img/mod-relay-open.png)

### Install

1. Copy `SuperDashboard-v<version>.snplg` (from the GitHub Releases, or `dist/`) into the **`MyStyle`**
   folder on your Supernote (USB, or the Partner app).
2. On the device: **Settings → Apps → Plugins → Choose Installation Package**, and pick the `.snplg` you
   copied. (**Go to InkHub** is Supernote's plugin store; for a GitHub build, use *Choose Installation
   Package*.)

| Plugins page | About this plugin |
|---|---|
| ![Plugins page](docs/img/install-plugins.png) | ![About this plugin](docs/img/about.png) |

Open any note or document and tap the **SuperDashboard** button in the side toolbar. On first run it
opens the Settings wizard (nothing is configured yet); afterwards it opens your dashboard.

### Permissions

On first run SuperDashboard asks once for **file access** (listed under Settings → Apps → Plugins →
SuperDashboard → Permissions):

- **FILE:READ** to read your notes & folders: scan **stars/keywords**, build the **search** index, index
  **note headings** (Contents / title search), read **Recent**, browse in the **file browser**, and
  capture **Note Clips and To-dos**.
- **FILE:WRITE** to **save your settings**, **paste a clip** into a note, **mark a To-do** (tick-box +
  "#N") and **draw/erase its check**, **delete a star**, and (only when you turn it on) draw the clip
  frame.

Without READ the note-scanning modules stay empty; the launcher (shortcuts, apps, opening files, clock,
device) still works. SuperDashboard declares **no INTERNET permission**.

---

## 2. The dashboard and the two ways in

There are two ways to open the dashboard:

- **The house bubble**: a small floating chip with the house logo that hovers over everything (notes,
  folders, apps, settings). **Tap** it to open the dashboard; **drag** it to move it (it stays where you
  leave it). It hides while the dashboard is open and returns on any exit, so it never gets stranded
  off-screen; after a restart it reappears when the plugin next loads. Set it **On / Off** in Settings →
  Look. Removing the plugin clears it automatically.
- **The toolbar button** (**SuperDashboard**, in a note/document side toolbar). Set the bubble **Off**
  to rely on the toolbar button alone.

![The house bubble on a note](docs/screenshots/bubble-house.png)

**On the dashboard**, the header has **⚙ Configuration** (top-left), **↻ Refresh all** and **⊖ Fold**
(back to the bubble) top-right. Blocks are arranged in **1, 2 or 3 columns**; any titled block
**collapses** to its title with the ▾ / ▸ on its header.

---

## 3. Configuration (Settings)

Open Settings from **⚙ Configuration** (or the toolbar button on first run). It's a **2-step wizard**
(Look, Sections); **every change saves automatically**. The header always has **↺ Reset all**,
**▤ Save/load config**, and a **✕** to close.

### 3.1 Look

The Look step is grouped into **collapsible cards** (tap a card's header to fold/unfold it).

| Layout, corners, lines, spacing | Designs, bubble, text size | Font, weights, note capture |
|---|---|---|
| ![Look: Layout & theme](docs/img/config-look.png) | ![Look: designs and text size](docs/img/config-look-designs.png) | ![Look: font and weights](docs/img/config-look-2.png) |

- **Layout & theme**: **1 / 2 / 3** columns (each an independent vertical stack); **vertical flow**
  (Masonry = natural height, or Fixed height = a set height that scrolls inside — Short / Medium / Tall
  or an exact px value, set per block); **corners** (the design's own rounding, **Square**, or a
  **Custom** radius set with − / ＋, applied to the block frames and the dashboard buttons); **lines**
  (**Thin**, **Normal** or **Bold** frames, title rules and button borders); **spacing** (space **between
  blocks**, **between columns**, **inside blocks** and the **page margin**, each Default or a px value set
  with − / ＋ in 4 px steps), and **list rows** (**Tight**, **Normal** or **Airy** space between the lines
  of a list), to air out the layout or pack more in; one of
  **9 designs** (Ledger, Boxed, Airy, Grid black, Grid grey, Compact, Card, Minimal, Underline), previewed
  live on your own layout and corners; and the **bubble** On / Off.
- **Text & font**: **text size** and an independent **heading size**: S / M / L / XL, or your own
  size in px (type it, or − / ＋ by 1 px; text 8-48 px, titles 8-40 px; a letter goes back to the
  presets). The text size is the size of list rows; the title size is that of most designs (Boxed and
  Card titles are 1 px bigger, Ledger ones 1 px smaller). The **font**
  (System default, or any `.ttf` / `.otf` you drop into `MyStyle/fonts`); **text weight** (Light /
  Normal / Medium / Bold, for the list text); **title weight** (the design's own, or one of the four);
  **title alignment** (Left / Centred); **block icons** show/hide. The Supernote's own font has the
  four weights. A MyStyle font has one: Medium and Bold draw it thicker, Light changes nothing (drop
  the font's Light file into `MyStyle/fonts` and choose it instead).
- **Note capture**: defaults for Clips & To-dos (the on-note **frame**, the **↩ source** link, and
  **Handwriting / OCR text** with its pasted-text size & font). See the Note Clips and To-do modules.
- **Scanning**: how often Stars/Keywords rescan (On open / Stale > 6h / Stale > 24h / Manual).

### 3.2 Sections

Place blocks per column. **＋ add block** offers every module type; **▲▼** reorder, **◀▶** move between
columns, **🔧** configures a block inline, **✕** removes it, **✎** edits its displayed title (leave it
blank to hide it). A live preview sits on top.

| Columns & controls | The add-block menu |
|---|---|
| ![Sections](docs/img/config-sections.png) | ![Add block](docs/img/config-addblock.png) |

**Full-width blocks.** With 2 or 3 columns, a block's **🔧** has a **Width** option: **In its column**
(default), **Full width, top** or **Full width, bottom**. Full-width blocks span every column, above or
below the column grid, in list order; in the Sections list they show **⇔ top** / **⇔ bottom** next to
their name. Handy for a search bar or a clock across the whole page.

![Full-width blocks: Clock and Search on top, Device at the bottom](docs/img/full-width.png)

Each block also has a **ⓘ** button with quick, precise help on its options (What it does · How to
configure · Good to know) right on the device:

![The ⓘ per-module help](docs/img/config-help.png)

### 3.3 Save / load configurations

The header's **▤ Save/load config** saves your whole dashboard under a name and reloads it anytime;
handy before experimenting, or to recover after an accidental **↺ Reset all**. Profiles live in
`MyStyle/Plugins/Dashboard/profiles.json`.

![Save / load configuration](docs/img/save-load.png)

---

## 4. The modules

Each module is a block you add in **Sections**. Add any number of them across your columns. Below: what
each one does and how to configure it.

### 4.1 🔗 Shortcuts

**What it does:** one-tap openers for the folders, notes, PDFs and EPUBs you use most; each opens on its
saved page.
**How to configure:** add with the **＋** (a browser: tick several items, then Save). Reorder with ▲▼,
remove with ✕. Layout: List, Grid (tiles) or Inline (wrapping chips).
**Good to know:** with an SD card inserted, the browser shows **Internal | SD card** at the top, so
shortcuts can point to files on the card too.

| The Shortcuts block | Its configuration |
|---|---|
| ![Shortcuts module](docs/img/mod-shortcuts.png) | ![Shortcuts config](docs/img/shortcuts-config.png) |

### 4.2 📁 Files

**What it does:** a file browser inside the dashboard: walk your folders and open any note or document
without leaving it.
**How to configure:** set the **Root folder** (✎ set) where the browser starts (default `/Note`).

| The Files block | Its configuration |
|---|---|
| ![Files module](docs/img/mod-files.png) | ![Files config](docs/img/files-config.png) |

### 4.3 🔍 Search

**What it does:** finds file & folder names, keywords, and (optionally) note headings; tap a result to
open it on its page.
**How to configure:** turn on **"Also search note titles"** to include headings, then tap **"↻ Update
heading index"** once. Scope: add folders to limit the search, or leave empty for the whole device.
**"Also search the SD card"** (off by default) adds the card's files, folders and note headings.
**Good to know:** grammar under the box, e.g. `"phrase"`, `=exact`, `a|b`, `!exclude`, `f:folder`,
`kw:`, `title:`, `star:`, `type:note|pdf|doc|folder`, `approx:`. See
[Heading index](#heading-index) for the two index buttons.

| Title results | Enabling title search |
|---|---|
| ![Search: title results](docs/img/mod-search-titles.png) | ![Search config](docs/img/search-config.png) |

### 4.4 ≣ Contents

**What it does:** an outline of the headings in the note open behind the dashboard; tap one to jump to
its page.
**How to configure:** **"Indent by title level"** Off = flat list; On indents each heading by its
Supernote title style, mapping Style 1 (black), 2 (gray/white), 3 (gray/black), 4 (shadow) to levels
1-4.
**Good to know:** headings are OCR'd once per note and cached, so unchanged notes are instant. Converted
(typewritten) and older-note headings are included. The same [heading index](#heading-index) buttons as
Search are in this block's configuration.

#### Heading index

Headings carry no text, so each one is read by handwriting recognition once and cached; Contents and title
search share that cache. Notes you edit are refreshed automatically when the dashboard opens. To refresh
the whole library by hand (Search or Contents configuration):

- **↻ Update heading index**: re-reads only what changed since last time. Takes seconds.
- **⟲ Re-index all**: re-reads every page of every note. Use it if a heading looks wrong; it can take a
  long time on a big library. Progress shows as *Working (12/139)…*.

| The outline (indented) | Indent mapping |
|---|---|
| ![Contents module](docs/img/mod-contents.png) | ![Contents config](docs/img/contents-config.png) |

### 4.5 🗒 Recent

**What it does:** your recent notes and documents, newest first, including those on an SD card.
**How to configure:** Show **All / Notes / Documents**; count **4 / 8 / 12 / 16 / 20**; Layout List / Grid / Inline.
You can add several Recent blocks, for example one showing Notes and another showing Documents.
**Good to know:** on Chauvet 3.29.43 / 2.26.40+ the system's recently-opened list is outside the plugin's
sandbox, so Recent combines files you **modified** with files you had **open behind the dashboard**. A
file you only looked at, without opening the dashboard over it, doesn't show up.

| The Recent block | Its configuration |
|---|---|
| ![Recent module](docs/img/mod-recent.png) | ![Recent config](docs/img/recent-config.png) |

### 4.6 ★ Stars

**What it does:** every starred (★) page from the last scan, grouped by note.
**How to configure:** folders to scan (empty = whole device); Note order By date / By name; Line preview
Off / Image / Text (OCR); "Allow deleting a star" adds a **✕★** to remove a star from the note;
**Notebooks** expanded or folded by default.
**Good to know:** tap a notebook's name to fold / unfold its stars (▸ / ▾, remembered); a folded one
shows how many it hides. Image/Text previews make the scan slower; scanning is incremental. Rescan with
the **↻** in the block header.

| The Stars block | Its configuration |
|---|---|
| ![Stars module](docs/img/mod-stars.png) | ![Stars config](docs/img/stars-config.png) |

### 4.7 # Keywords

**What it does:** your notes' keywords as tappable chips; each opens its note on the right page.
**How to configure:** folders to scan (empty = whole device); Note order By date / By name; Group by
Keyword / Note; View List / Inline / By folder; **＋ Keyword** limits the block to chosen ones, "Show
all" clears the filter. When grouped by note, **Notebooks** can start expanded or folded.
**Good to know:** in note groups, tap a notebook's name to fold / unfold its keywords (remembered).

| The Keywords block | Its configuration |
|---|---|
| ![Keywords module](docs/img/mod-keywords.png) | ![Keywords config](docs/img/keywords-config.png) |

### 4.8 🕑 Clock

**What it does:** time, date, week number and extra time zones, in a choice of faces.
**How to configure:** Style (Large / Compact / Weekday / Jumbo / Digital 7-segment / Stamp); 24- or
12-hour; Date Show/Hide; Week number Off / ISO (Mon) / US (Sun); Region format (date order & names);
**＋ add time zone** (label + offset with - / +, ½ adds 30 min; up to 6). **Font**: the dashboard's,
or any MyStyle font, for this clock only; **Time weight**: Light / Normal / Medium / Bold (Bold by
default). The Digital style keeps its 7-segment time; font and weight then apply to the date. A live
preview is shown.

| The Clock block | Its configuration |
|---|---|
| ![Clock module](docs/img/mod-clock.png) | ![Clock config](docs/img/clock-config.png) |

The available faces (Large, Compact, Weekday, Jumbo, Digital 7-segment, Stamp):

![All clock faces](docs/img/clock-styles.png)

### 4.9 🔋 Device

**What it does:** battery, free storage and a library stats line.
**How to configure:** toggle each line: Battery, Free storage (internal + SD card), Stats (counts of
notes, PDFs, stars, keywords).

| The Device block | Its configuration |
|---|---|
| ![Device module](docs/img/mod-device.png) | ![Device config](docs/img/device-config.png) |

### 4.10 ▦ Apps

**What it does:** buttons that launch device apps (ToDo, Calendar, Files, or any installed app).
**How to configure:** add with **＋ Apps** (tick from Supernote apps or "Show all apps", then Save).
Reorder ▲▼, remove ✕. Layout Inline / Grid / List.

| The Apps block | Its configuration |
|---|---|
| ![Apps module](docs/img/mod-apps.png) | ![Apps config](docs/img/apps-config.png) |

### 4.11 ✂ Note Clips

**What it does:** snippets you lassoed from notes, as labelled thumbnails; tap one to jump to its source
page, or paste it back into a note.
**How to capture (notes):** lasso something and tap **"Dashboard Clip"** in the lasso toolbar; it's
captured silently. The two lasso buttons have distinct icons (scissors for **Clip**, a checkbox for
**To-do**). **Underline a word** with the straight-line tool while clipping and it becomes the clip's
**label** automatically.
**How to capture (PDFs / EPUBs):** two ways. Lasso your **handwritten annotations** and tap **"Dashboard
Clip"** (captures the ink you drew, like a note clip). Or **select printed text** in the document and tap
**"Dashboard Clip"** in the text-selection toolbar (captures the text as a text-only clip). Either way
the capture is silent.
**How to configure:** Layout Grid / List; Thumbnail size S / M / L; Sort Newest / Oldest / Label / Note
(Note groups clips under a per-note header); Display Handwriting / OCR text / Both; filter by source
folders and/or labels.
**Good to know:** Display OCR/Both needs **"OCR text"** on in Look : Note capture. **📋 Paste Ink** drops
a handwriting clip back as **editable strokes** (move, resize, even rewrite it), and they stay **selected**
after pasting, so you can drag them into place right away; an OCR clip (and a PDF
text clip) pastes as an editable text box. Each gets a **↩ source** link back to where it came from,
which follows the page even if you reorder it or move it to another note. **PDF / EPUB captures are
dashboard-only**: nothing is drawn on the document (a PDF can't take the plugin's marks), and a text
selection is stored without a thumbnail; the **↩ source** link still returns you to the exact page.

The two capture buttons sit in the lasso menu with distinct icons: scissors for **Dashboard Clip**, a
checkbox for **Dashboard To-do** (on a PDF, they also appear in the text-selection toolbar).

![The lasso menu: Dashboard Clip (scissors) and Dashboard To-do (checkbox)](docs/img/lasso-menu.png)

On a PDF or EPUB, selecting printed text brings up the same two buttons in the document's selection
toolbar:

![PDF selection toolbar with Dashboard To-do (checkbox) and Dashboard Clip (scissors)](docs/img/pdf-selection.png)

| The Clips block | Its configuration |
|---|---|
| ![Clips module](docs/img/mod-clips.png) | ![Clips config](docs/img/clips-config.png) |

| The clip marked on the note | An OCR clip pasted back |
|---|---|
| ![Clip marked on the note](docs/img/note-marks.png) | ![Clip pasted](docs/img/clip-paste.png) |

### 4.12 ☑ To-do

**What it does:** tasks you lassoed from notes; each is marked on the note with a **tick-box** and a
**"#N"** tag.
**How to capture (notes):** lasso a task and tap **"Dashboard To-do"** (the second lasso button).
**How to capture (PDFs / EPUBs):** same as clips, filed as a task: lasso an annotation, or select
printed text, and tap **"Dashboard To-do"**.
**How to configure:** Open / Done tabs, **"↻ Check ticked to-dos"** (pull the checks you drew by hand,
from every note) and **"🗑 Clear done"**. Layout, Thumbnail size, Sort, Display and the folder / label filters work
like Clips.
**Good to know:** on a **note**, tick it in the dashboard to draw the check on the note; or tick it **by
hand** on the note and it shows as done here after **↻ Check ticked to-dos** (un-checking is done from the
dashboard). You can **move** a marked to-do anywhere, even to another page or note: the plugin finds it
again by its **#N**. On a **PDF / EPUB** a to-do is **dashboard-only**: nothing is drawn on the document
and there's no live sync (the on-page tick-box + "#N" handle is a notes-only feature), so just tick it
here; the **↩ source** link returns you to the page. Finished tasks are kept (never auto-deleted) and
don't count against the 200-clip cap; deleting one removes only its "#N" from the note.

| Open | Done (struck through) |
|---|---|
| ![To-do open](docs/img/mod-todo-open.png) | ![To-do done](docs/img/mod-todo-done.png) |

| The to-do marked on the note | The box checked from the dashboard |
|---|---|
| ![To-do mark](docs/img/note-marks.png) | ![To-do checked](docs/img/note-todo-checked.png) |

### 4.13 ⇄ Relay tasks

**What it does:** shows your **Supernote to-dos** (the system To-do app's tasks) on the dashboard. A
plugin can't read those tasks itself, so this module works together with
**[Relay](https://relay.kioku.uk/)**, a separate Mac app by u/stuffimadeuk that syncs Supernote to-dos
with Apple Reminders, Todoist, TickTick and others. Relay writes a snapshot of your tasks to
`MyStyle/Plugins/Relay/relay-tasks.json`, Supernote Cloud sync brings it to the device, and this block
reads it.
**How to set it up:** in Relay, turn on its SuperDashboard export (needs a Relay version that has it;
see Relay's help); on the Supernote, make sure
**MyStyle** is ticked in the sync folders; sync; then add the **Relay tasks** block here.
**How to configure:** **Group open tasks by** — **Due date** (Overdue, Today, Tomorrow, Next 7 days,
Later, No date) or **List** (in your Supernote list order). **Task notes** — **Hide** / **Show** each
task's notes under its title.
**Using it:** **Open** / **Done** tabs (Done shows the 50 most recently finished). Important tasks show
a ❗, a reminder a 🔔, and overdue ones a ⚠. Tap a task made from a note (📝) to open that note on its
page. Tap a group's header (a list, or Today, Overdue…) to **fold / unfold** it; folds are remembered.
**↻** re-reads the file.
**Good to know:** it is **read-only** and fully **offline**: SuperDashboard only reads that file; it
never contacts Relay or the cloud, and ticking tasks off is done in the To-do app or in Relay. The top
line says how old the export is ("Updated by Relay 2 h ago"). While a sync replaces the file it can be
briefly missing: the block then keeps showing the last good copy and says so.

| Lists folded (tap a header) | Done (struck through) |
|---|---|
| ![Relay tasks, lists folded](docs/img/mod-relay-folded.png) | ![Relay tasks, Done tab](docs/img/mod-relay-done.png) |

The plugin's **About** page (Settings → Apps → Plugins → SuperDashboard) also mentions the
collaboration:

![About This Plugin, with the Relay paragraph](docs/img/relay-about.png)

### 4.14 📅 Calendar

**What it does:** this month at a glance: today marked, weekends greyed, optional week numbers. **◀ ▶**
browse the months; tap the month name to come back to today (with monthly notes on, the **↺** next to
it does). The calendar always shows 6 weeks, so the block keeps the same height every month. It can
also open, or make, a note for each day, week or month.
**How to configure:**
- **Week starts on** Auto (from the region), Monday, Sunday or Saturday.
- **Week numbers** Off / ISO (Europe) / US. ISO numbers stay right even with a Sunday start.
- **Day names** one letter or short name; **Today** filled, circle or underlined; **Weekends** grey or
  not; **Days of the previous / next month** shown in grey or hidden.
- **Region format** sets the month and day names (and the "Auto" week start).
- **Notes from the calendar**: three switches, each **Off** / **On** with its own settings: **Daily
  notes (tap a day)**, **Weekly notes (tap a week number)**, **Monthly notes (tap the month name)**.
- **Tap on the days** (with daily notes off): **Nothing** or **Open a shortcut** (the Supernote
  **Calendar app**, **another app**, **a note or a folder**, for a planner or journal).
- **Daily notes**: tap a day to open its note. A day without a note gets a new one right away, no
  question asked. Days that already have a note show a dot. A daily note has the same
  settings as a Quick create note (see 4.16): **folder** (`Note/Daily` by default), optionally **a
  folder per month** (`Note/Daily/2026_12`), **name**, **template**, **handwriting recognition** and
  **orientation**. The note is found again by its name, so the name is built from the day only:
  `{date}` (the default), `{day}`, `{week}`, `{yyyy}`, `{mm}`, `{dd}`, `{folder}`, not `{stamp}` or
  `{time}`. Changing the name, or renaming a note, doesn't rename anything, so those notes aren't
  found any more. The same goes for the place: a day's note is only looked for where a new one would
  go, so after changing the folder or **a folder per month**, the notes made before lose their dot
  (move them to the new place to see them again). Settings from 2.5.1-2.5.3 carry over: 2026-12-14 Mon is `{date} {day}`,
  14-12-2026 is `{dd}-{mm}-{yyyy}`.
- **Weekly notes** (tap a week number) and **Monthly notes** (tap the month name): they work like daily notes, each with its own
  settings: a week or month without a note gets one right away, and a dot shows the ones that have
  a note. Defaults: `Note/Weekly`, named `{yyyy}-{week}` (2026-W50), and `Note/Monthly`, named
  `{yyyy}-{mm}` (2026-12). Weekly notes can go in **a folder per month** or **a folder per year**
  (`Note/Weekly/2026`, the year of the week's Thursday, like `{yyyy}`); monthly notes in **a folder
  per year** (`Note/Monthly/2026`). A week counts as its Thursday, so
  `{week}` is its ISO number and `{yyyy}` its ISO year (30 Dec 2024 is in 2025-W01); `{date}` is
  that Thursday. A month counts as its 1st. With weekly notes on, the week numbers show even when
  **Week numbers** is Off (ISO numbers then). With monthly notes on, the month name no longer jumps
  back to this month: tap the **↺** next to it.

| The Calendar block: dots under the days, weeks (49, 50) and month (December) that have a note | Its configuration |
|---|---|
| ![Calendar module](docs/img/mod-calendar.png) | ![Calendar config](docs/img/calendar-config.png) |

| Daily notes: folder, name, template… | Weekly notes, with the template list open |
|---|---|
| ![Calendar daily notes settings](docs/img/calendar-notes.png) | ![Calendar weekly notes settings](docs/img/calendar-weekly.png) |

### 4.15 🧮 Calculator

**What it does:** a simple calculator whose result you can paste onto your note.
**How to use it:** keys **+ − × ÷**, **( )**, **√** (square root: `√9`, `√(2+7)`), **^** (power: `2^3`),
**%**, **⌫** and **C**. **=** shows the result; an operator then goes on from it, a digit starts a new
calculation. Tap a line of the history (the last 5) to bring it back.
**Paste onto the note:** open the dashboard over a note, then **→ 42** pastes the result, or
**→ 12 × 3,5 = 42** the whole calculation, as an editable text box in the middle of the page (move it
with the lasso). It uses the size and font set for pasted text in **Look → Note capture**. Notes only,
not PDFs.
**How to configure:** **Decimal separator** Auto (from the region), comma or dot.
**Good to know:** percent works like a pocket calculator: `100 + 10%` = 110, `200 × 10%` = 20.
`−2^2` = −4 and `2^3^2` = 512, as on scientific calculators. `2√9` and `2(3+1)` multiply.

| The Calculator block | Its configuration |
|---|---|
| ![Calculator module](docs/img/mod-calc.png) | ![Calculator config](docs/img/calc-config.png) |

### 4.16 ✚ Quick create

**What it does:** big buttons that each make a new **note**, **Atelier drawing** or **typed document**
(`.docx`) in its own folder, named the way you choose: a "Daily", a "Meeting", a "Sketch"…
**How to use it:** tap a button. For a note or a document, a small window shows the proposed **name**
(change it if you like) and the **folder** (**Change folder** picks another one, for this file only);
then **Create**. The Notes app (or the document editor) opens on the new file. For a drawing, Atelier's
own "new drawing" screen opens in the folder: Atelier asks for the name and the canvas size.
**How to configure:** **Layout** Icons (big tiles, the default), List or Inline. **＋ Note**,
**＋ Drawing** and **＋ Document** add a button; **🔧** sets it up, **▲ ▼** move it, **✕** removes it.
Each button has:
- a **Label** and an **Icon** (or none);
- what it **Makes**: note, Atelier drawing or document;
- its **Folder**, and optionally **a folder per month** (`…/Meetings/2026_12`), made when needed;
- for a note or a document, its **Name**, with tags filled in when you tap:

| Tag | Gives | Example |
|---|---|---|
| `{stamp}` | the Supernote's own default name (the default) | 20261211_220039 |
| `{date}` | year-month-day | 2026-12-11 |
| `{time}` | hours and minutes | 2200 |
| `{day}` | short weekday, in the device's language | Fri |
| `{week}` | ISO week number | W50 |
| `{yyyy}` `{mm}` `{dd}` | year, month, day apart | 2026 · 12 · 11 |
| `{folder}` | the button's folder name (not the month folder) | Meetings management |

- for a note: its **template** (a Supernote one or one of your own images in MyStyle),
  **handwriting recognition** (off or real-time) and **orientation**;
- **On tap**: confirm the name and folder first, or create right away;
- **If the name is already taken**: open that file (handy for one note a day, named `{date}`) or make
  another, "name (2)".

| The Quick create block | Its configuration |
|---|---|
| ![Quick create module](docs/img/mod-quick.png) | ![Quick create config](docs/img/quick-config.png) |

A button's settings (🔧): label, icon (**Change…** opens 71 icons by theme), what it makes, folder,
name, template, recognition, orientation, on tap, if the name is taken:

![A Quick create button's settings](docs/img/quick-button.png)

A tap shows the name and the folder before creating (unless the button is set to create right away):

![Quick create: the name and folder before Create](docs/img/quick-confirm.png)

**Change…** next to the icon opens 71 icons, by theme:

![Quick create: choosing an icon](docs/img/quick-icons.png)

**Good to know:** the block reads nothing until you tap it. Characters a file name can't hold
(`/ \ : * ? " < > |`) become `_`. Note and document creation come from
[SuperHubOne](https://github.com/weedwhitesandwine/SuperHubOne), thanks!

### 4.17 ▭ Empty

**What it does:** a blank block that reserves vertical space, pushes the blocks below it down, and
lines the columns up with one another.
**How to configure:** **Height** — **Short (190)**, **Medium (300)**, **Tall (430)**, or **Custom px**:
type the exact height you want (20–3000), or nudge it with **−** / **＋**.
**Good to know:** it has no title and no fold arrow. Its height applies in **Masonry** flow too, unlike
the other blocks, whose set height only applies in **Fixed** flow — where the very same Custom px field
sets each block's height.

| Its configuration | Its ⓘ help |
|---|---|
| ![Empty config](docs/img/empty-config.png) | ![Empty help](docs/img/empty-help.png) |

---

## 5. Reference

### Search grammar

| Type | Means |
|---|---|
| `two words` | all words must match (in any order) |
| `"exact phrase"` | a literal phrase, spaces included |
| `=name` | the whole name equals this |
| `a\|b` | either `a` or `b` |
| `!word` | exclude anything matching `word` |
| `f:folder` | only items whose path contains `folder` |
| `kw:` | only keyword results |
| `title:` | only note headings (when title search is on) |
| `star:` | only files that have a five-star |
| `type:note` `type:pdf` `type:doc` `type:folder` | keep only that kind |
| `approx:` | typo-tolerant (subsequence) match |

### Scanning (stars & keywords)

Stars and Keywords come from scanning your notes. Each block shows its **last scan** time and a **↻** in
its header; **↻ Refresh all** refreshes everything. The scan is **incremental**: the first scan of a
folder set is slow, later ones only re-read files you've **edited**; blocks over the **same folders**
share one scan. A **manual ↻ Refresh** also saves the note open underneath, so a star/keyword you *just*
added on the current page shows up without turning the page. Tip: point scans at `/Note` (or a subfolder)
rather than the whole device for speed.

### Multi-select browser

**＋ Add folder / note / PDF / EPUB** (Shortcuts), the **scan folders** picker (Stars / Keywords /
Search / Clips / To-do) and the **apps** picker all use a full-page browser: navigate, tick several
items, then **Save (N)** adds them at once. With an SD card inserted, **Internal | SD card** at the top
switches storage.

### Advanced

The whole configuration is a JSON file at **`MyStyle/Plugins/Dashboard/config.json`**; power users can
edit it directly (the wizard writes the same file). Scan caches, the title (Contents) cache, star
line-preview images and clip thumbnails live in the plugin's private folder, so they aren't cloud-synced
and are cleaned up automatically.

### Good to know / limits

- **Page jump**: notes, PDFs and EPUBs open **on the target page** (a star's, keyword's, shortcut's,
  clip's or heading's page) via the firmware's file opener.
- **Recent on Chauvet 3.29.43 / 2.26.40+**: combines recently-*modified* files with those you had open
  behind the dashboard (the system's recently-opened list is outside the plugin's sandbox there).
- **SD card**: available in every folder/file picker and in Recent; Search includes it only when you turn
  on **"Also search the SD card"**.
- **Stars/keywords in PDFs/EPUBs** aren't listed (the system only exposes them for notes).
- **Clips / To-dos on PDFs / EPUBs** are **dashboard-only**: capture by lasso (your annotations) or by
  selecting printed text, but nothing is drawn on the document and PDF to-dos don't live-sync. On-page
  marks and two-way ticking are a **notes** feature.
- **EPUB backlinks** point to the page you captured from, but a reflowable EPUB re-paginates when you
  change its font size or margins, so the **↩ source** link may land near, not exactly on, the original
  spot. PDF and note backlinks are stable (a note's even survives page reordering, via its page id).
- **To-dos (notes)**: checking is two-way, but **un-checking is done from the dashboard** (a hand-drawn
  check is picked up on **↻ Check ticked to-dos** (every note) or **Refresh all** (the note you have
  open), and replaced with
  the plugin's own tick so it can be cleared).
- **Contents / title search** are OCR-based and cached: a heading appears once its page has been read;
  handwriting OCR can occasionally misread one.
- **New stars/keywords** on the page you're editing show up on a **manual ↻ Refresh**; an auto-scan alone
  sees them after a page-turn (when the editor saves).

---

## 6. Support

### Reporting a problem: send the log

SuperDashboard keeps a technical log on the device. Sending it with your report is the fastest way to get
a problem fixed.

**Where it is:** in the **`MyStyle/Plugins/Dashboard`** folder of your Supernote:

- `SuperDashboard_log.txt`: the current log;
- `SuperDashboard_log.old.txt`: the previous one (only exists once the log has filled up).

The log is on by default. To stop it, go to **Settings → Diagnostics → Debug log → Off**.

Up to v2.2.0 the log was written to `MyStyle/dashboard-log.txt` (and `dashboard-log.old.txt`). The
plugin is not allowed to delete files, so if you still have these, delete them yourself.

**How to get it:**

1. **Reproduce the problem first**, then fetch the log right after, so the relevant lines are at the end.
2. Copy `SuperDashboard_log.txt` to your computer, whichever way is easiest:
   - **USB cable**: plug the Supernote into your computer, open its storage, go to `MyStyle/Plugins/Dashboard` and copy
     the file. On a Mac you need an MTP tool such as OpenMTP or Android File Transfer.
   - **Browse & Access** (Wi-Fi transfer built into the Supernote): turn it on, open the address it
     shows in a browser on your computer, go to `MyStyle/Plugins/Dashboard` and download the file.
3. **Attach it** to a [GitHub issue](https://github.com/AgP42/SuperDashboard/issues), together with your
   **device model** (Manta, Nomad, A5 X, A6 X…), your **firmware version** (Settings → About) and the
   **SuperDashboard version** (Settings → Apps → Plugins).

**Privacy:** the log contains the **names and folders of your notes and documents** (for example from
Recent or Contents) and technical events. OCR capture diagnostics record only a character count;
captured text and automatic label contents are not logged. `MyStyle` may sync to Supernote Cloud,
and diagnostics are also mirrored to Android logcat, so review logs before sharing them.

**Older logs:** v2.1.25 and earlier logged an OCR text preview, automatic labels and some note
headings. Updating to v2.1.26 or later does not remove existing logs, logcat entries, or cloud copies. Review those copies
and remove sensitive diagnostics yourself if needed; the plugin does not automatically delete
your files or change your cloud settings.

### Supporting the project

SuperDashboard is made by a Supernote user, on evenings and weekends, with expensive Claude tokens. A big
thank you to those who have already supported my work on Ko-fi: it keeps me motivated to maintain it and
keep adding new features. If you use it every day, please consider a small donation:
https://ko-fi.com/agp42
