# Installing Project Pulse

The installers live in `pulse/releases/` on this PC. Git doesn't track them because they are large; the source for each version is in git and in each folder's `project-pulse-source-*.zip`.

| Folder | What it is |
|---|---|
| `releases/Project Pulse v1.4.0` | **Full installer.** Use it once on a new PC: run `Join-and-Extract.bat`. |
| `releases/Project Pulse v1.5.9 (update)` | Previous update (Work Log sync). Kept for rollback. |
| `releases/Project Pulse v1.6.0 (update)` | **Latest update.** Syncs with KaaryaVidhan (Employee ID + PIN). Run `Install-Update.bat`. |

## New PC
1. Run `releases/Project Pulse v1.4.0/Join-and-Extract.bat`.
2. Run `releases/Project Pulse v1.6.0 (update)/Install-Update.bat`.
3. In Pulse, open Settings › Sync and sign in with your Employee ID and PIN.

## Existing PC
Run `releases/Project Pulse v1.6.0 (update)/Install-Update.bat`. It closes Pulse, keeps the old app file as `app.asar.previous.bak`, and restarts Pulse. Your data in `%APPDATA%\Project Pulse` is not touched.
A PC already connected to the Work Log stays on it until you press **Switch to KaaryaVidhan** in Settings › Sync.

**Rollback:** run `Install-Update.bat` from the previous update folder.

## Making the next release
```powershell
cd pulse
npm install                                  # once
npm pkg set version=1.6.1                    # bump every release
npx electron-builder --win dir --x64         # builds dist\win-unpacked
```
Then create `releases/Project Pulse v1.6.1 (update)/` with:
- `dist\win-unpacked\resources\app.asar`
- `Install-Update.bat` copied from the last update, with its version line changed
- a source zip: `git archive --format=zip -o "<folder>/project-pulse-source-v1.6.1.zip" HEAD pulse`

Check the copied `app.asar` with md5 against `dist\win-unpacked\resources\app.asar`. Add a row to the table above and to `HANDOVER.md`'s feature history.

Tests: `npm run test:pulse` from the KaaryaVidhan folder (needs `npm run emulators`); see `tests/README.md` for the full-app tests.
