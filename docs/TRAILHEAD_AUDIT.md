# Trailhead Notes: Phase 0 audit

Audit of OpenWhispr `v1.11.0` (commit `b9e9ebefa`) as the base for Trailhead Notes, a single-user, local-first meeting notes app for macOS.

- Fork: `robharvey123/trailhead-notes` (origin). Upstream remote: `OpenWhispr/openwhispr`.
- Working branch: `trailhead/main`, cut from tag `v1.11.0` (latest release, 29 October 2026).
- Target machine: Apple Silicon (`arm64`), macOS 26.2.
- Method: code reading only. Nothing was installed, built or run in Phase 0. Items that need a running app to confirm are listed under "Not verified".

All paths are relative to the repo root. Line numbers refer to `v1.11.0`.

## 1. Build prerequisites

| Requirement | Needed | This machine | Action |
|---|---|---|---|
| Node.js | 24 (`.nvmrc`, `package.json` engines `>=24`) | `node` on PATH is v22.23.4; Homebrew has node 25.6.1 and 26.0.0 | Install Node 24 (`brew install node@24`) and use it for this repo. Upstream warns not to regenerate `package-lock.json` on another major. |
| Package manager | npm (lockfile is `package-lock.json`) | npm 10.9.9 | None |
| Swift and clang | Command Line Tools are enough | CLT installed, Swift 6.2.3 | None |
| Full Xcode | Only for `compile:mac-icon` (`actool`), which skips gracefully (`scripts/compile-macos-icon.js:29-36`) | Not installed | None. See risk on `Assets.car` below. |
| cmake, python | Only for building the echo-cancellation helper from source (`scripts/build-meeting-aec-helper.js`), which no npm script calls. The normal path downloads a prebuilt binary. | cmake missing, Python 3.9.6 | None unless the prebuilt download fails |
| Electron | 43.x (`package.json`). Upstream `CLAUDE.md` says 41 and is stale. | n/a | Do not bump |

Native helpers compiled by `npm run compile:native` on macOS, all with `swiftc` or `clang`:

- `macos-globe-listener`, `macos-fast-paste`, `macos-text-monitor`, `macos-media-remote`, `macos-mic-listener`, `macos-window-bounds` (`scripts/lib/build-macos-swift-binary.js`)
- `macos-calendar-listener` plus the `macos-disclaim-exec` shim (`scripts/build-macos-calendar-listener.js`)
- `macos-audio-tap`, deployment target macOS 14.2 (`scripts/build-macos-audio-tap.js:17-18`)
- `MediaRemoteAdapter.framework` (`scripts/build-mediaremote-adapter.js`)

Native Node modules (`better-sqlite3`, `onnxruntime-node`, `@napi-rs/keyring`) are rebuilt against Electron by the `postinstall` script, `electron-builder install-app-deps`.

Sidecars downloaded before dev or build (GitHub releases and HuggingFace): whisper.cpp (from `OpenWhispr/whisper.cpp`), llama-server, sherpa-onnx, Qdrant, yt-dlp, the meeting AEC helper (from `OpenWhispr/openwhispr` releases), the Whisper VAD model, the MiniLM embedding model, diarisation models.

Commands:

- Dev: `npm install`, then `npm run dev`.
- Unsigned local `.app`: `npm run pack` (`CSC_IDENTITY_AUTO_DISCOVERY=false electron-builder --dir`).
- Distributables: `npm run build:mac:arm64` (dmg and zip, expects upstream's signing identity).

Build risks to watch in Phase 1:

- `download:brand-fonts` runs `gh auth token` and sends your GitHub token to the private repo `OpenWhispr/brand-assets` (`scripts/download-brand-fonts.js:15,31-41`). It fails gracefully and the app falls back to Noto Sans, but the token is still sent. Phase 1 should run with `GH_TOKEN` unset for that step or skip it.
- `electron-builder.json` lists `src/assets/Assets.car` and `.env` as extra resources. Neither exists in a fresh clone. Whether electron-builder tolerates this is unverified.
- `electron-builder.json` sets `identity: "Gizmo Labs Inc. (T832773L2J)"`, `notarize: true` and `hardenedRuntime: true`. `npm run pack` bypasses identity discovery. A dmg build will need these overridden.
- An ad-hoc signed build gets a new code identity on each rebuild, so macOS will ask again for Microphone, System Audio Recording, Calendar and Accessibility. A stable self-signed certificate avoids this and is worth setting up in Phase 2.

## 2. Architecture map

| Area | Location |
|---|---|
| Main process entry | `main.js` (2,215 lines) |
| Preload bridge | `preload.js` (1,536 lines) |
| IPC handlers | `src/helpers/ipcHandlers.js` (about 14,300 lines; most main-process logic is here) |
| Renderer | `src/` (React 19, TypeScript, Tailwind v4, Vite, shadcn/ui). Entry `src/main.jsx`, routing `src/AppRouter.jsx`, control panel `src/components/ControlPanel.tsx` |
| State and settings | zustand stores in `src/stores/`. Settings persist in renderer localStorage (`src/stores/settingsStore.ts`) |
| Windows | `src/helpers/windowManager.js`, `src/helpers/windowConfig.js`: dictation overlay, control panel, agent pill, meeting notification overlay |
| Mic capture | Renderer `getUserMedia` plus AudioWorklet, sent over IPC (`src/stores/meetingRecordingStore.ts`) |
| System audio capture | `resources/macos-audio-tap.swift` (Core Audio process tap, not ScreenCaptureKit), managed by `src/helpers/audioTapManager.js` |
| Echo cancellation | `native/meeting-aec-helper` (WebRTC AEC3), `src/helpers/meetingAecManager.js` |
| Meeting pipeline | Main: `src/helpers/ipcHandlers.js` roughly 7860-10700. Routing: `src/helpers/meetingTranscriptionRouting.js`. Renderer: `meetingRecordingStore.ts`, `meetingSegmentReducer.ts`, `src/components/MeetingRecordingMount.tsx` |
| Local transcription | whisper.cpp: `src/helpers/whisper.js`, `whisperServer.js`. Parakeet via sherpa-onnx: `src/helpers/parakeet.js`, `parakeetServer.js`, `parakeetWsServer.js` |
| Diarisation | `src/helpers/diarization.js`, `src/helpers/liveSpeakerIdentifier.js`; ONNX inference in a utility process (`src/workers/onnxWorker.js`) |
| LLM calls | Vercel AI SDK. `src/services/ai/providers.ts`, `src/services/ReasoningService.ts`, `src/services/ai/inferenceProviders/`. Per-feature routing: `src/config/inferenceScopes.ts` |
| Note generation | Prompts: `src/helpers/builtinActions.js`, `src/helpers/templatePrompts.js`. Run: `src/stores/actionProcessingStore.ts` |
| Local LLM | Bundled `llama-server`: `src/helpers/llamaServer.js` |
| SQLite | `src/helpers/database.js`. Schema and migrations are inline in `initDatabase()` (line 369 onwards, `PRAGMA user_version` steps). No migrations directory. File: `userData/transcriptions.db` |
| Search | FTS5 table `notes_fts` (`database.js:530-571`); Qdrant sidecar plus MiniLM embeddings (`src/helpers/qdrantManager.js`, `vectorIndex.js`, `localEmbeddings.js`) |
| Calendar | Apple: `resources/macos-calendar-listener.swift`, `src/helpers/appleCalendarManager.js`. Google: `src/helpers/googleCalendarOAuth.js`, `googleCalendarManager.js` |
| Meeting detection | `src/helpers/meetingDetectionEngine.js`, `meetingProcessDetector.js`, `audioActivityDetector.js` |
| Secrets | `src/helpers/environment.js`, `src/helpers/secretCrypto.js` |
| Auto-update | `src/updater.js` |
| Model cache | `~/.cache/openwhispr/` (`src/helpers/modelDirUtils.js:123-138`) |

## 3. Feature inventory against the Phase 2 target

| # | Target | Status | Notes |
|---|---|---|---|
| 1 | Branding, bundle ID, separate data dir | Exists, needs change | `appId` `com.gizmolabs.openwhispr`, `productName` `OpenWhispr` (`electron-builder.json:2,7`); `app.setName` (`main.js:269-271`); protocol scheme `openwhispr`; keychain service `OpenWhispr` (`secretCrypto.js:7-8`); model cache dir. Moderate work, a handful of identifiers. |
| 2 | Strip the cloud | Exists, needs change | Guest mode already exists. No single flag yet. See sections 4 and 5. |
| 3 | Meeting-first home, grouped by day, folders in sidebar | Exists, needs change | Default view is dictation history (`ControlPanel.tsx:149`). Notes live in `src/components/notes/PersonalNotesView.tsx` with a folder tree. Existing grouping is Today, Yesterday, Previous 7 days, Older, keyed on `updated_at` (`src/utils/dateGrouping.ts:9-48`). Needs a per-day list on meeting date as the home view. |
| 4a | Plain editor for raw notes during recording | Exists and works | TipTap editor, "Your notes" tab (`NoteEditor.tsx`). |
| 4b | Start, pause, stop | Exists, needs change | Start and stop only (`NoteRecordControl.tsx`). No pause. Restarting on the same note appends to the transcript, which may be an acceptable stand-in. |
| 4c | Collapsible live transcript, hidden by default | Exists, needs change | Transcript is a full tab, not a collapsible panel (`NoteEditor.tsx:142,1281-1320`). |
| 4d | Enhance from raw notes, transcript and template | Exists and works | `templatePrompts.js:128-150` sends user notes, meeting context and the speaker-labelled transcript. |
| 4e | Raw notes and transcript never overwritten; re-enhance replaces only the enhanced version | Exists and works | Separate columns: `content`, `transcript`, `enhanced_content`, `enhancement_template_id` (`database.js:473-502`). Enhance writes only the enhancement fields (`actionProcessingStore.ts:631-643`). One-level undo of the previous summary. |
| 4f | Visible distinction between my points and AI-added points | Missing | No provenance marking. Cheap option: have the prompt tag AI-added bullets and style them. To be scoped in Phase 2; may be skipped. |
| 5 | Enhance prompt in one editable file | Exists, needs change | Prompts are code constants (`builtinActions.js:355-463`). Needs the Trailhead rules and moving to one file. |
| 6 | Templates as editable defaults | Exists, needs change | Ships AI Summary, 1:1, Stand-up, Sales call, User interview (`builtinActions.js:526-652`), seeded into the `actions` table and editable in the UI (`ActionManagerDialog.tsx`). Missing: General meeting (rename of AI Summary), Client catch-up, Discovery call, Supplier or distributor call. |
| 7 | Anthropic with own key; Ollama fallback with model picker | Exists, needs change | Anthropic supported (`providers.ts:43-52`). Registry lists `claude-sonnet-5-5` among others (`src/models/modelRegistryData.json:663`); to be confirmed against Anthropic's docs in Phase 2. Ollama works through the "self-hosted" OpenAI-compatible mode with a model picker fed by `GET /models` (`OpenAICompatiblePanel.tsx`); `http://localhost` is accepted (`src/utils/urlUtils.ts:20-56`). All scopes default to OpenWhispr Cloud and need new defaults. |
| 8 | Local-only transcription, cloud hidden | Exists, needs change | Local Whisper and Parakeet work for meetings. Default `meetingTranscriptionMode` is the cloud. Local meeting transcription is chunked every 5 seconds, not true streaming (`ipcHandlers.js:9236-9290`), so the live transcript lags slightly. Cloud options need hiding behind the flag. |
| 9 | Calendar and meeting detection | Exists and works (Apple); exists, needs your OAuth client (Google) | Apple Calendar through EventKit is fully local. If your Google calendar is added to macOS Calendar, this covers it with no Google Cloud setup. Direct Google sync needs your own `GOOGLE_CALENDAR_CLIENT_ID` and secret, and the post-auth redirect goes to `openwhispr.com/auth/desktop-callback` (`oauthLoopbackFlow.js:6`), which would need replacing. Detection and the "start recording?" overlay are local. |
| 10 | Chat with one note and across notes | Exists, needs change | `EmbeddedChat.tsx` (single note), `ChatView.tsx` (all notes, tool-calling agent). Default route is the hosted agent; needs pointing at the chosen provider. Transcripts are not indexed for search (FTS and embeddings cover title, raw notes and summary only). |
| 11 | Markdown export of all three sections; copy as rich text | Exists, needs change / missing | `.md` export writes the summary or raw notes only (`ipcHandlers.js:3228-3262`). Rich-text copy is missing. |
| 12 | Delete audio after transcription | Already the behaviour | Meeting audio is never kept. PCM goes to temp files for diarisation and is deleted. No setting needed unless you want playback. |
| n/a | Echo cancellation and dedupe | Exists, needs change | Text-level dedupe is active in the meeting path (`ipcHandlers.js:7864-7935`). AEC is off by default (`meetingAecEnabled`); enable it. |
| n/a | Silence gate | Exists and works | RMS gate plus Silero VAD in the meeting context (`whisperVadConfig.js:24-33`). |
| n/a | Long transcripts | Exists, partial | Map-reduce chunking exists for local models (`actionProcessingStore.ts:279-480`). Cloud providers get one request. Output is capped at 4,096 tokens. To test with Ollama, which goes through the self-hosted route. |
| n/a | Recording consent reminder | Exists, needs change | One line on the Transcript tab only (`NoteEditor.tsx:1604-1611`). Needs showing at recording start. |

## 4. Outbound network calls

### Automatic today

| Host | Purpose | When | Where |
|---|---|---|---|
| `auth.openwhispr.com` | Better Auth session check | Every launch, even as a guest. The URL has a hard-coded default. | `src/lib/auth.ts:13-14`, `src/hooks/useAuth.ts:73-74` |
| `github.com`, `api.github.com` | Auto-update from upstream `OpenWhispr/openwhispr` | Packaged builds: 3 seconds after start, then every 4 hours, auto-download on by default. A fork build would be replaced by upstream. | `src/updater.js:29-39,206-233` |
| `www.gravatar.com` | Avatars by MD5 of an email address | Whenever an attendee or participant avatar renders | `src/components/ui/PersonAvatar.tsx:38-50` |
| `huggingface.co` | MiniLM embedding model | First semantic search if not bundled | `src/helpers/localEmbeddings.js:124-138` |
| `github.com` | yt-dlp self-update | After a URL audio import | `src/helpers/urlAudioDownloader.js:392-428` |
| `127.0.0.1` only | llama-server, whisper-server, Parakeet, Qdrant, and a CLI bridge listener on ports 8200-8219 | Startup or first use | `src/helpers/cliBridge.js`, `main.js:1229-1230` |

### OpenWhispr Cloud (needs sign-in and an API URL)

The cloud API has no default URL in source. `getApiUrl()` returns an empty string unless `OPENWHISPR_API_URL` or `VITE_OPENWHISPR_API_URL` is set (`src/helpers/ipcHandlers.js:6717-6721`), and every cloud handler fails closed. With the variable unset, none of these fire:

- Cloud transcription, cleanup, agent, web search, streaming tokens (`/api/transcribe`, `/api/reason`, `/api/agent/*`)
- Notes, folders, dictionary and conversation sync; spaces, teams, workspaces, sharing
- Usage and entitlement (`/api/usage`), Stripe checkout and portal, referrals
- First-party telemetry: Insights counters (`src/services/AnalyticsService.ts`), "Meta activation" marketing bookkeeping (`src/helpers/metaActivation.js`), onboarding intent
- Workspace policy and enterprise identity
- `orukeet.gizmovoice.ai` hosted streaming
- `docs.openwhispr.com/mcp` product help lookup

No third-party analytics or crash-reporting SDK is present (searched for PostHog, Sentry, Segment, Mixpanel, Amplitude, Datadog, Bugsnag and others; none in `package.json`).

### Only when configured

- LLM providers with your key: `api.anthropic.com`, `api.openai.com`, `generativelanguage.googleapis.com`, `api.groq.com`, `openrouter.ai`, `*.tinfoil.sh`, Bedrock, Azure, Vertex.
- Cloud transcription with your key: OpenAI, Groq, Mistral, xAI, Deepgram, AssemblyAI, Corti.
- Any OpenAI-compatible URL you enter (this is the Ollama route).
- Google Calendar: `accounts.google.com`, `oauth2.googleapis.com`, `www.googleapis.com`, plus a redirect through `openwhispr.com`.
- Microsoft Calendar, and the paid connectors (GitHub, Slack, Linear, Gmail).
- Model downloads you start: `huggingface.co` and GitHub releases.

### Build time

GitHub releases and HuggingFace for sidecars and models; the private `OpenWhispr/brand-assets` repo for fonts (sends a GitHub token, see section 1).

Upstream's `docs/network-allowlist.md` omits Gravatar, the Orukeet host, xAI, Corti, the connector hosts and the guest-mode call to the auth host.

## 5. Auth, licence and paywall gates

There is no licence key or licence check. Gating is by sign-in and subscription state.

- **App shell**: onboarding starts with an auth step that offers "Continue without an account". A signed-out user without the guest flag sees a re-authentication screen (`src/AppRouter.jsx:93-125,205-225`). Guest flag: localStorage `authenticationSkipped` / `skipAuth`.
- **Defaults**: every mode defaults to `"openwhispr"` (`src/stores/settingsStore.ts:1678-1679,1859-1910`). A guest who does not change a scope gets a sign-in error for it.
- **Not gated**: local dictation, meeting recording, diarisation, Apple Calendar, local notes, note generation and chat with your own key or a local model.
- **Signed-in only**: cloud modes, notes sync and backup (also needs a subscription), sharing, spaces, teams, agent web search, Insights usage tab.
- **Paid only**: connectors (`src/utils/connectorEligibility.ts:9-12`), MCP and CLI integration panes.
- **Upsell and limits**: `decideUpsell` shows upgrade prompts whenever signed out (`src/lib/upsell.ts:13-26`); usage-limit banners apply only to the cloud route (`src/hooks/useUsage.ts`).
- **Selecting a cloud mode** in settings triggers a sign-in request (`SettingsPage.tsx:596-599`, `InferenceConfigEditor.tsx:131-134`, `MeetingSettings.tsx:149-152`).

No existing env var or build flag gives a "local only" mode. One unreachable branch already handles "auth not configured" (`src/components/AuthenticationStep.tsx:421`), and `useAuth` tolerates a null client, so a single flag can reuse both.

## 6. Key storage

- Provider keys are AES-256-GCM encrypted to `userData/secure-keys/<NAME>.enc`. The master key is in the macOS keychain (service `OpenWhispr`, via `@napi-rs/keyring`) with an Electron `safeStorage` backup (`src/helpers/secretCrypto.js`, `src/helpers/environment.js:124-170`).
- Keys are not stored in SQLite or localStorage. The renderer fetches them over IPC and holds them in memory.
- A repo-root `.env` is also read in dev. `.env` is gitignored (`.gitignore:64,153`).
- If both keychain and `safeStorage` fail, keys fall back to plaintext in `userData/.env` (`environment.js:232-246`).
- Google and Microsoft calendar tokens appear to be stored unencrypted in SQLite (`database.js:5660-5664`).
- Logging: spot checks show only key length and presence are logged. There is no central redaction, so this relies on each call site. `.env.example` ships with `OPENWHISPR_LOG_LEVEL=debug`; do not copy that line.
- There is no settings export or debug bundle that could package keys.

## 7. Licence

`LICENSE` in full:

> MIT License
>
> Copyright (c) 2024 OpenWhispr Team
>
> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

Effect on personal use: none beyond keeping the copyright and permission notice. Modification and private use are permitted. Two things sit outside the MIT grant: the OpenWhispr name and icon (trade marks, which is a reason to rebrand), and the Yowza brand fonts, which upstream describes as licensed and never committed. Trailhead Notes should not fetch or bundle those fonts.

## 8. Where the repo differs from the brief

| Brief | Repo | Consequence |
|---|---|---|
| Node version not stated | Node 24 required; machine has 22 on PATH | Install Node 24 in Phase 1 |
| Fork as a "private-use fork" | GitHub forks of public repos are public | The fork is public. Nothing sensitive is in it. A private mirror is possible if preferred. |
| Audio retention setting, default delete | Meeting audio is never retained | No work needed |
| Templates as plain files or rows | Rows in SQLite, editable in the UI, seeded from code | Add the missing templates to the seed file |
| "System Audio Recording" consent | Confirmed: Core Audio tap, macOS 14.2+, `NSAudioCaptureUsageDescription` | As expected |
| Echo cancellation active | Present but off by default | Turn on |
| Google Calendar may need upstream's OAuth client | Needs your own client ID; upstream's is only injected in their CI | Use Apple Calendar first; document Google setup |
| Hosted backend calls to disable | Cloud API has no default URL; the auth host does | Smaller job than expected |
| Live transcript | Local path is 5-second chunks, not streaming | Acceptable for a hidden-by-default panel |

## 9. Proposed Phase 2 change list

One build flag, `VITE_TRAILHEAD_LOCAL_ONLY` (with a `process.env` mirror in the main process), defined in a new file `src/config/trailhead.ts` and a main-process twin. Upstream files get one-line guards that read it.

**Flag seams (small edits to upstream files)**

1. `src/lib/auth.ts:13-14`: empty `AUTH_URL` and null client under the flag. Stops the launch call to `auth.openwhispr.com`.
2. `src/AppRouter.jsx:97-99,134-136,164-166` and `src/components/onboarding/flow.ts:229-230`: treat the flag as guest; skip the auth step.
3. `src/helpers/ipcHandlers.js:6717-6727` and `main.js:957-970`: `getApiUrl` and `getAuthUrl` return empty under the flag.
4. `src/updater.js:29-32`: extend the existing early return. Remove `publish` from the packaging config.
5. `src/lib/upsell.ts:13-26`: return "hide".
6. `src/stores/settingsStore.ts:1678-1679,1859-1910`: defaults become local transcription and the Anthropic provider; AEC on.
7. `src/components/ui/PersonAvatar.tsx:47-50`: no Gravatar. `main.js:1229-1230`: no CLI bridge listener. `src/helpers/urlAudioDownloader.js:991`: no yt-dlp self-update.
8. Hide cloud options: `src/components/settings/InferenceConfigEditor.tsx:76-110`, `src/components/settings/MeetingSettings.tsx:99-125`, `src/components/SettingsPage.tsx:553`, `src/components/settings/UploadSettings.tsx:66`; sidebar entries in `src/components/controlPanelNav.ts:7-39`.

**Branding**

9. New `electron-builder.trailhead.json` extending the upstream config: `appId` `uk.trailheadholdings.notes`, `productName` `Trailhead Notes`, no identity, no notarisation, no publish, new usage strings. New npm script `pack:trailhead`.
10. `main.js:86-95,269-271`: app name and `userData` path. `src/helpers/secretCrypto.js:7-8`: keychain service name. `src/helpers/modelDirUtils.js:123-138`: cache dir (or keep shared to avoid re-downloading models).
11. `package.json`: drop `download:brand-fonts` from the Trailhead scripts.

**Meeting-first UX (mostly new files)**

12. New `src/components/trailhead/MeetingsHome.tsx`: notes newest first, grouped by calendar day. `src/components/ControlPanel.tsx:149`: default view. `src/components/controlPanelNav.ts`: reorder so dictation moves down.
13. `src/components/notes/NoteEditor.tsx:1281-1320,1447-1487`: transcript as a collapsible panel, closed by default.
14. `src/components/notes/NoteRecordControl.tsx` and `src/stores/meetingRecordingStore.ts`: pause, and the consent line at recording start.
15. Provenance marking (optional): prompt-level tagging plus a style in the summary renderer. To be costed before starting.

**Prompt and templates**

16. New `src/config/trailhead/enhancePrompt.md` holding the system prompt; `src/helpers/builtinActions.js:355-463` reads it.
17. `src/helpers/builtinActions.js:526-652`: add General meeting, Client catch-up, Discovery call, Supplier or distributor call; adjust Sales call sections.

**Providers**

18. Anthropic default model set from Anthropic's current docs, checked at build time. `src/models/modelRegistryData.json:635-750`.
19. Ollama preset in `src/components/OpenAICompatiblePanel.tsx` (`http://localhost:11434/v1`), with chunked summarising confirmed on the self-hosted route (`src/stores/actionProcessingStore.ts:279-480`).
20. Chat routed through the chosen provider: `src/helpers/chatRouting.js:14-35`, `src/stores/settingsStore.ts:2055-2058`.

**Export**

21. `src/helpers/ipcHandlers.js:3228-3262`: Markdown export with enhanced notes, raw notes, then transcript. Formatter in a new `src/helpers/trailheadExport.js`.
22. Copy as rich text from `src/components/notes/NoteEditor.tsx` (new small helper writing `text/html` and `text/plain`).

**Calendar**

23. Apple Calendar on by default. Google left off, with setup notes, and `src/helpers/oauthLoopbackFlow.js:6` pointed at a local success page if you later supply a client.

Files most likely to conflict on upstream merges: `src/helpers/ipcHandlers.js`, `src/stores/settingsStore.ts`, `src/components/notes/NoteEditor.tsx`, `src/components/ControlPanel.tsx`, `src/helpers/builtinActions.js`, `main.js`.

## 10. Not verified

- Nothing was run. Automatic and user-triggered classifications come from code reading and will be confirmed with a network capture in Phase 2.
- The packaged `userData` directory name (likely `~/Library/Application Support/open-whispr`).
- How electron-builder handles the missing signing identity, `Assets.car` and `.env`.
- Whether the prebuilt whisper.cpp and AEC binaries from upstream's releases run on this machine.
- `src/helpers/ipcHandlers.js` was not read end to end; the key-logging finding rests on targeted searches.
- Whether `telemetryEnabled` is truly inert (no consumer found).
- Behaviour of every scope when left on the cloud default as a guest.
