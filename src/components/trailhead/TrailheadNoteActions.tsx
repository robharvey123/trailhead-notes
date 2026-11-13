// Trailhead Notes: header actions for a note. Replaces the upstream Share
// button (a cloud link) with a transcript toggle, Markdown export and a
// rich-text copy for pasting into email.

import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Copy, Download, PanelRight, Send } from "../icons";
import { cn } from "../lib/utils";
import { useToast } from "../ui/useToast";
import {
  SPLIT_BUTTON_DIVIDER_CLASS,
  SPLIT_BUTTON_GROUP_CLASS,
  SPLIT_BUTTON_SEGMENT_CLASS,
} from "../ui/splitButton";
import TrailheadOsDialog from "./TrailheadOsDialog";

interface TrailheadNoteActionsProps {
  noteId: number;
  transcriptOpen: boolean;
  onToggleTranscript: () => void;
  /** Flushes any unsaved edit so the export reads the latest text. */
  onBeforeExport?: () => Promise<void> | void;
}

export default function TrailheadNoteActions({
  noteId,
  transcriptOpen,
  onToggleTranscript,
  onBeforeExport,
}: TrailheadNoteActionsProps) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const [osOpen, setOsOpen] = useState(false);

  const exportMarkdown = useCallback(async () => {
    await onBeforeExport?.();
    const result = await window.electronAPI.exportNote(noteId, "md");
    if (result && "error" in result && result.error) {
      toast({ title: result.error, variant: "destructive" });
    }
  }, [noteId, onBeforeExport, toast]);

  const copyRich = useCallback(async () => {
    await onBeforeExport?.();
    const result = await window.electronAPI?.trailheadCopyNoteRich?.(noteId);
    if (result?.success) toast({ title: t("trailhead.export.copied") });
    else
      toast({
        title: t("trailhead.export.copyFailed"),
        description: result?.error,
        variant: "destructive",
      });
  }, [noteId, onBeforeExport, t, toast]);

  const segment = cn(SPLIT_BUTTON_SEGMENT_CLASS, "gap-1.5 ps-2.5 pe-3");

  return (
    <>
      <div className={cn(SPLIT_BUTTON_GROUP_CLASS, "h-[30px] shrink-0")}>
        <button
          type="button"
          onClick={onToggleTranscript}
          aria-pressed={transcriptOpen}
          className={cn(segment, transcriptOpen && "bg-surface-raised text-foreground")}
        >
          <PanelRight size={13} className="text-foreground/60" />
          {transcriptOpen ? t("trailhead.transcript.hide") : t("trailhead.transcript.show")}
        </button>
        <span aria-hidden="true" className={SPLIT_BUTTON_DIVIDER_CLASS} />
        <button type="button" onClick={copyRich} className={segment}>
          <Copy size={13} className="text-foreground/60" />
          {t("trailhead.export.copy")}
        </button>
        <span aria-hidden="true" className={SPLIT_BUTTON_DIVIDER_CLASS} />
        <button
          type="button"
          onClick={exportMarkdown}
          aria-label={t("trailhead.export.markdown")}
          title={t("trailhead.export.markdown")}
          className={cn(SPLIT_BUTTON_SEGMENT_CLASS, "w-[30px] justify-center")}
        >
          <Download size={13} className="text-foreground/60" />
        </button>
        <span aria-hidden="true" className={SPLIT_BUTTON_DIVIDER_CLASS} />
        <button type="button" onClick={() => setOsOpen(true)} className={segment}>
          <Send size={13} className="text-foreground/60" />
          {t("trailhead.os.button")}
        </button>
      </div>
      <TrailheadOsDialog
        noteId={noteId}
        open={osOpen}
        onOpenChange={setOsOpen}
        onBeforeSend={onBeforeExport}
      />
    </>
  );
}
