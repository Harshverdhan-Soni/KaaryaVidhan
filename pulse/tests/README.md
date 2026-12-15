# Test harness: Project Pulse + Work Log

These tests run the **real** Pulse (`main.js`) and the **real** Work Log page in Electron. They never touch the real Firebase.

- **runner2.js**: Pulse alone.
- **runner3.js**: Pulse and the Work Log page, sharing one **mock** Firebase (Auth, token refresh, Firestore REST). It also has a mock Gemini (good key: `AIzaGOODKEY`). The page's Firebase SDK is replaced by `wl/fbshim.js`.
- **runner.js / runner3b.js**: older variants, kept for reference.

## KaaryaVidhan sync (Pulse 1.6.0)
Needs KaaryaVidhan's local emulators: in the KaaryaVidhan folder run `npm run emulators` (and `npm run seed:emulator` once). Test sign-in EMP01 / 1111 exists only there.
- `node --test pulse/tests/kaarya-adapter.test.js` (from the KaaryaVidhan folder): the adapter (`pulse/kaarya.js`) on its own, 11 checks.
- `steps/kv1.js` with **runner2** and `PULSE_KV_TEST=1`: the real Pulse signs in with ID + PIN, logs, pins, and picks up a rename made in KaaryaVidhan.
- runner3 forces the old Work Log path (`PULSE_BACKEND=wl`), so its tests run as before.

## One-time setup
1. Run `npm install` in `pulse/` (the default `APPDIR`, the folder above this one).
2. Copy `worklog-web/index.html` into `tests/wl/`, next to `fbshim.js`. Do this again after every edit to the page (`tests/wl/index.html` is git-ignored).

## Run a test
```
Windows:      run-test.cmd runner3 dlog
Linux/macOS:  ./run-test.sh runner3 dlog      (uses xvfb-run when there is no display)
```
Each step prints `name → result`. Screenshots and downloads go to `tests/out/<test>/out/`.

## Which runner
- **runner3:** dbg dlog mins pday2 refresh star sync1 sync2 sync3 sync4 upgrade wlai wlalign wlauto wlbtnpos wlcombo wldate wlday wldbtn wldel wldl wldl2 wlimp wlmin wlnext wlnow wlpct wlpie wlpill wlql wlremote wlrep wlstat wltheme wltw wltype wlview wlwwr 
- **runner2:** active clip clip2 dlogshot dock1 dock2 drag due imp many minshot orphan pday pin realdiff show starshot steps1 steps2 steps3 steps3b steps4 steps5 steps6 typing updown updown2 urgent urgent2 

## Most useful tests
| Test | Checks |
|---|---|
| sync3, sync4 | Planning, commitments and plan sync both ways |
| dlog | Pulse Daily log: edit and delete reach the Work Log; general notes |
| mins, star, pday2 | Minutes and ★ key achievement sent from Pulse; hours meter in both apps |
| refresh | ↻ / F5 / focus refresh picks up web changes immediately |
| upgrade | Old data upgrades cleanly |
| wlnow, wlpill, wlnext | Web Log form: NOW prefill and the next-activity pill after completion |
| wldel | Deleting an entry keeps the highest remaining % |
| wlimp, imp | Excel import (projects must already exist) |
| wlrep, wlwwr, wlai | Report and Weekly Wrap-up (Gemini mocked) |
| pday, clip, dlogshot | Pulse layout screenshots at different widths |

## Writing a step
A test file exports `[name, code, waitMs, where]`:
- `code` is JS run in Pulse's window. If `where` is `'wl'`, it runs in the Work Log page instead.
- If `code` is `null`, the 4th element is a function run in the harness, with access to `MOCK.state` (the "server" document). After changing it from the harness, bump `MOCK.ut++` so it counts as a remote change.
- A name starting with `shot:` takes a Pulse screenshot; `wlshot:` takes one of the page.

## Known stale tests (not app bugs)
- **imp, step `go`:** expects the old "create new project on import" behaviour, which was removed on purpose.
- **wltw, step `partly-c1`:** seeds a commitment for a week that is now in the past.

**realdiff** reads your real `pulse-data.json`. It looks at `PULSE_DATA` first, then %APPDATA%\Project Pulse. It is read only.
