// Trailhead Notes: pause and channel-health state for the current meeting
// recording. Both the microphone and the system audio tap flow through one
// function in ipcHandlers (sendMeetingAudio), which asks this module whether to
// silence the chunk and lets it note what each channel has delivered. A paused
// chunk is zeroed, not dropped: upstream restarts the system audio tap when
// chunks stop arriving, and the voice gate discards silence anyway.
//
// Why channel health: when macOS has not granted System Audio Recording, the
// tap still starts and reports success, but delivers digital silence. Tracking
// whether any non-silent system audio has arrived lets the UI say so during
// the call rather than leaving an empty transcript to be found afterwards.

const SILENCE_PEAK = 8; // 16-bit PCM; anything at or below this is treated as silence

const state = {
  paused: false,
  startedAt: 0,
  systemChunks: 0,
  systemHeardAt: 0,
  micHeardAt: 0,
};

function reset() {
  state.paused = false;
  state.startedAt = Date.now();
  state.systemChunks = 0;
  state.systemHeardAt = 0;
  state.micHeardAt = 0;
}

function hasSignal(buffer) {
  // Sample sparsely: this runs for every 100 ms chunk on both channels.
  const step = Math.max(2, (buffer.length >> 7) & ~1);
  for (let i = 0; i + 1 < buffer.length; i += step) {
    if (Math.abs(buffer.readInt16LE(i)) > SILENCE_PEAK) return true;
  }
  return false;
}

/** Returns true when the chunk must be silenced (recording is paused). */
function observe(source, buffer, synthetic) {
  if (state.paused) return true;
  if (synthetic) return false;
  if (source === "system") {
    state.systemChunks += 1;
    if (!state.systemHeardAt && hasSignal(buffer)) state.systemHeardAt = Date.now();
  } else if (!state.micHeardAt && hasSignal(buffer)) {
    state.micHeardAt = Date.now();
  }
  return false;
}

function status() {
  return {
    paused: state.paused,
    elapsedMs: state.startedAt ? Date.now() - state.startedAt : 0,
    systemAudioReceiving: state.systemChunks > 0,
    systemAudioHeard: state.systemHeardAt > 0,
    micHeard: state.micHeardAt > 0,
  };
}

function register(ipcMain) {
  ipcMain.handle("trailhead-meeting-set-paused", (_event, paused) => {
    state.paused = Boolean(paused);
    return status();
  });
  ipcMain.handle("trailhead-meeting-status", () => status());
}

module.exports = { reset, observe, status, register };
