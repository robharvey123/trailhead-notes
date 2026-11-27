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
  googleCalendar: {
    connectFailed: "Google Calendar isn't available here",
    connectFailedDescription:
      "This build has no Google sign-in set up. Connect Apple Calendar instead. Add your Google account to the Mac's Calendar app (System Settings, Internet Accounts, Google, tick Calendars) and its events come through Apple Calendar.",
  },
  os: {
    button: "Send to OS",
    title: "Send to Trailhead OS",
    description: 'Choose what to send from "{{title}}". Nothing is sent until you press Send.',
    descriptionUntitled:
      "Choose what to send from this note. Nothing is sent until you press Send.",
    loading: "Loading from Trailhead OS",
    keyHelp:
      "Paste your Trailhead OS Cowork API key. It is stored encrypted on this Mac and only ever sent to app.trailheadholdings.uk.",
    keyLabel: "Cowork API key",
    keyPlaceholder: "Paste your API key",
    keySave: "Save key",
    keySaveFailed: "Could not save the key",
    engagement: "Engagement",
    workstream: "Workstream for tasks",
    account: "Account",
    accountPlaceholder: "Search accounts",
    noAccounts: "No matching accounts",
    clearAccount: "Clear account",
    none: "None",
    choose: "Choose",
    tasksTitle_one: "Create {{count}} task",
    tasksTitle_other: "Create {{count}} tasks",
    noActions: "The enhanced notes have no actions.",
    notEnhanced: "Enhance the notes first to get a list of actions.",
    timeTitle: "Log time",
    timeLabel: "Log this meeting",
    timeMinutes: "Minutes to log",
    timeUnit: "minutes",
    notesTitle: "File notes",
    notesLabel: "File the enhanced notes as a meeting touchpoint",
    notesHint: "Sends the enhanced notes only. Your raw notes and the transcript stay on this Mac.",
    needWorkstream: "Choose a workstream for the tasks.",
    needEngagement: "Choose an engagement to log time against.",
    needAccount: "Choose an account or engagement to file the notes on.",
    send: "Send",
    cancel: "Cancel",
    done: "Done",
    sendFailed: "Could not send to Trailhead OS",
    resultTask: "Task created: {{title}}",
    resultTaskFailed: "Task not created: {{title}}. {{error}}",
    resultTime: "Logged {{minutes}} minutes",
    resultNotes: "Notes filed",
    resultFailed: "{{error}}",
    resultOverage: "This takes the engagement past its included hours for the month.",
  },
} as const;
