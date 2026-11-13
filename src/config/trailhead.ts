// Trailhead Notes: renderer configuration.
//
// One flag turns this fork into a single-user, local-first build: no sign-in,
// no upgrade prompts, no OpenWhispr Cloud modes. Build with
// VITE_TRAILHEAD_LOCAL_ONLY=0 to get stock behaviour.
//
// The main-process twin of this file is src/helpers/trailhead.js.

// The flag is on only in the real app. Unit tests import these modules either
// straight from node (no `import.meta.env`) or through Vite's SSR loader
// (`env.SSR` is true); in both it stays off, so upstream's tests keep
// describing upstream behaviour.
const viteEnv = (import.meta as { env?: Record<string, unknown> }).env;

export const TRAILHEAD_LOCAL_ONLY =
  !!viteEnv && viteEnv.SSR !== true && viteEnv.VITE_TRAILHEAD_LOCAL_ONLY !== "0";

export const TRAILHEAD_APP_NAME = "Trailhead Notes";

/** Inference modes that route through a hosted OpenWhispr or enterprise backend. */
export const TRAILHEAD_HIDDEN_MODES: ReadonlySet<string> = new Set(["openwhispr", "enterprise"]);

/**
 * Cloud speech-to-text stays hidden so no audio can leave the machine by
 * accident. Build with VITE_TRAILHEAD_CLOUD_TRANSCRIPTION=1 to offer it.
 */
export const TRAILHEAD_CLOUD_TRANSCRIPTION =
  !!viteEnv && viteEnv.VITE_TRAILHEAD_CLOUD_TRANSCRIPTION === "1";

/** Whether a mode is hidden for a settings scope ("transcription" or "llm"). */
export function isTrailheadHiddenMode(scope: string, mode: string): boolean {
  if (!TRAILHEAD_LOCAL_ONLY) return false;
  if (TRAILHEAD_HIDDEN_MODES.has(mode)) return true;
  return scope === "transcription" && mode === "providers" && !TRAILHEAD_CLOUD_TRANSCRIPTION;
}

/** Default Anthropic model for note enhancement and chat. */
export const TRAILHEAD_DEFAULT_ANTHROPIC_MODEL = "claude-sonnet-5-5";

/** Ollama's OpenAI-compatible endpoint, offered as the self-hosted preset. */
export const TRAILHEAD_OLLAMA_BASE_URL = "http://localhost:11434/v1";

/**
 * Settings written once, on first launch, when the key has never been set.
 * Settings live in localStorage and the settings store reads them at module
 * load, so seeding here (this module is imported first in main.jsx) changes
 * the defaults without editing the store.
 */
const FIRST_RUN_DEFAULTS: Record<string, string> = {
  // Transcription: on-device Parakeet everywhere. No audio leaves the machine.
  transcriptionMode: "local",
  meetingTranscriptionMode: "local",
  uploadTranscriptionMode: "local",
  useLocalWhisper: "true",
  localTranscriptionProvider: "nvidia",
  meetingLocalTranscriptionProvider: "nvidia",
  uploadLocalTranscriptionProvider: "nvidia",
  parakeetModel: "parakeet-unified-en-0.6b",
  meetingParakeetModel: "parakeet-unified-en-0.6b",
  uploadParakeetModel: "parakeet-unified-en-0.6b",
  cloudTranscriptionMode: "byok",

  // LLM: Anthropic with the user's own key, for notes, chat and cleanup.
  noteFormattingMode: "providers",
  noteFormattingProvider: "anthropic",
  noteFormattingModel: TRAILHEAD_DEFAULT_ANTHROPIC_MODEL,
  chatAgentMode: "providers",
  chatAgentCloudMode: "byok",
  chatAgentProvider: "anthropic",
  chatAgentModel: TRAILHEAD_DEFAULT_ANTHROPIC_MODEL,
  cleanupMode: "providers",
  cleanupCloudMode: "byok",

  // Skip the upstream notes intro; the Anthropic key is entered in Settings.
  notesOnboardingComplete: "true",

  // Meetings: echo cancellation on, so speakers do not double the transcript.
  meetingAecEnabled: "true",

  // Nothing phones home.
  autoUpdatesEnabled: "false",
  cloudBackupEnabled: "false",
  insightsSyncEnabled: "false",
  telemetryEnabled: "false",
};

/** Keys forced on every launch: the app always runs as a signed-out guest. */
const ENFORCED: Record<string, string> = {
  authenticationSkipped: "true",
  skipAuth: "true",
  isSignedIn: "false",
};

function seedTrailheadDefaults(): void {
  if (!TRAILHEAD_LOCAL_ONLY) return;
  if (typeof window === "undefined" || typeof localStorage === "undefined") return;
  try {
    for (const [key, value] of Object.entries(FIRST_RUN_DEFAULTS)) {
      if (localStorage.getItem(key) === null) localStorage.setItem(key, value);
    }
    for (const [key, value] of Object.entries(ENFORCED)) {
      if (localStorage.getItem(key) !== value) localStorage.setItem(key, value);
    }
    // A transcription scope left on a hidden mode goes back to on-device.
    const scopes: Array<[string, string]> = [
      ["transcriptionMode", "useLocalWhisper"],
      ["meetingTranscriptionMode", "meetingUseLocalWhisper"],
      ["uploadTranscriptionMode", "uploadUseLocalWhisper"],
    ];
    for (const [modeKey, localKey] of scopes) {
      const mode = localStorage.getItem(modeKey);
      if (mode && isTrailheadHiddenMode("transcription", mode)) {
        localStorage.setItem(modeKey, "local");
        localStorage.setItem(localKey, "true");
      }
    }
  } catch {
    // localStorage unavailable: the store falls back to its own defaults.
  }
}

seedTrailheadDefaults();

if (TRAILHEAD_LOCAL_ONLY && typeof document !== "undefined") {
  document.title = TRAILHEAD_APP_NAME;
  // Switches on the brand theme in src/styles/trailhead.css.
  document.documentElement.setAttribute("data-trailhead", "");
}
