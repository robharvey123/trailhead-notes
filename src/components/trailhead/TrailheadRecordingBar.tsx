// Trailhead Notes: pause/resume, the consent reminder and a system-audio
// health line, shown under the note header while a recording is running.

import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Play, ShieldCheck } from "../icons";
import { cn } from "../lib/utils";
import type { TrailheadMeetingStatus } from "../../types/electron";

const STATUS_POLL_MS = 3000;
// How long the other side may stay silent before the warning shows. Long
// enough to cover the start of a call before anyone else has spoken.
const SYSTEM_SILENT_WARNING_MS = 45_000;

function PauseGlyph() {
  return (
    <span aria-hidden="true" className="flex gap-[2px]">
      <span className="h-2.5 w-[3px] rounded-[1px] bg-current" />
      <span className="h-2.5 w-[3px] rounded-[1px] bg-current" />
    </span>
  );
}

export default function TrailheadRecordingBar({ className }: { className?: string }) {
  const { t } = useTranslation();
  const [status, setStatus] = useState<TrailheadMeetingStatus | null>(null);

  useEffect(() => {
    let cancelled = false;
    const poll = async () => {
      const next = await window.electronAPI?.trailheadMeetingStatus?.();
      if (!cancelled && next) setStatus(next);
    };
    void poll();
    const id = setInterval(poll, STATUS_POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
      // A recording must never be left paused once this bar goes away.
      void window.electronAPI?.trailheadMeetingSetPaused?.(false);
    };
  }, []);

  const paused = status?.paused ?? false;
  const togglePause = useCallback(async () => {
    const next = await window.electronAPI?.trailheadMeetingSetPaused?.(!paused);
    if (next) setStatus(next);
  }, [paused]);

  const systemWarning =
    status && !paused && status.elapsedMs > SYSTEM_SILENT_WARNING_MS && !status.systemAudioHeard
      ? status.systemAudioReceiving
        ? t("trailhead.recording.systemAudioSilent")
        : t("trailhead.recording.systemAudioMissing")
      : null;

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <button
          type="button"
          onClick={togglePause}
          aria-pressed={paused}
          className={cn(
            "flex h-[26px] shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-medium outline-none transition-colors duration-150",
            "focus-visible:ring-2 focus-visible:ring-ring",
            paused
              ? "border-amber-400/40 bg-amber-400/10 text-amber-700 hover:bg-amber-400/20 dark:text-amber-300"
              : "border-border bg-surface-3 text-foreground/80 hover:bg-surface-raised hover:text-foreground dark:border-white/10 dark:bg-surface-2"
          )}
        >
          {paused ? <Play size={11} /> : <PauseGlyph />}
          {paused ? t("trailhead.recording.resume") : t("trailhead.recording.pause")}
        </button>
        {paused && (
          <span role="status" className="text-xs font-medium text-amber-700 dark:text-amber-300">
            {t("trailhead.recording.paused")}
          </span>
        )}
        <p className="flex min-w-0 items-center gap-1.5 text-[11px] text-muted-foreground">
          <ShieldCheck size={11} className="shrink-0" />
          <span>{t("trailhead.recording.consent")}</span>
        </p>
      </div>
      {systemWarning && (
        <p role="alert" className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
          {systemWarning}
        </p>
      )}
    </div>
  );
}
