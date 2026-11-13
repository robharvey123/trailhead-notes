# Trailhead Notes

A single-user, local-first meeting notes app for macOS, built on [OpenWhispr](https://github.com/OpenWhispr/openwhispr) v1.11.0 (MIT). You type rough notes during a call, the app records your microphone and the Mac's system audio with no bot, transcribes on the Mac, and afterwards merges your notes with the transcript into structured notes.

For personal use. Not distributed. Upstream's licence and attribution are unchanged in `LICENSE`.

## How it differs from OpenWhispr

One flag makes every difference: `LOCAL_ONLY` in `src/helpers/trailhead.js` (main process) and `TRAILHEAD_LOCAL_ONLY` in `src/config/trailhead.ts` (window). With it on:

- No sign-in, account, plans or upgrade prompts.
- No calls to OpenWhispr Cloud, the upstream auth server, the upstream update feed or Gravatar. The only hosts contacted are your LLM provider and, when you press Send to OS, Trailhead OS.
- Speech-to-text is on-device only. Cloud speech-to-text is hidden.
- Meetings is the first screen. Dictation is still there, further down the sidebar.
- Notes are enhanced by Anthropic with your own key, using your rules and templates.

Build with `TRAILHEAD_LOCAL_ONLY=0` and `VITE_TRAILHEAD_LOCAL_ONLY=0` to get stock behaviour back.

## Running it

Open **Trailhead Notes** from `/Applications`.

- **New note** starts recording straight away. Type in "Your notes" while it runs.
- **Pause** silences both channels until you press Resume.
- **Show transcript** opens the live transcript in a side panel. It is closed by default and runs about 5 seconds behind.
- Press stop, then **Enhance notes**. Change template with the arrow beside the summary tab; that replaces only the enhanced version. Your own notes and the transcript are never overwritten.
- **Copy for email** puts the enhanced notes on the clipboard as rich text. The download icon exports Markdown: enhanced notes, your notes, then the transcript.

You are responsible for telling the other party that the call is being transcribed. The app reminds you each time recording starts.

### If the other side is not being transcribed

macOS can refuse system audio without any error. The app warns after 45 seconds of silence from the other side. Check System Settings, Privacy & Security, Screen & System Audio Recording, and make sure Trailhead Notes is switched on under "System Audio Recording Only". Then stop and restart the recording.

System audio capture only works in the installed app. A development run (`npm run dev`) transcribes the microphone only.

## Where data lives

| What | Where |
|---|---|
| Notes, folders, transcripts, templates | `~/Library/Application Support/Trailhead Notes/transcriptions.db` (SQLite) |
| Settings | `~/Library/Application Support/Trailhead Notes/Local Storage/` |
| API keys (encrypted) | `~/Library/Application Support/Trailhead Notes/secure-keys/`; the master key is in the macOS keychain under "Trailhead Notes" |
| Enhance rules | `~/Library/Application Support/Trailhead Notes/enhance-prompt.md` |
| Speech models | `~/.cache/openwhispr/` (shared with a stock OpenWhispr install, to avoid downloading twice) |
| Meeting audio | Not kept. Audio is transcribed and discarded. |

## Backing up

Quit the app, then copy the whole data folder:

```bash
cp -R ~/Library/Application\ Support/Trailhead\ Notes ~/Documents/TrailheadNotes-backup-$(date +%F)
```

To restore, quit the app and copy the folder back. The encrypted keys only open on this Mac and this user account, because the master key is in your keychain. On another Mac, restore the folder and enter the API key again.

Speech models are not worth backing up. The app downloads them again.

## Changing the enhance prompt

Edit `~/Library/Application Support/Trailhead Notes/enhance-prompt.md` in any text editor. It is read on every enhance, so changes apply to the next run with no restart. Delete the file to go back to the default.

The default it is first copied from is `src/config/trailhead/enhance-prompt.md`. Changing that only affects a fresh install or a deleted file.

## Changing templates

In the app: Meetings, then **Templates & Actions**. Each template has a context line and a list of sections, each with its own instruction. Edit, add or delete freely.

The six defaults are seeded once from `src/config/trailhead/templates.json`. Editing that file does not overwrite a template you have changed in the app, and a template you delete does not come back. Adding a new entry to the file adds it on the next launch.

## Switching LLM provider

Settings, then Language Models. Each tab (Note Formatting, Chat, and the dictation ones) has its own choice.

- **Anthropic (default).** "Bring your own key", Anthropic, paste the key, pick a model. The default is `claude-sonnet-5-5`.
- **Ollama, for offline use.** Install Ollama and pull a model, then choose "Self-Hosted" and enter `http://localhost:11434/v1`. The model picker fills from Ollama. This route has not been tested on this Mac. With 8 GB of memory, stay at 4B-size models or smaller and expect rougher notes; long transcripts are summarised in parts.
- **Local.** The app's own bundled model runner. Same memory limits as Ollama.

Keys are never written to the database or to settings.

## Trailhead OS link

**Send to OS** on a note opens one dialog with three optional steps:

- **Create tasks** from the Actions in the enhanced notes. Each ticked action becomes a task in the workstream you choose, with the due date where one was stated and the owner in the description.
- **Log time** for the meeting against an engagement. The minutes default to the recording length and can be changed. If the entry takes the engagement past its included hours, the dialog says so.
- **File notes** on an account or engagement as a "meeting" touchpoint. Only the enhanced notes are sent. Your raw notes and the transcript stay on the Mac.

Nothing is sent until you press Send, and requests go only to `app.trailheadholdings.uk`. A failed step does not stop the others; the dialog lists what worked.

The first time, the dialog asks for your Cowork API key. It is stored encrypted alongside the Anthropic key and never shown again. To replace it, delete `~/Library/Application Support/Trailhead Notes/secure-keys/TRAILHEAD_OS_API_KEY.enc` and reopen the dialog.

The code is in `src/helpers/trailheadOs.js` (API client and the logic) and `src/components/trailhead/TrailheadOsDialog.tsx`. Workstream names are a list at the top of `trailheadOs.js`.

## Branding

The colours and font are set in `src/styles/trailhead.css`: navy `#0F172A` for buttons and headings, sky blue `#0EA5E9` for accents, Inter throughout. Light and dark modes both work.

The app icon is drawn by `scripts/trailhead-icon.swift`. To change it, edit that file and run `./scripts/trailhead-icon.sh`, then rebuild. The in-app logo is `src/components/trailhead/TrailheadMark.tsx`.

## Calendar

See [TRAILHEAD_CALENDAR.md](TRAILHEAD_CALENDAR.md). Apple Calendar works locally with no setup outside the Mac. Direct Google sync is left off.

## Rebuilding

Needs Node 24 (`brew install node@24`) and the Xcode Command Line Tools.

```bash
export PATH="/opt/homebrew/opt/node@24/bin:$PATH"
npm ci
npm run pack:trailhead
npm run install:trailhead
```

- `pack:trailhead` builds `dist/mac-arm64/Trailhead Notes.app` and signs it.
- `install:trailhead` signs it again and copies it to `/Applications`. Quit the running app first.

Signing uses the first code signing certificate in your login keychain (currently an Apple Development certificate). Because the signature is stable, macOS keeps the Microphone, System Audio Recording, Calendar and Accessibility grants across rebuilds. Without a certificate the script falls back to an ad-hoc signature and macOS will ask for the permissions again after every build. Set `TRAILHEAD_SIGN_IDENTITY` to choose a certificate.

`npm run dev` works for interface changes. It uses a separate data folder, `Trailhead Notes-dev`.

### Tests

```bash
node --import tsx --test test/trailhead/*.test.js
```

Upstream's full suite (`npm test`) takes over 20 minutes on this Mac. On a clean v1.11.0 checkout, 39 of its tests already fail here; the Trailhead changes add no further failures in the files they touch.

## Pulling upstream updates

```bash
git fetch upstream --tags
git checkout trailhead/main
git merge v1.12.0        # the new release tag
npm ci
npm run pack:trailhead
npm run install:trailhead
```

Merge release tags, not upstream's `main`.

Trailhead code is mostly in its own files, which cannot conflict: everything named `trailhead*` under `src/helpers`, `src/config` and `src/components/trailhead`, plus `electron-builder.trailhead.json` and `scripts/trailhead-sign.js`.

Upstream files with Trailhead edits, most likely to conflict first:

| File | What Trailhead changed |
|---|---|
| `src/components/notes/NoteEditor.tsx` | Transcript side panel, recording bar, export buttons in place of Share |
| `src/helpers/ipcHandlers.js` | Cloud URLs empty, pause hook in `sendMeetingAudio`, Markdown export, three new IPC handlers |
| `main.js` | App name, data folder, protocol scheme, no CLI listener |
| `src/stores/policyRules.ts` | Hosted and cloud speech modes hidden |
| `src/lib/auth.ts` | No auth client |
| `src/stores/actionProcessingStore.ts` | Enhance rules prepended, dashes stripped from output |
| `src/helpers/database.js` | Template seeding, built-in templates hidden |
| `src/components/controlPanelNav.ts`, `ControlPanel.tsx`, `SettingsModal.tsx`, `ProfileMenu.tsx` | Meetings first; account screens hidden |
| `src/components/onboarding/flow.ts` | No sign-in step |
| `src/AppRouter.jsx`, `src/components/onboarding/OnboardingShell.tsx`, `src/components/dictation/BrandMarkIcon.tsx` | Trailhead logo mark |
| `src/helpers/environment.js` | One extra encrypted secret, the Trailhead OS key |
| `src/updater.js`, `src/i18n.ts`, `src/helpers/i18nMain.js`, `src/main.jsx`, `preload.js`, `package.json` | Small guards and additions |

After a merge, run the Trailhead tests, then check three things in the installed app: it opens with no sign-in, a recording captures both sides, and Enhance notes works. Upstream's tests evaluate slices of `ipcHandlers.js` in isolation, which is why the hooks there use `this._trailheadMeeting` and inline `require` calls; keep that shape when resolving conflicts.

## Known limits

- Points the AI added are not marked differently from points taken from your notes.
- Transcripts are not included in note search; titles, your notes and enhanced notes are.
- The live transcript arrives in 5-second chunks, and numbers are sometimes mis-heard. Enhance flags figures that make no sense, but check important numbers against what was said.
- The local speech server listens on port 6006 on all network interfaces (upstream behaviour).
- Not tested: Ollama, and a recording longer than a few minutes.
- Windows and Linux are out of scope. No notarisation and no auto-update.
