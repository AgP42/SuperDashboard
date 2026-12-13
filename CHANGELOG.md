# Changelog

What changed in each **public release** of SuperDashboard, written from the user's
side: what you can do that you couldn't before. Development builds in between are
not listed.

Every release is on the [releases page](https://github.com/AgP42/SuperDashboard/releases);
the `.snplg` goes in your device's `MyStyle` folder, then
**Settings → Apps → Plugins → Choose Installation Package**.

---

## v2.5.16 — 2026-12-13

![A dashboard with Quick create and the calendar](docs/img/dashboard-hero3.png)

### New
- **Quick create block.** Big buttons that each make a new note, Atelier drawing or typed document
  (.docx) in its own folder: a "Daily", a "Meeting", a "Sketch"… Each button has its label, an icon
  (71 to choose from, by theme), its folder (optionally one sub-folder per month, such as 2026_12) and
  its name, built from tags: {stamp}, {date}, {time}, {day}, {week}, {yyyy}, {mm}, {dd}, {folder}. A
  note also has its template, handwriting recognition and orientation. A tap shows the name and
  folder, both changeable, before Create (or creates right away, your choice); when the name is
  taken, it opens that file or makes "name (2)". A drawing opens Atelier's own "new drawing" screen
  in the folder. Note and document creation come from
  [SuperHubOne](https://github.com/weedwhitesandwine/SuperHubOne), thanks!
- **Calendar: weekly and monthly notes.** Tap a week number to open that week's note, or the month
  name for that month's note; one is made when there's none yet, right away
  (`Note/Weekly/2026-W50`, `Note/Monthly/2026-12` by default; monthly notes can go in a folder per
  year). A dot shows the weeks and months that have a note. In the
  block's settings, **Notes from the calendar** has one Off / On switch each for daily, weekly and
  monthly notes.
- **Calendar daily notes: the same settings as a Quick create note.** Folder, optionally one folder
  per month (`Note/Daily/2026_12`), a name built from the day's tags, template, handwriting
  recognition and orientation. Your 2.5.1 name choice carries over, so your daily notes are still
  found. A tap on a day without a note now makes it right away, without asking first.
- **Look: make the dashboard yours.**
  - **Lines**: Thin, Normal or Bold frames, title rules and button borders.
  - **Spacing**: the space between blocks, between columns, inside blocks and around the page
    (− / ＋, 4 px steps), and the space between list rows (Tight, Normal, Airy).
  - **Text and heading size in px**: next to S / M / L / XL, type the exact size you want.
  - **Weights**: Light, Normal, Medium or Bold for the list text and, separately, for block titles.
  - **Title alignment**: left or centred.
- **Clock: its own font and weight.** Choose a MyStyle font for the clock alone, and how bold the
  time is.

### Improved
- **Typed documents (.docx)** show in Recent (All and Documents) and can be added as shortcuts; a
  tap opens them in the document editor.
- **Settings keep your place.** After choosing a folder, an app or a keyword, you're back where you
  were, with the same block still open (it used to jump back to the top of the page).
- **Choosing one folder** (calendar notes, Quick create) opens on the current folder, with a
  **Use this folder** button, instead of the multi-select list.
- "Page style" is now called **template**, as on the Supernote.

### Good to know
- Calendar notes are found by their name, and only where a new one would go: after changing the
  folder, the name or "a folder per month / year", the notes made before lose their dot until you move or
  rename them to match.

### Fixed
- **Reset** and **Save/load config → Load** now give exactly that config: a setting changed since
  (corners, font, spacing, lines…) no longer stays when the loaded config has it at its default.
- **↻ Check ticked to-dos** no longer erases a hand-drawn check on a note that isn't open (the ✓ that
  replaced it could miss the box on some page sizes, leaving it empty). It no longer risks taking
  nearby handwriting for a check when the note's page size can't be read.
- A tap repeated on a calendar day or a Quick create button no longer makes the note twice.
- In the settings, deleting or moving a Quick create button right after typing its label could come
  back undone.
- Quick create's **Change folder**: ⬆ in a folder of the SD card now stops at the card's root.

---

## v2.5.1 — 2026-12-11

### New
- **Calendar: daily notes.** A new choice for **When you tap the calendar**: **Daily notes**. Tap a day
  to open its note; a day without one gets a new note, in the folder and page style you choose (past
  and future days ask first). Days that have a note show a dot. Note names: 2026-12-14,
  2026-12-14 Mon or 14-12-2026. Note creation comes from
  [SuperHubOne](https://github.com/weedwhitesandwine/SuperHubOne), thanks!

---

## v2.5.0 — 2026-12-11

### Improved
- **Recent: notes or documents only.** A new **Show** setting on the Recent block: All, Notes or
  Documents. Add one Recent block for your notes and another for your documents, wherever you like. A
  block showing only documents still fills up when your newest files are all notes.
- **To-do: "↻ Check ticked to-dos" checks every note.** A to-do you tick by hand on a note shows as
  done in the dashboard after you tap this button (it was "↻ Check notes", and only looked at the note
  open behind the dashboard).

### Fixed
- To-do: a box ticked by hand on another page of the open note could get its replacement ✓ drawn on the
  page on screen instead.

---

## v2.4.8 — 2026-12-07

### Fixed
- **The floating bubble in landscape.** With the tablet turned, the bubble couldn't be dragged
  further right than about three quarters of the way across. It now goes anywhere on the screen,
  and on turning the tablet it is pulled back on screen if it would be off the edge. Fix from
  [SuperHubOne](https://github.com/weedwhitesandwine/SuperHubOne) 1.2.3, thanks!

---

## v2.4.7 — 2026-12-07

### Improved
- **Much lighter on the battery.** Opening the dashboard used to re-read every folder of the device
  three or four times over (once for Stars and Keywords, once for Search, once for note headings,
  once for Recent), and some of that work kept running after the dashboard was closed. Now every
  folder is read once and shared by all blocks for a few minutes: opening the dashboard again soon
  after costs almost nothing. **↻** on a block, or **↻ Refresh all**, still re-reads everything.
- **A collapsed block does nothing.** It no longer scans, indexes or reads anything in the
  background (Stars, Keywords, Search, Recent, Contents, Files, Device, Clock…), and is left out of
  **↻ Refresh all**. Expand it and it loads at once. Clips, To-do and Relay still show their count in
  the header. The note headings are only kept up to date when an expanded Contents block, or an
  expanded Search block with headings, needs them.
- The background reading of note headings now stops as soon as you close the dashboard, and resumes
  where it left off at the next open.
- Adding a clip with handwriting recognition no longer triggers a full refresh of every block in the
  background: only the clip lists update.
- The Search block refreshes its file list every 15 minutes (was 5); **↻** on the block updates it
  at once.
- **Debug log:** new `[power]` lines (battery, time the device stayed awake, processor time used),
  written when the dashboard opens and closes, to help investigate battery reports.

### Fixed
- Settings → Sections on smaller screens (Nomad): block names were cut to "…" beside their buttons.
  When a column is too narrow, the name now sits on its own line above the buttons.

---

## v2.4.3 — 2026-12-06

### Improved
- New thank-you note to Ko-fi supporters at the bottom of the settings.

---

## v2.4.2 — 2026-12-06

### New
- **Calendar block.** This month at a glance: today marked, weekends greyed, optional week numbers
  (ISO or US), week starting on Monday, Sunday or Saturday (or automatically from the region), day
  names as one letter or short name. **◀ ▶** browse the months; tap the month name to come back to
  today. Choose what a tap on the calendar opens: the Supernote Calendar app, another app, a note or a
  folder, or nothing.
- **Calculator block.** A keypad with + − × ÷, parentheses, **√** (square root) and **^** (power), %,
  and a short history. **→ 42** pastes the result onto the note open behind the dashboard, and
  **→ 12 × 3,5 = 42** pastes the whole calculation, as an editable text box. Decimal comma or dot.

### Improved
- **The bubble remembers where you put it**, even after restarting the Supernote.
- **Relay tasks is no longer beta.**

### Fixed
- **Opening a file with no note open behind the dashboard** (opened over the home screen, Settings or
  another app) could do nothing at all: it now opens another way. Opening the note you are already in,
  on another page, now goes to that page. Both fixes come from
  [SuperHubOne](https://github.com/weedwhitesandwine/SuperHubOne) 1.2.2, thanks!

---

## v2.3.4 — 2026-11-23

### Fixed
- **Debug log set to Off really writes nothing**, including the few lines at start-up, and
  costs nothing while it is off.
- The debug log can no longer contain a note's file path when a note can't be read.
- **First scan with the Notes app closed is faster** (no more useless request per note).
- **Relay tasks**: an impossible due date or a duplicated task/list in the file no longer
  breaks the display, and the block no longer stays on "reading Relay tasks…".

---

## v2.3.3 — 2026-11-23

### Fixed
- **Starred notes no longer vanish.** When the Notes app wasn't open, the Supernote refused to
  list a note's stars, and that refusal was remembered as "no stars": the note dropped out of
  the Stars block until you edited it. Stars are now read straight from the note file (faster,
  and it works with the Notes app closed), and a refusal is never remembered. Your first scan
  after updating reads every note once.
- **Apps open like from the home screen.** An app that is already running is brought back
  instead of being restarted (Atelier could crash).
- **Note Clips / To-do could show up empty** when both blocks loaded at the same moment, and a
  clip captured during that moment could replace the saved list. Fixed.
- **Title search and Contents** no longer re-read your whole library now and then (a
  start-up race made every note look modified).

### Changed
- **Relay tasks** shows when the file reached your Supernote and when the block last read
  it, so you can tell "Relay hasn't exported" from "sync hasn't delivered it yet".
- **Faster dashboard.** Several start-up delays are gone (the fixes above, plus fewer repeated
  reads); the dashboard now shows in about a second.
- The debug log notes what is slow (timings and counts only, never note content), and stays
  quiet when everything is fast.

Thanks to weedwhitesandwine (SuperHub) for the star reader and the app-launch fix.

---

## v2.3.1 — 2026-11-21

### New
- **Relay tasks: fold a group.** Tap a list's header (or Overdue, Today…) to fold or unfold it; the
  block remembers what you folded.

---

## v2.3.0 — 2026-11-21

### New
- **Relay tasks block (beta), made with the author of Relay.** If you use the
  [Relay](https://relay.kioku.uk/) app on your Mac, this block shows your Supernote to-dos on the dashboard, grouped by due date or by list, with
  Open / Done tabs. Tap a task made from a note to open that note on its page. Read-only and
  offline: the plugin only reads the file Relay syncs to `MyStyle/Plugins/Relay/relay-tasks.json`.

---

## v2.2.1 — 2026-11-01

### Changed
- **The debug log has moved** to `MyStyle/Plugins/Dashboard/SuperDashboard_log.txt`, next to your
  settings, instead of the root of `MyStyle`. You can delete the old `MyStyle/dashboard-log.txt`
  and `dashboard-log.old.txt` yourself; the plugin is not allowed to delete files.

### New
- **Turn the debug log off:** Settings → Diagnostics → Debug log.

---

## v2.2.0 — 2026-10-24

### New
- **Corners.** Keep your design's rounding, make every block **square**, or set your own radius
  (Look → Corners). The design previews follow live.
- **Fold notebooks in Stars and Keywords.** Tap a notebook's name to fold or unfold its stars or
  keywords; it stays that way. Notebooks can also start folded, for a compact list of notebooks.

---

## v2.1.29 — 2026-10-24

### New
- **Full-width blocks.** With 2 or 3 columns, any block can span the whole width, above or below the
  columns (block 🔧 → **Width**): handy for a search bar or a clock across the page (thanks
  @cchrysostomou, #3).

---

## v2.1.27 — 2026-10-24

### Fixed
- **Keywords "Group by: Keyword" now works in the Inline view**: each line shows the keyword, followed
  by a chip per note and page. It used to stay grouped by note (thanks @BradleyMoore, #4).

---

## v2.1.26 — 2026-10-24

### Fixed
- **The debug log no longer contains what you wrote.** Captured OCR text, automatic labels and
  recognised note headings are now logged as counts only (thanks to @kleleu69 for the report and
  fix). Logs written by older versions are not removed; see the user guide's *Support* section.

### Changed
- The plugin can now also be built on Windows (contributed by @kleleu69).

---

## v2.1.25 — 2026-10-11

### Fixed
- **A pasted handwriting clip stays selected**, like with the official Sticker plugin, so you can drag it
  into place right away, even when you pasted it over existing writing. Its **↩ source** link now lands
  right under it.

---

## v2.1.23 — 2026-10-10

### New
- **SD card support.** Shortcuts, the Files block and every folder picker can now reach files on an SD
  card (**Internal | SD card** at the top of the browser). Recent includes the card's files, and Search
  can include them too with the new **"Also search the SD card"** option (off by default).
- **Two heading-index buttons**, in both the Search and Contents settings: **↻ Update heading index**
  (only re-reads what changed, takes seconds) and **⟲ Re-index all** (re-reads everything), with a
  progress counter.

### Fixed
- **Contents shows the right heading.** A heading could show the wrong text (for example a date written
  above it), or the same title twice after inserting a page.
- **Recent follows what you open.** A file you opened now moves to the top and the rest of the list
  slides down, instead of being replaced by the next one.
- **Updating the heading index is fast again** and no longer re-reads your whole library; progress is
  kept if the plugin is interrupted.
- Typing a custom block height no longer redraws the block at every keystroke.

---

## v2.1.9 — 2026-10-04

### Fixed
- **Search is fast again.** With note-title search on, typing the first letter froze the dashboard for
  1.5–2.5 s on a device with a couple of thousand headings. The first letter now shows results in
  about 0.3 s, and later letters are near-instant.
- **The dashboard no longer closes by itself right after you open it.** After opening a PDF (or
  another document) from the dashboard, the next tap on the bubble opened the dashboard and closed it
  again a second later, so you had to tap twice. It now stays open.

### Changed
- Searches of one or two letters show the top 12 results per group (instead of 40), so the list
  appears quickly; type a third letter for the full list.
- The on-device debug log (`MyStyle/dashboard-log.txt`) no longer stops recording once it is full:
  it now rolls over to `dashboard-log.old.txt`.

---

## v2.1.3 — 2026-09-26

### Fixed
- **The bubble no longer disappears when you add a clip or a to-do from a note.** Those buttons run
  without opening the plugin, and the host's teardown after the press was taking the floating house
  with it; the bubble is now put back after every capture.

### Changed
- **Exact block heights.** Besides Short / Medium / Tall, a block (and the **Empty** spacer) can take a
  **custom height in pixels** — type it, or nudge it with **−** / **＋**.
- **The Empty block now has its own ⓘ help**, like every other module.

---

## v2.1.1 — 2026-09-20

### Changed
- Shorter, more readable **"About this plugin"** description. No functional change from v2.1.0.

---

## v2.1.0 — 2026-09-20

### New
- **Clip and capture to-dos from PDFs and EPUBs.** Two ways: **lasso your handwritten annotations**, or
  **select printed text** and tap the button in the document's selection toolbar. Both file into the
  dashboard with a **↩ source** backlink to the page (a text selection is stored as a text clip, no
  thumbnail).

### Changed
- **Distinct toolbar icons** for the two capture buttons: scissors for **Dashboard Clip**, a checkbox for
  **Dashboard To-do**, so they're easy to tell apart in the lasso and selection toolbars.
- **PDF / EPUB captures are dashboard-only**: nothing is drawn on the document (a PDF can't take the
  plugin's tick-box or "#N" handle), and a PDF/EPUB to-do is ticked in the dashboard, with no on-page mark
  and no live note sync. On-page marks and two-way ticking remain a notes feature.

---

## v2.0.2 — 2026-09-20

### New
- **To-dos.** A dedicated **To-do** block, plus a second lasso button **"Dashboard To-do"** (the clip
  button is now **"Dashboard Clip"**). Lasso a task in a note and it's captured with a **tick-box** and a
  **"#N"** tag drawn on the note. Check it **in the dashboard** and the ✓ is drawn on the note; check it
  **by hand** on the note and, on **↻ Check notes** / **Refresh all**, the dashboard picks it up
  (replacing your mark with its own so it can be cleared again). Open / Done tabs, grouping by note,
  label filters, and **Clear done**; finished tasks are kept and don't count against the 200 cap. If a
  marked area is cut to another page or note, an on-demand search finds its "#N" again.
- **Contents block.** An outline of the **current note's headings**; tap one to jump to its page. Titles
  are OCR'd once and cached per page (unchanged notes are instant; only edited pages are re-read).
  Converted (typewritten) titles and headings from older notes are included.
- **Search note titles.** The Search block can also match note headings (`title:`), sharing the Contents
  index. Enable it per block; notes you change are re-indexed when you open the dashboard.
- **More Recent items.** The Recent block now offers **4 / 8 / 12 / 16 / 20** (was 3 / 5 / 8).
- **Paste clips & to-dos as native ink.** A handwriting clip now pastes back as **editable strokes**
  (the original vector "sticker"), not a flat image: you can move, resize and even edit it like anything
  you wrote, with no more shrink-on-move. (Older clips captured before this update still paste as an
  image.)

### Improved
- **In-app help.** In Settings → Sections, each block has a **ⓘ** with quick, precise help on its options.
- **Settings "Look" page** is grouped into collapsible cards (Layout & theme, Text & font, Note capture,
  Scanning) instead of one long list.
- **Faster dashboard open**: the Contents outline loads after the other blocks and only re-reads pages
  you changed.
- The handwriting-clip **twin paste** (which stops a lone pasted image from shrinking as you move it) is
  now always on; it's a fix, so it's no longer a setting.

---

## v1.8.21 — 2026-09-09

### Improved
- **Stars, "Text" line preview: typewritten lines are read directly.** When a star
  sits on a line you typed (or handwriting you converted to text), that text is now
  read straight from the note instead of being OCR'd. It shows as exact, legible
  text rather than falling back to an image that shrank to nothing in a two-column
  layout. Handwriting is still OCR'd, with the image as a fallback.

### Fixed
- **Renaming a block now saves when you handwrite the name.** The title field saves
  as you type, not only on "Done" or when you tap away, so a handwritten name that
  the device converts to text is no longer silently lost.

---

## v1.8.20 — 2026-09-08

A large **Note Clips** update.

### New
- **Paste a clip back into any note**, in one tap. Handwriting is inserted as an
  image, an OCR'd clip as an **editable text box**; both centred, each with a small
  **"↩ source"** link back to where it came from.
- **Backlinks follow the page.** Reorder the source note's pages, or move the page
  to another note, and tapping the clip still lands on the right page.
- **OCR clips to text** (optional). Recognition runs in the background right after
  capture, so it never slows down the capture itself. Each Clips block shows
  **Handwriting**, **OCR text**, or **Both**, and pasted text uses a font and size
  of your choice, including your MyStyle fonts.
- **Auto-label by underlining.** Underline a word (or several) with the straight-line
  tool while clipping and each becomes a label, on-device.
- **Per-clip cards**, collapsible: a header with the source note, page and labels; a
  body with the content and the actions.
- **Live label filter** in the block header, chips combining with OR, plus a grey
  **no label** chip.
- **Sort and group** by Newest / Oldest / Label / Note.

### Changed
- The lasso button is now **"Clip to Dashboard"**, and it no longer greys out when
  the selection contains a shape or a straight line.

### Fixed
- Pasted clips no longer distort when moved, pasted OCR text boxes appear at the
  right size immediately, the first-render image smear on e-ink is gone, and
  underline label capture handles capitals, ascenders and descenders without
  pulling in text from the line below.

---

## v1.6.7 — 2026-09-02

A large feature release.

### New
- **Note Clips.** Lasso anything in a note and pin it to the dashboard as a labelled
  thumbnail that links back to its exact source page. Filter by folder or label,
  sort, size, and optionally draw a grey or black frame on the note.
- **A much richer Clock.** Extra time zones dialled in with +/- offsets (including
  half-hour zones), ISO or US week numbers, optional date, and several faces
  including a bundled 7-segment **Digital** style.
- **Name search.** A Search block over file and folder names plus scanned keywords,
  with a compact query grammar: `"phrase"`, `=exact`, `a|b`, `!not`, `f:folder`,
  `kw:`, `star:`, `type:`, `approx:`.
- **Device status**: battery, free storage (internal and SD card), and a library tally.
- **File browser** block, **1/2/3 columns** with masonry or fixed-height flow,
  **collapsible** blocks, a **MyStyle font** picker, and nine designs.

---

## v1.0.2 — 2026-09-01

### Fixed
- **The bubble appeared as a black square** on some e-ink devices (reported on
  Manta). The overlay window is now translucent, so the rounded chip shows the page
  behind its corners as intended.

---

## v1.0.1 — 2026-08-30

### Fixed
- **The bubble was too large** on 300 dpi devices (Manta, Nomad), about 1 cm wide.
  The house icon is sized in SP again, so it follows the device font-size setting
  and the chip is back to roughly 6-7 mm.

---

## v1.0.0 — 2026-08-27

First release under the name **SuperDashboard**: a configurable, always-available
dashboard reached from a draggable house bubble, built from shortcuts, recent files,
stars, keywords and app launchers. Fully offline.

### New
- Support for **Chauvet 3.29.43** (Manta / Nomad) and **2.26.40** (A5 X / A6 X) and
  their new plugin **permission system**.
- Renamed to SuperDashboard, with a new **house logo** and a cleaner bubble drawn
  natively so it stays crisp on e-ink.
- Files open **on the target page** from stars, keywords and shortcuts.
- Removing the plugin **clears its bubble** automatically, instead of stranding it.
- **Recent** falls back to recently-modified notes and documents on firmware where
  the device's own recent list is outside the plugin sandbox.

> Earlier builds were published as **Dashboard v0.x** for pre-Chauvet-3.29.43
> firmware. They are not covered by this changelog.
