/**
 * Short, on-device help for each module, shown from the ⓘ in the Settings ->
 * Sections step. Keyed by Zone type. Three parts: what it does, how to configure
 * its options, and an optional "good to know". The full user guide (with
 * screenshots) is on GitHub; this is the quick, precise version.
 */
export interface HelpEntry {
  title: string;
  what: string;
  how: string;
  good?: string;
}

export const HELP: Record<string, HelpEntry> = {
  shortcuts: {
    title: 'Shortcuts',
    what: 'One-tap openers for the folders, notes, PDFs and EPUBs you use most; each opens on its saved page.',
    how: 'Add with the "+" (a browser: tick several items, then Save). Reorder with ▲▼, remove with ✕. Layout: List, Grid (tiles) or Inline (wrapping chips).',
    good: 'With an SD card inserted, the browser shows "Internal | SD card" at the top, so shortcuts can point to the card too.',
  },
  nav: {
    title: 'Files',
    what: 'A file browser inside the dashboard: walk your folders and open any note or document without leaving it.',
    how: 'Root folder: tap "✎ set" to choose where the browser starts (default /Note).',
  },
  search: {
    title: 'Search',
    what: 'Finds file & folder names, keywords, and (optionally) note headings; tap a result to open it on its page.',
    how: '"Also search note titles": On to include headings, then tap "↻ Update heading index" once. Scope: add folders to limit the search, or leave empty for the whole device. "Also search the SD card" (off by default) adds the card.',
    good: 'Grammar under the box: "phrase", =exact, a|b, !exclude, f:folder, kw:, title:, star:, type:note|pdf|doc|folder, approx:. "↻ Update heading index" only re-reads what changed (seconds); "⟲ Re-index all" re-reads everything (slow; use it if a heading looks wrong).',
  },
  relay: {
    title: 'Relay tasks',
    what: 'Your Supernote to-dos, as exported by the Relay app (macOS, by u/stuffimadeuk); tap a task made from a note to open that note on its page.',
    how: 'Group open tasks by: Due date (Overdue, Today, Tomorrow, Next 7 days, Later, No date) or List. Task notes: Hide / Show. Open / Done tabs; tap a group’s header to fold / unfold it (remembered); ↻ re-reads the file.',
    good: 'Read-only and offline: the plugin only reads MyStyle/Plugins/Relay/relay-tasks.json, which Relay delivers through Supernote Cloud sync (tick MyStyle in the sync folders). The header line says how old the export is; if the file is briefly missing during a sync, the last good copy is shown.',
  },
  toc: {
    title: 'Contents',
    what: 'An outline of the headings in the note open behind the dashboard; tap one to jump to its page.',
    how: '"Indent by title level": Off = flat list; On indents each heading by its Supernote title style, mapping Style 1 (black), 2 (gray/white), 3 (gray/black), 4 (shadow) to levels 1-4.',
    good: 'Headings are OCR’d once per note and cached, so unchanged notes are instant. Converted (typewritten) and older-note headings are included. "↻ Update heading index" / "⟲ Re-index all" refresh the whole library by hand.',
  },
  recent: {
    title: 'Recent',
    what: 'Your recent notes and documents, newest first, including those on an SD card.',
    how: 'Show: All, Notes or Documents (add one Recent block for notes and another for documents if you like). Count: 4, 8, 12, 16 or 20. Layout: List, Grid (tiles) or Inline (wrapping chips).',
    good: 'On Chauvet 3.29.43 / 2.26.40+ the system’s recently-opened list is outside the plugin’s sandbox, so Recent combines files you modified with files you had open behind the dashboard.',
  },
  stars: {
    title: 'Stars',
    what: 'Every starred (★) page from the last scan, grouped by note.',
    how: 'Folders to scan: add some, or leave empty for the whole device. Note order: By date / By name. Line preview: Off, Image, or Text (OCR the line, image if it fails). "Allow deleting a star": On adds a ✕★ to remove a star from the note (keeps the text).',
    good: 'Tap a notebook’s name to fold / unfold its stars (remembered); "Notebooks: Folded by default" gives a compact list of notebooks. Image/Text previews make the scan slower; scanning is incremental, so later refreshes are fast. Rescan with the ↻ in the block header.',
  },
  keywords: {
    title: 'Keywords',
    what: 'Your notes’ keywords as tappable chips; each opens its note on the right page.',
    how: 'Folders to scan (empty = whole device). Note order: By date / By name. Group by: Keyword or Note. View: List, Inline or By folder. "+ Keyword" limits the block to chosen ones; "Show all" clears the filter.',
    good: 'When grouped by note, tap a notebook’s name to fold / unfold its keywords (remembered); they can also start folded.',
  },
  clock: {
    title: 'Clock',
    what: 'Time, date, week number and extra time zones, in a choice of faces.',
    how: 'Style: Large, Compact, Weekday, Jumbo, Digital (7-segment) or Stamp. Time format: 24- or 12-hour. Date: Show/Hide. Week number: Off, ISO (Mon) or US (Sun). Region format sets date order and names. "+ add time zone": label + offset with - / + (½ adds 30 min), up to 6. Font: the dashboard\'s or a MyStyle font, for this clock only. Time weight: Light, Normal, Medium or Bold (the Digital style keeps its 7-segment time).',
    good: 'A live preview updates as you change the options.',
  },
  status: {
    title: 'Device',
    what: 'Battery, free storage and a library stats line.',
    how: 'Toggle each line independently: Battery, Free storage (internal + SD card), and Stats (counts of notes, PDFs, stars, keywords).',
  },
  apps: {
    title: 'Apps',
    what: 'Buttons that launch device apps (ToDo, Calendar, Files, or any installed app).',
    how: 'Add with "+ Apps" (tick from Supernote apps or "Show all apps", then Save). Reorder with ▲▼, remove with ✕. Layout: Inline (wrapping), Grid (tiles) or List.',
  },
  clips: {
    title: 'Note Clips',
    what: 'Snippets you lassoed from notes with "Dashboard Clip", as labelled thumbnails; tap one to jump to its source, or paste it back into a note.',
    how: 'Layout: Grid or List. Thumbnail size: Small / Medium / Large. Sort: Newest, Oldest, Label, or Note (groups clips under a per-note header). Display: Handwriting, OCR text, or Both. Filter by source folders and/or labels (empty = all).',
    good: 'Display OCR/Both needs "OCR text" on in Look : Note capture. "Paste Ink" drops the clip back as editable strokes; underline a word while clipping to auto-label it.',
  },
  todo: {
    title: 'To-do',
    what: 'Tasks you lassoed with "Dashboard To-do"; each is marked on the note with a tick-box and a #N tag.',
    how: 'Open / Done tabs, "↻ Check ticked to-dos" (pull the checks you drew by hand, from every note) and "Clear done". Layout, Thumbnail size, Sort, Display and the folder / label filters work like Clips.',
    good: 'Tick in the dashboard to draw the check on the note; or tick it by hand on the note and it shows as done here after "↻ Check ticked to-dos". Un-checking is done from the dashboard. You can also move a marked to-do around, even to another page or note: the plugin finds it again by its #N tag.',
  },
  calendar: {
    title: 'Calendar',
    what: 'This month at a glance: today marked, weekends greyed, optional week numbers. ◀ ▶ browse the months; tap the month name to come back to today.',
    how: 'Week starts on Auto (from the region), Monday, Sunday or Saturday. Week numbers: Off, ISO (Europe) or US. Day names: one letter or short name. Today: filled, circle or underlined. Weekends grey or not; previous/next month days shown or hidden. Region format sets the month and day names. Notes from the calendar: Daily notes (tap a day), Weekly notes (tap a week number) and Monthly notes (tap the month name), each On or Off with its own settings. A tap opens that day\'s, week\'s or month\'s note, or makes it right away; a dot shows the ones that have a note. Each is made with the same settings as a Quick create note: folder (optionally one sub-folder per month, such as 2026_12, or per year, 2026, for weekly and monthly notes), name built from the date ({date}, {day}, {week}, {yyyy}, {mm}, {dd}, {folder}), template, handwriting recognition and orientation. Defaults: Note/Daily {date}, Note/Weekly {yyyy}-{week}, Note/Monthly {yyyy}-{mm}. A week counts as its Thursday ({week} is its ISO number), a month as its 1st. With daily notes off, a tap on the days does nothing or opens a shortcut (the Supernote Calendar app, another app, a note or a folder).',
    good: 'The calendar always shows 6 weeks, so the block keeps the same height every month. ISO week numbers stay right even with a Sunday start. Calendar notes are found by name: a dot marks the ones that exist; renaming a note, or changing the name, means it isn\'t found any more. That is why their name can\'t use {stamp} or {time}. They are also only looked for where a new one would go: after changing the folder or "a folder per month / year", the notes made before lose their dot until you move them. With Monthly notes on, the month name no longer goes back to this month: the ↺ next to it does.',
  },
  quick: {
    title: 'Quick create',
    what: 'Big buttons that each make a new note, Atelier drawing or typed document (.docx) in its own folder, named the way you choose: a "Daily", a "Meeting", a "Sketch"…',
    how: 'Add a button with ＋ Note, ＋ Drawing or ＋ Document, then 🔧 to set it up: label, icon, folder (optionally one sub-folder per month, such as 2026_12) and name. The name can use {stamp} (20261211_220039, the Supernote\'s own default), {date} (2026-12-11), {time} (2200), {day} (Fri), {week} (W50), {yyyy} {mm} {dd} (2026 12 11) and {folder} (the folder\'s name). A note also has its template, handwriting recognition and orientation. A tap shows the name and folder: change either (Change folder), then Create; or set the button to create right away. Layout: Icons, List or Inline.',
    good: 'A drawing opens Atelier\'s own "new drawing" screen in the folder: Atelier asks for the name and the canvas size. If the name is already taken, the button opens that file (handy for a note of the day) or makes "name (2)": your choice per button. The block reads nothing until you tap it.',
  },
  calc: {
    title: 'Calculator',
    what: 'A simple calculator whose result you can paste onto your note.',
    how: 'Keys: + − × ÷, ( ), √ (square root: √9, √(2+7)), ^ (power: 2^3), % and ⌫ / C. "=" shows the result; an operator then goes on from it, a digit starts a new calculation. Tap a line of the history to bring it back. "→ 42" pastes the result, "→ 12 × 3,5 = 42" the whole calculation, as a text box on the note open behind the dashboard. Decimal separator: Auto, comma or dot.',
    good: 'Percent works like a pocket calculator: 100 + 10% = 110, 200 × 10% = 20. −2^2 = −4 and 2^3^2 = 512, as on scientific calculators. The pasted text uses the size and font of Look → Note capture. Paste only works on a note (not a PDF).',
  },
  spacer: {
    title: 'Empty',
    what: 'A blank block: it reserves vertical space, pushes the blocks below it down, and lines the columns up with one another.',
    how: 'Height: Short (190), Medium (300), Tall (430), or Custom px — type the exact height (20-3000) or nudge it with - / +.',
    good: 'It has no title and no fold arrow. Its height applies in Masonry flow too, unlike the other blocks, where the set height only applies in Fixed flow.',
  },
};
