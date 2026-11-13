// Trailhead Notes: UI strings for Trailhead-only features.
//
// Kept out of src/locales so those files stay identical to upstream. Registered
// under the "trailhead" key of the English bundle; other languages fall back
// to English.

export const TRAILHEAD_STRINGS = {
  nav: {
    meetings: "Meetings",
    dictation: "Dictation",
  },
  days: {
    today: "Today",
    yesterday: "Yesterday",
  },
  recording: {
    pause: "Pause",
    resume: "Resume",
    paused: "Paused",
    consent: "You are responsible for telling the other party this call is being transcribed.",
    systemAudioSilent:
      "No audio from the other side yet. If they are talking, check System Audio Recording in System Settings, then Privacy & Security.",
    systemAudioMissing:
      "System audio is not being captured. Only your microphone is being transcribed.",
  },
  transcript: {
    show: "Show transcript",
    hide: "Hide transcript",
    title: "Transcript",
    empty: "The transcript will appear here once recording starts.",
  },
  export: {
    markdown: "Export Markdown",
    copy: "Copy for email",
    copied: "Notes copied as rich text",
    copyFailed: "Could not copy the notes",
  },
  enhance: {
    button: "Enhance notes",
  },
} as const;
