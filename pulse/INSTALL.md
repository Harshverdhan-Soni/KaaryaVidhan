# Installing Project Pulse

The installer lives in `pulse/releases/` on this PC. Git doesn't track it because it is large (about 115 MB); the source of each version is in git, and also in the folder's `project-pulse-source-*.zip`.

| Folder | What it is |
|---|---|
| `releases/Project Pulse v1.6.0` | **The installer.** Works for a new PC and for updating an existing one. Syncs with KaaryaVidhan (Employee ID + PIN). |

## Install or update
Run `releases/Project Pulse v1.6.0/Install.bat`. It:
1. closes Pulse if it is open,
2. keeps the previous app file as `%LOCALAPPDATA%\ProjectPulse\app.asar.previous.bak`,
3. installs Pulse to `%LOCALAPPDATA%\ProjectPulse\Project Pulse`, puts a shortcut on the desktop, and starts it.

Your data in `%APPDATA%\Project Pulse` is not touched.
Then in Pulse: **Settings › Sync**, sign in with your Employee ID and PIN. A PC that was already connected to the Work Log stays on it until you press **Switch to KaaryaVidhan** there.

**Rollback:** close Pulse and copy `app.asar.previous.bak` over `%LOCALAPPDATA%\ProjectPulse\Project Pulse\resources\app.asar`. Older installers (v1.4.0, v1.5.9) are still in `C:\Widgets\Project_Pulse` on this PC, and every version's source is in git.

## Making the next release
```powershell
cd pulse
npm install                                  # once
npm pkg set version=1.6.1                    # bump every release
npx electron-builder --win dir --x64         # builds dist\win-unpacked
```
Then make `releases/Project Pulse v1.6.1/`:
- `Project-Pulse.zip`: the contents of `dist\win-unpacked`, inside a top-level folder named `Project Pulse` (Install.bat expects that layout).
- `Install.bat`: copied from the last release, with its version line changed.
- `project-pulse-source-v1.6.1.zip`: `git archive --format=zip -o "<folder>/project-pulse-source-v1.6.1.zip" HEAD pulse`

Check `resources/app.asar` inside the zip against `dist\win-unpacked\resources\app.asar` (md5), delete the previous release folder, and update the table above and `HANDOVER.md`'s feature history.

Tests: `npm run test:pulse` from the KaaryaVidhan folder (needs `npm run emulators`); see `tests/README.md` for the full-app tests.
