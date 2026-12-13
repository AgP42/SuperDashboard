# SuperDashboard (Supernote plugin)

A configurable, always-available dashboard for Supernote e-ink devices. Its face is a draggable
**bubble** (the house logo) that floats over everything; tap it to open the dashboard, drag it to move
it (or open it from the plugin's toolbar button). You compose the dashboard yourself from **modules**,
in 1, 2 or 3 columns (any block can also span the full width, on top or at the bottom), in the design
and font you like, down to the text weight and the spacing. It runs **fully on-device and offline**:
no account, no network.

SuperDashboard has a sibling: **[SuperHubOne](https://github.com/weedwhitesandwine/SuperHubOne)** by
weedwhitesandwine, a lighter take built from this code, with ideas that come back here (2.4.2 includes
two of its fixes). Go check it out!

![The dashboard](docs/img/dashboard-hero3.png)

📄 **[Quick start guide](docs/SuperDashboard-quick-start.pdf)** (5 pages, PDF) ·
📖 **[User Guide](USER_GUIDE.md)** (full walkthrough: install, configuration, every module, tips) ·
⬇ **[Latest release](../../releases/latest)**

## Modules

- **Shortcuts**: open a folder, note, PDF or EPUB in one tap.
- **Files**: a small in-dashboard file browser.
- **Search**: file & folder names, keywords, and note headings, with a compact query grammar.
- **Contents**: the current note's headings as a tappable outline; tap one to jump to its page.
- **Recent**: your recent notes and documents, typed documents (.docx) included, also on an SD card;
  all of them, notes only or documents only.
- **Stars**: five-star pages from a scan, grouped by note, with optional line previews.
- **Keywords**: note keywords as tappable chips, each opening its note on the right page.
- **Clock**: time, date, week number and extra time zones, in a choice of faces.
- **Device**: battery, free storage and a library stats line.
- **Apps**: launchers for your device apps.
- **Note Clips**: snippets you lassoed from notes (or PDFs / EPUBs, or selected PDF text), as labelled
  thumbnails you can paste back as native ink or editable text.
- **To-do**: tasks captured the same way; a note task gets a tick-box you check from the dashboard or by
  hand, a PDF / EPUB task is dashboard-only.
- **Relay tasks**: your Supernote to-dos, exported by the [Relay](https://relay.kioku.uk/) Mac app,
  grouped by due date or list (each group folds); tap one made from a note to open that note on its
  page. Made together with Relay's author, [u/stuffimadeuk](https://www.reddit.com/user/stuffimadeuk/);
  get Relay at **[relay.kioku.uk](https://relay.kioku.uk/)**. The plugin only reads the file Relay syncs,
  so it stays offline.
- **Calendar**: this month, with week numbers and Monday/Sunday start. Tap a day, a week number or the
  month name to open its daily, weekly or monthly note, made for you when there's none yet; or tap it to
  open the Calendar app, a note or a folder.
- **Quick create**: big buttons that each make a new note, Atelier drawing or typed document in its own
  folder, named your way (`{date}`, `{week}`, `{folder}`…), with its template, recognition and
  orientation.
- **Calculator**: a keypad with √ and powers; paste the result (or the whole calculation) onto your note.
- **Empty**: a spacer to line columns up (preset or exact px height).

| New in 2.6: Quick create | New in 2.6: daily, weekly and monthly notes |
|---|---|
| ![Quick create block](docs/img/mod-quick.png) | ![Calendar block](docs/img/mod-calendar.png) |

Blocks arrange in 1 / 2 / 3 columns (masonry or fixed height), collapse to their title, and each has an
**ⓘ** help button in Settings. **Look** sets the design (9 of them), corners, line weight, spacing
between and inside blocks, list row spacing, text and title size (presets or exact px), font (yours,
from `MyStyle/fonts`), text and title weight and title alignment; the clock can have its own font. The **[User Guide](USER_GUIDE.md)** explains how every module works and
how to configure it.

## Install

Download the `.snplg` from the **[latest release](../../releases/latest)**, copy it into your device's
**`MyStyle`** folder, then on the device **Settings -> Apps -> Plugins -> Choose Installation Package**.
SuperDashboard declares **no INTERNET permission**; on first run it asks once for **file access**
(READ/WRITE) to scan and open your files and save its settings. Full install and permission details are in the [User Guide](USER_GUIDE.md).

## Build from source

```bash
source ../env.sh                    # JDK 21 + Android SDK on PATH
./buildPlugin.sh                    # -> build/outputs/SuperDashboard.snplg
# install on device: Settings -> Apps -> Plugins -> Choose Installation Package (pick the .snplg)
```

Capabilities validated on A5X + Manta are written up in `docs/FINDINGS.md` and the `supernote-plugin-dev`
skill under `.claude/skills/`.

On Windows, with Node.js, JDK 17 or newer and the Android SDK installed:

```powershell
npm.cmd ci --ignore-scripts --no-audit --no-fund
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk" # adjust for your SDK installation
.\buildPlugin.ps1 # release native code, ARM64; build\outputs\SuperDashboard.snplg
```

The Windows build defaults to `Release`, selects only that variant's custom native package,
and stops if native compilation or packaging fails. Use `-BuildVariant Debug` only for development;
do not deploy a debug build for regular use. The internal `app.npk` is loaded by PluginHost, not
installed as a standalone APK. USB-copy the `.snplg` into `MyStyle`, then use the device's plugin
installer; copying alone does not activate the plugin.

## Thanks

- **[SuperHubOne](https://github.com/weedwhitesandwine/SuperHubOne)**, a home screen for Supernote
  built from SuperDashboard: SuperDashboard 2.4.2 takes two of its fixes for opening files (opening a
  file with no note open behind the dashboard, and opening the note you're already in on another page),
  and Quick create and calendar notes take its way of making notes and documents.
- **[Relay](https://relay.kioku.uk/)** by [u/stuffimadeuk](https://www.reddit.com/user/stuffimadeuk/),
  for the Relay tasks block, made together.

## Support

SuperDashboard is made by a Supernote user, on evenings and weekends, with expensive Claude tokens. A big
thank you to those who have already supported my work on Ko-fi: it keeps me motivated to maintain it and
keep adding new features. If you use it every day, please consider a small donation:
https://ko-fi.com/agp42
