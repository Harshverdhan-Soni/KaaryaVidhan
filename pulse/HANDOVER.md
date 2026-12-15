# Project Pulse + KaaryaVidhan Work Log: full context and handover

> **Since 16 Dec 2026 Pulse lives in the KaaryaVidhan repo under `pulse/`.** Installer: `pulse/releases/Project Pulse v1.6.0/Install.bat`, one step for new and existing PCs (see `INSTALL.md`). Paths below that point to `C:\Widgets\Project_Pulse` describe the old standalone repo, kept as it was.

**State as of 16 Dec 2026:** Project Pulse **v1.6.0** syncs with **KaaryaVidhan** (Employee ID + PIN) by default; the Firestore Work Log path stays selectable until Work Log is retired (KaaryaVidhan integration Phase 5). The Work Log web page (`index.html`, 7 Dec build) is still in production use.
Read this first. It is the context needed to continue work without the original chat.

---

## 1. What the two apps are

| | **KaaryaVidhan Work Log** (web) | **Project Pulse** (desktop) |
|---|---|---|
| Purpose | Daily log, weekly planning, official weekly report | Always-on-top widget: what to work on NOW, quick logging, commitments |
| Built as | One self-contained HTML file, plain JS, no build step | Electron 33 app (Windows), plain JS renderer |
| Data | Firestore, project **`work-log-ledger`**, one document per user: `trackers/{uid}` → field `state` | Local JSON (`%APPDATA%\Project Pulse\pulse-data.json`), synced to the same Firestore document |
| Sign-in | Email + password (Firebase Auth) | Same account. The password is typed once and never stored. Only the Google refresh token is kept, encrypted with Windows safeStorage, in `config.json` |
| Hosting | Netlify, manual upload of `index.html` (`kaaryavidhanworklog.netlify.app`) | Installed per user under `%LOCALAPPDATA%\ProjectPulse\Project Pulse` |

**KaaryaVidhan** (React app in its own repo, Realtime Database project `kaarya-tracker`) is a separate, multi-user task tracker.
The Work Log and Pulse do **not** share data with it yet. See section 9 for the proposed merge.

---

## 2. Repos and folders

| What | Where |
|---|---|
| **Pulse + Work Log repo** (this repo) | GitHub `Harshverdhan-Soni/Project_Pulse` · local `C:\Widgets\Project_Pulse` (the repo root is this folder; release builds sit beside the source and are ignored) |
| **KaaryaVidhan repo** (React, separate) | GitHub `Harshverdhan-Soni/KaaryaVidhan` · local `D:\My Data backup\Harshverdhan\Projects\KaaryaVidhan\kaarya` |
| Released Pulse builds (not in git) | `C:\Widgets\Project_Pulse\Project Pulse vX.Y.Z…\`: v1.4.0 is the latest full installer, v1.5.9 the latest update |
| Work Log upload copy | `C:\Widgets\Project_Pulse\worklogledgerfirebase10-progress-download\index.html` (upload this to Netlify) |
| Intro video | `C:\Widgets\Project_Pulse\KaaryaVidhan Video\KaaryaVidhan-Intro.mp4` |

```
C:\Widgets\Project_Pulse\   (tracked by git)
    README.md, HANDOVER.md, .gitignore
    pulse/                 Project Pulse source (Electron 33). npm install here
    worklog-web/index.html the Work Log web page. Source of truth; copy to the upload folder to deploy
    firebase/              firestore.rules + SETUP.md (Firebase project work-log-ledger)
    tests/                 Electron test harness with mock Firebase (section 7)
    tools/                 Install-Update.bat (update installer template), Join-and-Extract.bat (full installer)
    samples/               test spreadsheets for Excel import

    Everything else here (Project Pulse v* release folders, the video, zips, older
    worklogledgerfirebase10* copies, context .md files) is ignored: .gitignore
    ignores all by default and lists the tracked folders. Add new tracked
    top-level files or folders there with a `!/name` line.
```

## 3. Shared data model: the Firestore `state` object

One JSON object per user. The web page reads and writes it whole. Pulse changes it through small **operations** (section 4).

| Field | Contents |
|---|---|
| `projects[]` | `{id, name, designation, group, color…, activities[]}` |
| `projects[].activities[]` | `{id, name, objective, status, pct, active, baselinePct, baselineStatus, remarks, unplanned, due, deps, urgent, urgentAt, focus, dueHistory[]}` |
| `dailyLogs[]` | `{id, date 'YYYY-MM-DD', projectId, activityId, pct, status, hours (decimal), note, starAchievement}`. General notes have empty project/activity |
| `weekData{monday}` | Weekly Wrap-up rows per week (deliverables, progress, risks, planned next week, `autoDismissed`) |
| `plan` | `{order:[activityId], pin: activityId or null, at}`: ▲▼ order and the pinned NOW, shared by Pulse and the This Week tab |
| `commitments[]` | Weekly commitments (Pulse schema with Work Log ids), shared both ways |

Statuses: `Not Started`, `In Progress`, `Completed` (Pulse also has `On Hold`, sent to the Work Log as `In Progress`).
**Rules that must stay identical in both apps:**
- 100% ⇒ Completed. Progress above 0 is never Not Started (`pctStatus`).
- **Editing** a log entry sets the activity to the edited % and status.
- **Deleting** a log entry sets the activity to the **highest %** still logged, or to its baseline if none is left.
- Completing an activity removes it from the active list: ★ and urgent are cleared, and it leaves the pin and the order.
- The day target is **8 h on Mon–Fri**. Weekends have no target.

---

## 4. How Pulse syncs (`renderer/wl.js` + `worklog.js`)

- **Shadow diff → queue → flush.** `wlDiff()` compares Pulse data with a *shadow* (what the Work Log last held) and queues operations. `wlFlush()` sends them to `worklog.js` in the main process. There `applyOps()` reads the Firestore document, applies the operations and commits with the document's `updateTime` precondition, retrying on conflict.
- **Operations:** `addProject`, `editProject`, `addActivity`, `editActivity`, `log`, `editLog`, `delLog`, `plan`, `putCommit`, `delCommit`, `planned`.
- **Pull:** `wlPoll()` runs every 20 s, on startup, when the window gets focus, and on ↻ / F5. It first runs `wlDiff()`, so nothing local is left unsent, then `wlReconcile()` merges the remote state.
- **Protection:** operations being sent are marked `sent` and never merged into. Unsent edits win over the copy just fetched: pending activity patches, plan, commitments, and log edits and deletes.
- Pulse keeps 180 days of the Work Log's entries in `D.log`. Entries not tied to a Pulse activity (general notes) are kept in `D.wl.extraLogs` / `extraMins` for the Daily log tab and the hours meter.

---

## 5. Code map

**Pulse** (`project-pulse-source-v1.5.9.zip`)

| File | Role |
|---|---|
| `main.js`, `preload.js` | Window, tray, dock, IPC (`wl-*`, `sheet-open/save`, report save) |
| `worklog.js` | Firebase REST client and `applyOps()` (the only place Pulse writes the Work Log) |
| `kaarya.js` | KaaryaVidhan client (Realtime Database REST, `login` function → custom token). Same interface as `worklog.js`: reads your accepted tasks, plan and daily log in the Work Log's shape, and turns Pulse's operations into KaaryaVidhan's own writes (progress via `/updates`, C1 auto-approval, C3 corrections). `main.js` picks the client: `cfg.backend`, else `wl` if this PC is already connected to the Work Log, else `kv` |
| `store.js`, `zip.js`, `report.js`, `report/` | Local storage, zip writer, Word report from the official template |
| `kv-import.js` (also `renderer/`) | Shared Excel/CSV import module (also embedded in the web page) |
| `renderer/data.js` | Data model, ordering (`activeOrder`, `workOnNext`), due-date health, hours helpers (`dayMins`) |
| `renderer/app.js` | Card, clock, hours meter, Log progress form (minutes, ★ key achievement) |
| `renderer/dash.js` | Drawer tabs: This week, **Daily log**, Projects, History, Report, Settings, forms |
| `renderer/wl.js` | Work Log sync (section 4) and Daily log edit/delete (`dlogEdit`, `dlogDelete`) |
| `renderer/checkin.js`, `import.js`, `dock.*` | Check-ins, Excel import, corner dock |

**Work Log** (`index.html`, about 8,000 lines). Tabs: Daily Log, This Week, Projects & Activities, Weekly Wrap-up, Generate Report, plus the Dashboard view.
Key functions to search for: `renderDaily`, `dayMeterHtml`, `prefillNowActivity`, `afterActivityLogged`, `recalcActivityFromLogs`, `twActive` / `twNowThen` (This Week), `effRows` / `autoDeliverables` / `autoTargets` / `autoRisks` (Wrap-up), `wwrModel` / `wwrDocx` (official report), `KVImport` (import), `applyRemoteState` / `keepFormFields` (live updates).
The Gemini key is kept only in the browser (`localStorage` `kv-gemini-key`), never in Firebase.

---

## 6. Build and deliver

**Pulse**
```powershell
cd pulse
npm install
npm start                                   # run in development
npm pkg set version=1.6.0                   # bump for every release
npx electron-builder --win dir --x64        # → dist\win-unpacked
```
- **Update for users:** ship `dist\win-unpacked\resources\app.asar` with `Install-Update.bat`. It closes Pulse, keeps `app.asar.previous.bak`, copies the new file and restarts Pulse. This is safe because ASAR integrity checking is off in the Electron fuses.
- **New PC:** v1.4.0 full installer first, then the latest update.

**Work Log:** edit `worklog-web/index.html`, copy it to the upload folder, upload it to Netlify, and have users press Ctrl+F5. The Firebase web config in the page is public by design. Access control is `firebase/firestore.rules`: each user reads and writes only `trackers/{their uid}`.

---

## 7. Tests (`tests/`)

Two Electron harnesses drive the **real** apps:
- `runner2.js`: Pulse alone, with mocked screens.
- `runner3.js`: Pulse **and** the Work Log page against one mock Firebase. It also has a mock Gemini.

Each test is a list of steps run in Pulse, in the page (`'wl'`), or in the harness itself (to read or modify the mock state). Screenshots go to the output folder. See `tests/README.md` for how to run them and which test covers what.
Two known stale tests: `imp` still expects the old "create a new project on import" behaviour (removed on purpose). `wltw` seeds a commitment for a fixed week that is now in the past.

---

## 8. Standing decisions (do not change without asking)

- The KaaryaVidhan **logo colours are the brand**: never recolour it. Light theme: formal navy header with a saffron line. Dark theme: slate.
- Status colours: **In Progress yellow, Not Started red**.
- The weekly report follows the **official 12-section format**. Fields without information stay blank. It includes any activity with at least one Daily Log entry in the week.
- Time is entered in **minutes** (stored as hours). Target **8 h a day**, Mon–Fri.
- **Excel import never creates projects.** The template's Project column is a dropdown of existing projects only. There is no default-project option.
- The Log form starts on the **NOW** activity. The pill always says what just happened ("✓ … completed — next up").
- **Never store or send the Work Log password.** Pulse keeps only the encrypted refresh token.
- Deliver into new folders and don't overwrite original files. Pulse updates go out as `Project Pulse vX.Y.Z (update)`.

---

## 9. Open items and the proposed direction

- **Merge with KaaryaVidhan (proposed 7 Dec).** Rebuild as one app on KaaryaVidhan's foundation (React + Realtime Database, roles, approvals, rules) and bring in the Work Log's Daily Log, This Week, Wrap-up, report and dashboards. Map Work Log Project = KaaryaVidhan Group, and Work Log Activity = KaaryaVidhan Task.
- **Decisions still open:** what 100% means (auto-Completed vs KaaryaVidhan's owner sign-off), which sign-in to use, and whether the FLA reads reports in the app.
- **FLA and Centre Head monitoring** happens on KaaryaVidhan's central dashboard. The Work Log's rules keep each user's log private, so a shared view needs the merge or a reporting export.
- **Intro video:** `C:\Widgets\Project_Pulse\KaaryaVidhan Video\KaaryaVidhan-Intro.mp4` (53 s, male Indian voice). Source recordings are in the same folder.

---

## 10. Feature history (what was built, newest first)

| Version | Change |
|---|---|
| Pulse 1.6.0 | **Syncs with KaaryaVidhan**: sign in with Employee ID + PIN (Settings › Sync). Projects = your accepted KaaryaVidhan tasks, activities = their activities; logs go to KaaryaVidhan's Daily Log and move progress like the web app; NOW, ▲▼, ★, urgent, your own due dates and commitments go to your KaaryaVidhan plan. A project added in Pulse becomes a self-assigned task. What KaaryaVidhan's rules refuse (e.g. adding an activity to someone else's task) is dropped with a toast. A changed PIN signs Pulse out. PCs already on the Work Log stay on it until switched ("Switch to KaaryaVidhan"). Tests: `tests/kaarya-adapter.test.js` (node, KaaryaVidhan emulators), `steps/kv1.js` (runner2 with `PULSE_KV_TEST=1`) |
| Pulse 1.5.9 | **Daily log tab** in Pulse: browse by date, edit (%, minutes, status, note, ★) and delete entries; syncs as `editLog` / `delLog` |
| Pulse 1.5.8 | Fixed the hidden Log progress area (CSS class clash; meter classes renamed `dm-*`) |
| Pulse 1.5.7 + web | **Hours today vs 8 h** meter and Mon–Fri week strip, in both apps |
| web | Log form **pre-fills the NOW activity**; after completing it, the next activity is filled in and the pill explains it ("✓ X completed — next up, picked for you") |
| Pulse 1.5.6 | ★ **Key achievement** button in the log form |
| Pulse 1.5.5 | ↻ Refresh button, F5, refresh on focus, 20 s poll |
| Pulse 1.5.4 | **Minutes** box in the log form (sent as hours) |
| web | Deleting an entry keeps the activity at its **highest remaining %** |
| Pulse 1.5.3 + web | Removed the "Project for rows with no Project" import dropdown |
| Pulse 1.5.2 | Fixed sync not sending planning data on an idle start |
| Pulse 1.5.1 + web | **Import can't create projects**; template Project column is a dropdown of existing projects |
| up to 1.5.0 | Work Log sync, commitments, due-date planning, urgent / THEN / LIFO order, ▲▼, official 12-section report, Gemini-assisted wrap-up, dashboard, themes A (day) / C (dark), corner dock |

## 11. How to continue in a new chat

- Attach or point to this repo and say which part you are changing (Pulse, web page, or both).
- **Releasing Pulse:** bump `pulse/package.json`, build, then deliver `Project Pulse vX.Y.Z (update)\{app.asar, Install-Update.bat, project-pulse-source-vX.Y.Z.zip}`. Verify by md5.
- **Releasing the web page:** copy `worklog-web/index.html` to the upload folder (force overwrite) and upload to Netlify.
- Run the related tests (section 7) before every release; commit to this repo after, then `git push`.
- New release folders (`Project Pulse vX.Y.Z (update)`) go in this folder as before; git ignores them.
- KaaryaVidhan work continues in its own repo and chat. The merge plan is in section 9; until it happens the two systems share no data.
