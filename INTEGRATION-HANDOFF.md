# KaaryaVidhan — Integration Handoff & Continuation Context

*Self-contained handoff so a fresh chat (on any account) can continue the work.
Read `PROJECT.md` first (architecture, data model, deploy, hard-won lessons),
then this file. This supersedes the earlier `KaaryaVidhan-continuation-context.md`
and `Integration-brief-KaaryaVidhan-WorkLog-Pulse.md`.*

Last updated: 14 Dec 2026.

---

## 1. The goal in one line

Make **KaaryaVidhan** the single system: fold the **Work Log** (daily logging,
weekly planning, wrap-up, and the official 12-section weekly report) into
KaaryaVidhan as features, then switch **Project Pulse** (the Windows desktop
widget) to sync against KaaryaVidhan instead of its own Firestore, and finally
retire the standalone Work Log page. KaaryaVidhan (React + Vite + Tailwind +
Firebase Realtime Database + roles + rules + PIN auth) is the base everything
moves onto. **Integration status: decisions C1–C7 locked (15 Dec 2026); Phases 1–3 built.**

## 2. The three applications

| App | What it is | Stack / data | Repo |
|---|---|---|---|
| **KaaryaVidhan** | Multi-user task assigning/tracking for C-DAC CINE: roles (admin, manager, employee), tasks with activities, two approval gates, Pace Bar, dashboard | React/Vite/Tailwind, Firebase **Realtime DB** `kaarya-tracker`, `database.rules.json`, gen-2 Cloud Functions, PIN sign-in, Netlify | **`KaaryaVidhan`** |
| **KaaryaVidhan Work Log** (Daily Log) | Personal daily log, This Week planning, Projects & Activities, Weekly Wrap-up, official 12-section weekly report (Gemini-assisted) | One `index.html` (plain JS, ~8k lines), **Firestore** `work-log-ledger`, doc `trackers/{uid}.state`, Netlify (kaaryavidhanworklog.netlify.app) | `Project_Pulse` → `worklog-web/` |
| **Project Pulse** v1.5.9 | Windows desktop widget: NOW activity, quick logging (minutes, ★), daily-log edit/delete, commitments, 8h Mon–Fri hours meter | Electron 33, two-way sync with Work Log via Firestore | `Project_Pulse` → `pulse/` |

## 3. Repos & local folders

| Repo (GitHub: Harshverdhan-Soni) | Local folder | Contains |
|---|---|---|
| **`KaaryaVidhan`** | `D:\My Data backup\Harshverdhan\Projects\KaaryaVidhan\kaarya` | the KaaryaVidhan React app (work from here) |
| **`Project_Pulse`** | `C:\Widgets\Project_Pulse` | `pulse/` (Electron), `worklog-web/` (Work Log page), Firebase rules, tests, release tools |

Coordination rule: both the KaaryaVidhan chat and the Pulse chat commit to
`Project_Pulse`. Check `git log` there before touching Pulse. Each Pulse release
bumps `pulse/package.json` and adds a row to `HANDOVER.md §10`.

## 4. Current state of KaaryaVidhan (what already exists)

Built, deployed, in production: employee import (Excel, dry-run), PIN management,
task create/assign, the **Pace Bar**, accept/decline, locked progress sliders,
remarks, blocked flags, **manager assignment gate + Approvals**, **activity
completion validation**, add-member mid-task, reassign after deadline,
self-assign, templates, delete/reset (phrase + PIN), notifications (in-app +
push), PWA, full branding.

Added across recent sessions (all in `main`):
- **Groups** (functional area / project): per-task group, client-scoped
  visibility (admin → org-wide, manager → own team), `/groups` rule, Manage-groups
  modal (delete own unused groups), group auto-create on template import.
- **Templates**: carry a group; edit, copy (save-as), "Used" count; list/cards views.
- **Dashboard**: Cards/List view toggle (shared, persisted), pagination, search
  (title/desc/group/people), clickable stat-tile filters with gradient highlight,
  group + department + status filters, **group roll-up summary bar**
  (`GroupSummary`, dismissible) when a single group is filtered, **Projects
  overview** modal (`GroupsOverviewModal`), **Member-activities** bulk control.
- **Group roll-up maths**: `groupProgress` (activity-weighted) + `paceStatus` in
  `progress.js`.
- **Members can add activities** per-task toggle (creator/admin) + `/activities`
  rule allowing accepted members to add only when the flag is on; add-activity row.
- **Backdated tasks**: task-status selector New / Ongoing / Completed; the
  Completed path records historical tasks with per-activity contributors via the
  `createCompletedTask` Cloud Function (synthesises the `/updates` ledger). Edit
  task details can set the start date.
- **Remove declined member** (creator/admin) from the Team tab.
- **Dark theme** alongside light (CSS-variable tokens + `.dark`, header toggle,
  no-flash boot). Colour system documented in `THEME.md`.
- **Themed ConfirmDialog** replacing native `confirm()`.
- Logo acts as back/home; **Work Log header link** to the companion app; list
  state (filters/search/page/view) persists when opening and leaving a task.

Deploy channels (from `PROJECT.md §8`): frontend → `npm run build`, drag `dist/`
to Netlify. Rules → `npx firebase deploy --only database`. Functions → bump
`functions/package.json` version (mandatory) then `npx firebase deploy --only
functions`. Regions differ on purpose (RTDB `asia-southeast1`, callables
`asia-south1`, `pushOnNotification` trigger `asia-southeast1`).

Git note: companion-app download folders (`Project Pulse …/`,
`worklogledgerfirebase10-progress-download/`) are **git-ignored** on purpose —
they'll be merged into KaaryaVidhan incrementally, not committed as-is.

## 5. Concept mapping (confirm before building)

| Work Log / Pulse | KaaryaVidhan | Note |
|---|---|---|
| Project | **Task** | a Task already holds members, deadline, activities with progress |
| Activity (pct, status) | **task activity** (progress, approved) | add fields: `due`, `deps`, `objective`, `remarks` |
| Self-created project | Task `origin:'self'` | already exists |
| Daily Log entry | *new* `/dailyLogs` | KV has progress deltas (`/updates`) but no per-day time/notes |
| ★ achievement, minutes | *new* fields on the daily entry | |
| This Week order, NOW pin, urgent, focus | *new* `/plans/{empId}` | personal, not task data |
| Commitments | *new* `/plans/{empId}/commitments` | |
| Weekly Wrap-up / official report | *new* `/wrapups/{empId}/{monday}` | report built in the browser; Gemini key stays in localStorage |

Proposed new nodes (`actKey = taskId + '_' + actId`):
```
/dailyLogs/{empId}/{date}/{id}   { taskId, actId, pct, minutes, status, note, star, at }  // general note: no taskId
/plans/{empId}    { order:[actKey], pin:{actKey, at}, flags/{actKey}{urgent, urgentAt, focus}, commitments/{id}{...} }
/wrapups/{empId}/{monday}   { rows..., autoDismissed }
```
Visibility rule: the owner reads/writes their own; the employee's **manager
(`managerId`) and admins can read** `/dailyLogs` and `/wrapups` — this is how the
**FLA and Centre Head monitor**. Nobody else.

## 6. Pulse's sync layer (the backend switch)

Pulse's UI never touches Firebase directly — it queues **operations**; `pulse/
worklog.js` applies them. Replacing `worklog.js` (and the pull/merge in
`renderer/wl.js → wlReconcile`) with a KaaryaVidhan RTDB adapter is the whole
switch.

| Op | KaaryaVidhan equivalent |
|---|---|
| `log` | write `/dailyLogs` + set activity `progress` + push `/updates` delta |
| `editLog` / `delLog` | edit/remove `/dailyLogs`; progress correction via a new `/updates` delta (see C3) |
| `editActivity` | activity fields; progress obeys Gate 2 and `canEdit` |
| `addProject` / `editProject` / `addActivity` | self task (`origin:'self'`) / new activity |
| `plan` / `putCommit` / `delCommit` / `planned` | `/plans/{empId}` and its `commitments` |

Keep today's mechanics: queued ops marked `sent` in flight; unsent local edits
win over fetched data; conditional writes (RTDB REST `ETag` + `if-match`); poll
every 20 s + refresh on focus/↻/F5. Auth: PIN check (Cloud Function) → custom
token → Identity Toolkit `signInWithCustomToken` → keep only the encrypted
**refresh token** (never store the PIN). Pulse reads: the employee's accepted
tasks + activities, own `/dailyLogs` (last 180 days), `/plans`.

## 7. Seven decisions to settle first (C1–C7)

| # | Conflict | Suggested default |
|---|---|---|
| C1 | 100% auto-completes (Work Log) vs claim-awaiting-approval (KV Gate 2) | Gate 2 for assigned tasks, auto-complete for self tasks |
| C2 | Who may log | daily entries only on accepted tasks; general notes (no task) always allowed |
| C3 | Deleting an entry re-derives % (Work Log) vs `/updates` never re-derived (KV) | deleting writes a correcting `/updates` delta; history + Pace Bar stay honest |
| C4 | Sign-in: PIN vs email/password | PIN everywhere (Pulse via custom token) |
| C5 | FLA reports in-app vs Word file | manager view of `/wrapups` + existing Word export |
| C6 | Existing Work Log Firestore data | one-time migration (`state` → new nodes, match projects to tasks by name with review) |
| C7 | Mapping | Project → **Task** (not Group) |

### Locked decisions (14–15 Dec 2026) — these replace the defaults above

- **C1** Auto-approve 100% only when the person logging it is the task's **creator** (`createdBy`), not by `origin:'self'` (managers'/admins' own tasks are stored `assigned`; rules only let creator/admin approve). Same logic for slider and Daily Log. Report lists a Deliverable in the week it hit 100%, marked "awaiting approval" until signed off.
- **C2** Task entries only on **accepted** tasks; general entries for anyone, with `tag` (`achievement`/`other` → report §10/§11) and optional `minutes`. Own entries stay editable (note/minutes) after leaving a task; progress cannot change then.
- **C3** Deleting/editing % reverts the activity only if the entry was the **latest** progress change on it (entry stores `from` and `updId`); otherwise only the log goes. Correction rows in `/updates` carry `corrects` and `contributions()` must subtract them (it counts only positive deltas, so a bare negative delta leaves false credit).
- **C4** Employee ID + PIN everywhere; Pulse keeps only the encrypted refresh token. `setPin`/`deleteEmployees` must revoke refresh tokens (deploy before the Pulse switch). New nodes require an existing, non-inactive employee.
- **C5** Report: **one row per project** in §1, §2 and automatic §8 (overall % in the "%" column, no per-activity %). Private draft in `/wrapups`; **Submit** stores a fixed copy in `/reports/{empId}/{monday}` (`versions/{id}{json,at}`, `current`, `status` submitted/returned/approved, `review{by,at,remark}`). Employee may resubmit until approved; manager, Centre Head or admin approves or sends back; reviewer can reopen. Centre Head gets `employees/{id}/viewAll` (admin-set): reads everyone's logs and reports, reviews reports, cannot delete or change anything else.
- **C6** One-time import per person: Work Log "Export for KaaryaVidhan" file → KaaryaVidhan suggests task matches by name → person confirms/creates/skips. Matched tasks keep KaaryaVidhan's % and Pace Bar; unmatched become own tasks (deadline suggested). Wrap-ups become private history. Re-import updates, never duplicates. Keep Firestore read-only 30 days; back up the database first.
- **C7** Work Log project = **Task**. Tasks in the same group of kind `project` share one report row. Activity gets `objective`, `due` (creator/admin) and `deps` (accepted members). Remarks = existing `/comments`; "On Hold" = `blocked`; report header uses the employee's designation.

Rollback points: annotated git tags `checkpoint-N` (pushed to GitHub). `checkpoint-0` = before integration. Git does not roll back live data or deploys.

## 8. Phased plan

1. **Decide C1–C7**, then add the new nodes + rules in `database.rules.json` with emulator tests.
2. **Daily Log in KaaryaVidhan** — a "My Day" page (log form pre-filled with the NOW activity, minutes, ★, 8h Mon–Fri hours meter, edit/delete) + a manager/admin read-only team view.
3. **This Week + Wrap-up + report** — NOW/THEN order, urgent, ▲▼, commitments; auto wrap-up rows; the official 12-section Word report (port `wwrModel`/`wwrDocx` from `worklog-web/index.html`).
4. **Pulse backend switch** — new adapter replacing `worklog.js` with the same ops; PIN sign-in screen; Pulse release **v1.6.0**; keep the Firestore adapter selectable until cut-over.
5. **Migrate** each user's Firestore `state`, then retire/redirect the standalone Work Log page.

## 9. Standing / brand decisions (all three apps)

- KaaryaVidhan **logo colours are the brand** — never changed.
- Light theme: formal government look (navy, saffron rule). Dark theme: slate.
  Status colours: In Progress yellow, Not Started red. (See `THEME.md`.)
- Weekly report follows the **official 12-section format**; empty fields stay
  blank; includes any activity with ≥1 log entry that week.
- **8 hours/day** on working days (Mon–Fri); time entered in minutes.
- Employee work is **monitored by the FLA and Centre Head** on the central dashboard.
- Excel import **never creates projects/tasks**.
- Never put passwords/PINs in chat; the Gemini key stays in the browser only.

## 10. Where to look in code

- **KaaryaVidhan:** `src/lib/db.js` (writes, `approveActivity`, `createCompletedTask`,
  `createGroup`), `src/lib/progress.js` (gates `initialMemberState`, Pace Bar maths,
  `groupProgress`/`paceStatus`), `src/lib/useDb.js`, `src/pages/Dashboard.jsx`,
  `src/pages/TaskDetail.jsx`, `src/pages/TaskForm.jsx`, `functions/index.js`
  (PIN login, notifications, `createCompletedTask`), `database.rules.json`,
  `PROJECT.md §9` (hard-won lessons).
- **Work Log** (`worklog-web/index.html`): `renderDaily`, `dayMeterHtml`,
  `prefillNowActivity`, `afterActivityLogged`, `recalcActivityFromLogs`,
  `twActive`/`twNowThen`, `effRows`/`autoDeliverables`/`autoTargets`/`autoRisks`,
  `wwrModel`/`wwrDocx`, `KVImport`.
- **Pulse:** `worklog.js` (`applyOps`, REST client), `renderer/wl.js`
  (`wlDiff`/`wlQueue`/`wlFlush`/`wlPoll`/`wlReconcile`, `dlogEdit`/`dlogDelete`),
  `renderer/data.js` (order, `dayMins`), `tests/runner3.js` (Firestore mock; a KV
  adapter needs a matching RTDB mock).

## 11. Immediate next step

Phase 1 (checkpoint-1): rules for `/dailyLogs`, `/plans`, `/wrapups`, `/reports`,
`viewAll`, activity `objective`/`due`/`deps`, `/updates` `corrects`;
`tests/rules.test.mjs`; local test mode (`PROJECT.md` §8).

Phase 2: **My Day** tab (`src/pages/MyDay.jsx`: log task work or general
entries, minutes, ★, 8-hour meter, edit/delete with the C3 rule), **Team logs**
tab (`src/pages/TeamLogs.jsx`, read-only), admin "view all" switch in the
employee editor. `progressPatch()` in `db.js` is now the single progress write
for the slider and the Daily Log (C1 auto-approval lives there);
`contributions()` subtracts corrections. Tests: `npm run test:logic`.
Deploy order: rules first (`npx firebase deploy --only database`), then the app.

Phase 3a: **This Week** tab (`ThisWeek.jsx`: ★ active list, ⚡ urgent, ▲▼
order, NOW pin that My Day opens on, due-date risk, commitments with
done/partly/missed/defer and carry-over, plans for next week) and **Wrap-up**
tab (`WrapUp.jsx`: sections 1-12; 1, 2, 3, 6, 8, 10, 11 fill from logs and
plans, one row per project per C7; edits and removals stick). Data in
`/plans/{empId}` and `/wrapups/{empId}/{monday}` (owner only, rules from Phase 1).
Activity `due` stays the assigner's; your own target lives in
`plans/{empId}/flags/{taskId~actId}/due`. No rule changes in 3a.

Phase 3b: **Weekly report** tab has two steps, 1 Wrap-up and 2 Report. The
report is built from the wrap-up as a fixed snapshot (one row per project),
can be polished by Gemini (key in localStorage `kv-gemini-key` only) and edited
cell by cell. The draft lives in `/wrapups/{empId}/{monday}/report` (private);
Submit writes a write-once version to `/reports/{empId}/{monday}` and notifies
the manager. Editable and resubmittable until approved (C5). **Team** tab =
Daily logs + Weekly reports (approve / send back with a remark). Word download
uses the same official template as Work Log. No rule changes.

**Phase 4 done (16 Dec 2026):** functions 1.7.0 deployed (setPin/deleteEmployees revoke refresh tokens; changing your own PIN returns a fresh token). Project Pulse **v1.6.0** syncs with KaaryaVidhan: `C:\Widgets\Project_Pulse\pulse\kaarya.js`, commit d45ec6f in the Project_Pulse repo; update folder `Project Pulse v1.6.0 (update)`. PCs already on the Work Log stay on it until the user presses "Switch to KaaryaVidhan" in Pulse Settings.

Next: **Phase 5 — import Work Log data and retire Work Log.**

## Phase 5 — Work Log import (built, tested locally; not deployed)

- Work Log page: `worklog-web/index.html` has **Export for KaaryaVidhan** (header). It downloads
  `WorkLog-for-KaaryaVidhan-<date>.json` with the whole state, plus each week's wrap-up rows as the page showed them (`effective`).
  Upload copy: `worklogledgerfirebase10-progress-download/index.html` (gitignored) → kaaryavidhanworklog.netlify.app.
- KaaryaVidhan: Weekly report → **Import from Work Log** (`src/pages/WlImport.jsx`, logic `src/lib/wlImport.js`, tests `tests/wlimport.test.mjs`).
  Suggests a task per Work Log project by name; the person picks task / new own task / skip, and activity / new / skip.
  Two writes: new tasks+activities first (with their % banked in /updates on the days it was logged), then log entries, notes,
  This Week flags/order/NOW (only if not set in KV), commitments, wrap-ups (only weeks with no KV wrap-up, marked `imported`).
  Keys come from Work Log ids (`wl_*`), so re-import updates and never duplicates. Matched tasks keep their KV %.
- Imported weeks: `useWeekData` leaves the automatic deliverables/targets/plan/risks rows empty (the imported rows are already there).
- Pulse step `pulse/tests/steps/kvexport.js` presses the export button in the real page (runner3).
- Still to do after deploy: each person imports; then Pulse "Switch to KaaryaVidhan"; Work Log Firestore read-only for 30 days, then retire.
