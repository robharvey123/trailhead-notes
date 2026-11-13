// Trailhead Notes: "Send to Trailhead OS" for one note.
//
// One dialog, three optional steps: create tasks from the Actions in the
// enhanced notes, log the meeting time against an engagement, and file the
// enhanced notes on an account. Nothing is sent until Send is pressed.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, Loader2, X } from "../icons";
import { cn } from "../lib/utils";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import { Input, INPUT_CLASS } from "../ui/input";
import type {
  TrailheadOsAction,
  TrailheadOsEngagement,
  TrailheadOsSendResults,
  TrailheadOsStatus,
} from "../../types/electron";

interface TrailheadOsDialogProps {
  noteId: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Flushes any unsaved edit so the OS receives the latest text. */
  onBeforeSend?: () => Promise<void> | void;
}

interface TaskRow extends TrailheadOsAction {
  selected: boolean;
}

const LAST_WORKSTREAM_KEY = "trailheadOsLastWorkstream";
const SECTION_CLASS = "rounded-xl border border-border/70 p-3";
const LABEL_CLASS = "text-xs font-medium text-foreground/70";
const SELECT_CLASS = cn(INPUT_CLASS, "h-9 w-full appearance-auto text-sm");

function readLastWorkstream(): string {
  try {
    return localStorage.getItem(LAST_WORKSTREAM_KEY) || "";
  } catch {
    return "";
  }
}

function ResultLine({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2 text-sm">
      {ok ? (
        <Check size={14} className="mt-0.5 shrink-0 text-success" />
      ) : (
        <X size={14} className="mt-0.5 shrink-0 text-destructive" />
      )}
      <span className={ok ? "text-foreground/85" : "text-destructive"}>{children}</span>
    </li>
  );
}

export default function TrailheadOsDialog({
  noteId,
  open,
  onOpenChange,
  onBeforeSend,
}: TrailheadOsDialogProps) {
  const { t } = useTranslation();
  const [status, setStatus] = useState<TrailheadOsStatus | null>(null);
  const [keyDraft, setKeyDraft] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [hasEnhanced, setHasEnhanced] = useState(false);
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [minutes, setMinutes] = useState(0);
  const [logTime, setLogTime] = useState(false);
  const [fileNotes, setFileNotes] = useState(false);

  const [workstream, setWorkstream] = useState(readLastWorkstream);
  const [engagements, setEngagements] = useState<TrailheadOsEngagement[]>([]);
  const [engagementId, setEngagementId] = useState("");
  const [accountQuery, setAccountQuery] = useState("");
  const [accounts, setAccounts] = useState<Array<{ id: string; name: string }>>([]);
  const [account, setAccount] = useState<{ id: string; name: string } | null>(null);

  const [sending, setSending] = useState(false);
  const [results, setResults] = useState<TrailheadOsSendResults | null>(null);
  const searchSeq = useRef(0);

  const lookup = useCallback(async (query: string) => {
    const seq = (searchSeq.current += 1);
    const found = await window.electronAPI?.trailheadOsLookup?.(query);
    if (seq !== searchSeq.current || !found) return;
    if (!found.success) {
      setError(found.error || null);
      return;
    }
    setError(null);
    setAccounts(found.accounts || []);
    setEngagements(found.engagements || []);
  }, []);

  // Load everything each time the dialog opens.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setResults(null);
    setError(null);
    setLoading(true);
    void (async () => {
      await onBeforeSend?.();
      const [nextStatus, prepared] = await Promise.all([
        window.electronAPI?.trailheadOsStatus?.(),
        window.electronAPI?.trailheadOsPrepare?.(noteId),
      ]);
      if (cancelled) return;
      setStatus(nextStatus ?? null);
      if (prepared?.success) {
        setTitle(prepared.title || "");
        setHasEnhanced(Boolean(prepared.hasEnhanced));
        setTasks((prepared.actions || []).map((action) => ({ ...action, selected: !action.done })));
        setMinutes(prepared.minutes || 0);
        setLogTime(false);
        setFileNotes(Boolean(prepared.hasEnhanced));
      } else if (prepared?.error) {
        setError(prepared.error);
      }
      if (nextStatus?.configured) await lookup("");
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
    // onBeforeSend is recreated by the parent on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, noteId, lookup]);

  // Debounced account search.
  useEffect(() => {
    if (!open || !status?.configured || account) return;
    const id = setTimeout(() => void lookup(accountQuery), 250);
    return () => clearTimeout(id);
  }, [accountQuery, account, lookup, open, status?.configured]);

  const saveKey = useCallback(async () => {
    const value = keyDraft.trim();
    if (!value) return;
    setLoading(true);
    const saved = await window.electronAPI?.trailheadOsSetKey?.(value);
    setKeyDraft("");
    if (saved?.success) {
      const nextStatus = await window.electronAPI?.trailheadOsStatus?.();
      setStatus(nextStatus ?? null);
      await lookup("");
    } else {
      setError(saved?.error || t("trailhead.os.keySaveFailed"));
    }
    setLoading(false);
  }, [keyDraft, lookup, t]);

  const chooseEngagement = useCallback(
    (id: string) => {
      setEngagementId(id);
      const engagement = engagements.find((e) => e.id === id);
      // An engagement implies its end client, unless one is already chosen.
      if (engagement?.accountId && !account) {
        setAccount({ id: engagement.accountId, name: engagement.accountName });
      }
    },
    [account, engagements]
  );

  const selectedTasks = useMemo(() => tasks.filter((task) => task.selected), [tasks]);
  const willLogTime = logTime && minutes > 0;
  const nothingChosen = selectedTasks.length === 0 && !willLogTime && !fileNotes;
  const blocker =
    selectedTasks.length > 0 && !workstream
      ? t("trailhead.os.needWorkstream")
      : willLogTime && !engagementId
        ? t("trailhead.os.needEngagement")
        : fileNotes && !account && !engagementId
          ? t("trailhead.os.needAccount")
          : null;

  const send = useCallback(async () => {
    setSending(true);
    setError(null);
    try {
      localStorage.setItem(LAST_WORKSTREAM_KEY, workstream);
    } catch {
      // Remembering the workstream is a convenience only.
    }
    const response = await window.electronAPI?.trailheadOsSend?.(noteId, {
      workstream,
      accountId: account?.id ?? null,
      engagementId: engagementId || null,
      tasks: selectedTasks,
      logMinutes: willLogTime ? minutes : 0,
      fileNotes,
    });
    if (response?.success && response.results) setResults(response.results);
    else setError(response?.error || t("trailhead.os.sendFailed"));
    setSending(false);
  }, [
    account,
    engagementId,
    fileNotes,
    minutes,
    noteId,
    selectedTasks,
    t,
    willLogTime,
    workstream,
  ]);

  const body = () => {
    if (loading && !status) {
      return (
        <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
          <Loader2 size={14} className="animate-spin" />
          {t("trailhead.os.loading")}
        </div>
      );
    }

    if (!status?.configured) {
      return (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted-foreground">{t("trailhead.os.keyHelp")}</p>
          <label htmlFor="trailhead-os-key" className={LABEL_CLASS}>
            {t("trailhead.os.keyLabel")}
          </label>
          <div className="flex gap-2">
            <Input
              id="trailhead-os-key"
              type="password"
              autoComplete="off"
              value={keyDraft}
              onChange={(event) => setKeyDraft(event.target.value)}
              onKeyDown={(event) => event.key === "Enter" && void saveKey()}
              placeholder={t("trailhead.os.keyPlaceholder")}
            />
            <Button onClick={saveKey} disabled={!keyDraft.trim() || loading}>
              {t("trailhead.os.keySave")}
            </Button>
          </div>
        </div>
      );
    }

    if (results) {
      const timeWarning = results.time?.ok && results.time.warning;
      return (
        <ul className="flex flex-col gap-1.5">
          {results.tasks.map((task, index) => (
            <ResultLine key={`${task.title}-${index}`} ok={task.ok}>
              {task.ok
                ? t("trailhead.os.resultTask", { title: task.title })
                : t("trailhead.os.resultTaskFailed", { title: task.title, error: task.error })}
            </ResultLine>
          ))}
          {results.time && (
            <ResultLine ok={results.time.ok}>
              {results.time.ok
                ? t("trailhead.os.resultTime", { minutes: results.time.minutes })
                : t("trailhead.os.resultFailed", { error: results.time.error })}
            </ResultLine>
          )}
          {timeWarning ? (
            <li className="ps-6 text-xs font-medium text-amber-700 dark:text-amber-300">
              {t("trailhead.os.resultOverage")}
            </li>
          ) : null}
          {results.notes && (
            <ResultLine ok={results.notes.ok}>
              {results.notes.ok
                ? t("trailhead.os.resultNotes")
                : t("trailhead.os.resultFailed", { error: results.notes.error })}
            </ResultLine>
          )}
        </ul>
      );
    }

    return (
      <div className="flex max-h-[60vh] flex-col gap-3 overflow-y-auto pe-1">
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1">
            <label htmlFor="trailhead-os-engagement" className={LABEL_CLASS}>
              {t("trailhead.os.engagement")}
            </label>
            <select
              id="trailhead-os-engagement"
              className={SELECT_CLASS}
              value={engagementId}
              onChange={(event) => chooseEngagement(event.target.value)}
            >
              <option value="">{t("trailhead.os.none")}</option>
              {engagements.map((engagement) => (
                <option key={engagement.id} value={engagement.id}>
                  {[engagement.code, engagement.name].filter(Boolean).join(" · ")}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="trailhead-os-workstream" className={LABEL_CLASS}>
              {t("trailhead.os.workstream")}
            </label>
            <select
              id="trailhead-os-workstream"
              className={SELECT_CLASS}
              value={workstream}
              onChange={(event) => setWorkstream(event.target.value)}
            >
              <option value="">{t("trailhead.os.choose")}</option>
              {status.workstreams.map((item) => (
                <option key={item.slug} value={item.slug}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="trailhead-os-account" className={LABEL_CLASS}>
            {t("trailhead.os.account")}
          </label>
          {account ? (
            <div className="flex h-9 items-center justify-between rounded-lg border border-border/70 bg-surface-2 px-3 text-sm">
              <span className="truncate">{account.name}</span>
              <button
                type="button"
                onClick={() => setAccount(null)}
                aria-label={t("trailhead.os.clearAccount")}
                className="rounded p-1 text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X size={12} />
              </button>
            </div>
          ) : (
            <>
              <Input
                id="trailhead-os-account"
                value={accountQuery}
                onChange={(event) => setAccountQuery(event.target.value)}
                placeholder={t("trailhead.os.accountPlaceholder")}
                autoComplete="off"
              />
              {accountQuery.trim() && (
                <ul className="max-h-28 overflow-y-auto rounded-lg border border-border/70">
                  {accounts.length === 0 ? (
                    <li className="px-3 py-2 text-xs text-muted-foreground">
                      {t("trailhead.os.noAccounts")}
                    </li>
                  ) : (
                    accounts.map((item) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setAccount(item);
                            setAccountQuery("");
                          }}
                          className="block w-full truncate px-3 py-1.5 text-start text-sm outline-none hover:bg-surface-raised focus-visible:bg-surface-raised"
                        >
                          {item.name}
                        </button>
                      </li>
                    ))
                  )}
                </ul>
              )}
            </>
          )}
        </div>

        <fieldset className={SECTION_CLASS}>
          <legend className="px-1 text-xs font-semibold text-foreground/80">
            {t("trailhead.os.tasksTitle", { count: selectedTasks.length })}
          </legend>
          {tasks.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              {hasEnhanced ? t("trailhead.os.noActions") : t("trailhead.os.notEnhanced")}
            </p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {tasks.map((task, index) => (
                <li key={`${task.title}-${index}`}>
                  <label className="flex cursor-pointer items-start gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="mt-1 accent-primary"
                      checked={task.selected}
                      onChange={(event) =>
                        setTasks((current) =>
                          current.map((row, i) =>
                            i === index ? { ...row, selected: event.target.checked } : row
                          )
                        )
                      }
                    />
                    <span className="min-w-0">
                      <span className="block [overflow-wrap:anywhere]">{task.title}</span>
                      {(task.owner || task.dueDate || task.dueText) && (
                        <span className="block text-xs text-muted-foreground">
                          {[task.owner, task.dueDate || task.dueText].filter(Boolean).join(" · ")}
                        </span>
                      )}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </fieldset>

        <fieldset className={SECTION_CLASS}>
          <legend className="px-1 text-xs font-semibold text-foreground/80">
            {t("trailhead.os.timeTitle")}
          </legend>
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="accent-primary"
              checked={logTime}
              onChange={(event) => setLogTime(event.target.checked)}
            />
            <span>{t("trailhead.os.timeLabel")}</span>
            <input
              type="number"
              min={0}
              max={1440}
              inputMode="numeric"
              aria-label={t("trailhead.os.timeMinutes")}
              value={minutes}
              onChange={(event) => setMinutes(Math.max(0, Number(event.target.value) || 0))}
              className={cn(INPUT_CLASS, "h-8 w-20 text-sm tabular-nums")}
            />
            <span className="text-muted-foreground">{t("trailhead.os.timeUnit")}</span>
          </label>
        </fieldset>

        <fieldset className={SECTION_CLASS}>
          <legend className="px-1 text-xs font-semibold text-foreground/80">
            {t("trailhead.os.notesTitle")}
          </legend>
          <label className="flex cursor-pointer items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-1 accent-primary"
              checked={fileNotes}
              onChange={(event) => setFileNotes(event.target.checked)}
            />
            <span>
              {t("trailhead.os.notesLabel")}
              <span className="block text-xs text-muted-foreground">
                {t("trailhead.os.notesHint")}
              </span>
            </span>
          </label>
        </fieldset>
      </div>
    );
  };

  const showSend = Boolean(status?.configured) && !results;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{t("trailhead.os.title")}</DialogTitle>
          <DialogDescription>
            {title
              ? t("trailhead.os.description", { title })
              : t("trailhead.os.descriptionUntitled")}
          </DialogDescription>
        </DialogHeader>

        {body()}

        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        {showSend && blocker && !nothingChosen && (
          <p className="text-xs text-amber-700 dark:text-amber-300">{blocker}</p>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {results ? t("trailhead.os.done") : t("trailhead.os.cancel")}
          </Button>
          {showSend && (
            <Button onClick={send} disabled={sending || nothingChosen || Boolean(blocker)}>
              {sending && <Loader2 size={14} className="animate-spin" />}
              {t("trailhead.os.send")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
