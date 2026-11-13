// Trailhead Notes: link to Trailhead OS (app.trailheadholdings.uk).
//
// After a meeting the user can, from one dialog on the note:
//   - create Trailhead OS tasks from the Actions in the enhanced notes
//   - log the meeting's duration against an engagement
//   - file the enhanced notes on an account as a "meeting" touchpoint
//
// Nothing is sent automatically. Every request is the result of pressing Send
// in that dialog, and goes only to TRAILHEAD_OS_BASE_URL.
//
// The Cowork API key lives in the encrypted secret store (see environment.js,
// TRAILHEAD_OS_API_KEY). It is read here in the main process and never handed
// to a window, logged, or included in an error message.

const TRAILHEAD_OS_BASE_URL = "https://app.trailheadholdings.uk";
const KEY_NAME = "TRAILHEAD_OS_API_KEY";
const REQUEST_TIMEOUT_MS = 20_000;

const WORKSTREAMS = [
  { slug: "consulting", label: "Consulting" },
  { slug: "brand-sales", label: "Brand sales" },
  { slug: "ecommerce", label: "eBay & Amazon" },
  { slug: "app-dev", label: "App development" },
  { slug: "mvp-cricket", label: "MVP Cricket" },
  { slug: "personal", label: "Personal" },
];

// ---------------------------------------------------------------------------
// Pure helpers (unit tested)
// ---------------------------------------------------------------------------

function sectionBody(markdown, heading) {
  const lines = String(markdown || "").split(/\r?\n/);
  const start = lines.findIndex((line) =>
    new RegExp(`^#{1,6}\\s+${heading}\\s*$`, "i").test(line.trim())
  );
  if (start === -1) return [];
  const body = [];
  for (let i = start + 1; i < lines.length; i += 1) {
    if (/^#{1,6}\s+/.test(lines[i].trim())) break;
    body.push(lines[i]);
  }
  return body;
}

const MONTHS = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};
const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

function isoDate(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * Turns a stated due date into YYYY-MM-DD, relative to the meeting date.
 * Understands ISO dates, "14 November", "14 Nov 2026", weekday names (the next
 * one after the meeting), "today" and "tomorrow". Anything else returns null
 * and the wording is kept in the task description instead.
 */
function parseDueDate(text, meetingDate = new Date()) {
  const value = String(text || "")
    .trim()
    .toLowerCase()
    .replace(/^(by|on|before|due)\s+/, "");
  if (!value) return null;

  const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) return value;

  const base = new Date(meetingDate.getFullYear(), meetingDate.getMonth(), meetingDate.getDate());
  if (value === "today") return isoDate(base);
  if (value === "tomorrow") {
    base.setDate(base.getDate() + 1);
    return isoDate(base);
  }

  const weekday = WEEKDAYS.indexOf(value.replace(/^next\s+/, ""));
  if (weekday !== -1) {
    const ahead = (weekday - base.getDay() + 7) % 7 || 7;
    base.setDate(base.getDate() + ahead);
    return isoDate(base);
  }

  const dayMonth = value.match(/^(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3,9})\.?(?:\s+(\d{4}))?$/);
  if (dayMonth) {
    const month = MONTHS[dayMonth[2].slice(0, 3)];
    if (month === undefined) return null;
    const day = Number(dayMonth[1]);
    let year = dayMonth[3] ? Number(dayMonth[3]) : base.getFullYear();
    let date = new Date(year, month, day);
    // A date with no year that has already passed means next year.
    if (!dayMonth[3] && date < base) date = new Date((year += 1), month, day);
    if (date.getMonth() !== month || date.getDate() !== day) return null;
    return isoDate(date);
  }

  return null;
}

/**
 * Reads the Actions section of enhanced notes. Each action is written as
 * `- [ ] Action (Owner, due date)`; the brackets are optional and may hold an
 * owner, a date, or both.
 */
function parseActions(markdown, meetingDate = new Date()) {
  const actions = [];
  for (const raw of sectionBody(markdown, "Actions")) {
    const item = raw.match(/^\s*[-*+]\s+(?:\[( |x|X)\]\s+)?(.*)$/);
    if (!item) continue;
    let text = item[2].trim();
    if (!text || /^none recorded\.?$/i.test(text)) continue;

    let owner = null;
    let dueText = null;
    const trailing = text.match(/^(.*\S)\s*\(([^()]*)\)\s*\.?$/);
    if (trailing) {
      const parts = trailing[2]
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean);
      const dateIndex = parts.findIndex((part) => parseDueDate(part, meetingDate));
      if (dateIndex !== -1) dueText = parts.splice(dateIndex, 1)[0];
      // What is left is the owner, unless it is clearly not a name.
      const rest = parts.join(", ");
      if (rest && rest.length <= 40 && !/\b(stated|tbd|unknown|unclear)\b/i.test(rest))
        owner = rest;
      if (owner || dueText) text = trailing[1].trim();
    }

    actions.push({
      title: text.replace(/\.$/, ""),
      owner,
      dueText,
      dueDate: dueText ? parseDueDate(dueText, meetingDate) : null,
      done: item[1] === "x" || item[1] === "X",
    });
  }
  return actions;
}

/** Recording length in whole minutes, from the last transcript timestamp. */
function meetingMinutes(note) {
  try {
    const segments = JSON.parse(note.transcript || "[]");
    if (!Array.isArray(segments) || segments.length === 0) return 0;
    const last = Math.max(...segments.map((s) => Number(s.timestamp) || 0));
    return last > 0 ? Math.max(1, Math.ceil(last / 60)) : 0;
  } catch {
    return 0;
  }
}

function noteDate(note) {
  const value = String(note.created_at || "").trim();
  if (!value) return new Date();
  const hasZone = /[zZ]|[+-]\d{2}:?\d{2}$/.test(value);
  const date = new Date(hasZone ? value : `${value.replace(" ", "T")}Z`);
  return Number.isNaN(date.getTime()) ? new Date() : date;
}

/** The API returns either a bare array or an object wrapping one. */
function asList(payload) {
  if (Array.isArray(payload)) return payload;
  if (payload && typeof payload === "object") {
    for (const key of ["data", "items", "results", "accounts", "engagements", "tasks"]) {
      if (Array.isArray(payload[key])) return payload[key];
    }
  }
  return [];
}

// ---------------------------------------------------------------------------
// API client
// ---------------------------------------------------------------------------

function createClient({ getKey, fetchImpl = fetch, baseUrl = TRAILHEAD_OS_BASE_URL }) {
  async function request(method, path, body) {
    const key = (getKey() || "").trim();
    if (!key) {
      const error = new Error("Add your Trailhead OS API key first.");
      error.code = "NO_KEY";
      throw error;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    let response;
    try {
      response = await fetchImpl(`${baseUrl}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${key}`,
          Accept: "application/json",
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });
    } catch (cause) {
      throw new Error(
        cause?.name === "AbortError"
          ? "Trailhead OS did not respond in time."
          : "Could not reach Trailhead OS. Check your connection."
      );
    } finally {
      clearTimeout(timer);
    }

    let payload = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
    if (!response.ok) {
      const error = new Error(
        response.status === 401
          ? "Trailhead OS rejected the API key."
          : (payload && (payload.error || payload.message)) ||
              `Trailhead OS returned an error (${response.status}).`
      );
      error.status = response.status;
      throw error;
    }
    return payload;
  }

  return {
    async searchAccounts(query) {
      const search = String(query || "").trim();
      const path = `/api/cowork/accounts?limit=20${search ? `&search=${encodeURIComponent(search)}` : ""}`;
      return asList(await request("GET", path)).map((a) => ({ id: a.id, name: a.name }));
    },

    async listEngagements() {
      const all = asList(await request("GET", "/api/cowork/engagements?limit=100"));
      return all
        .filter((e) => !e.status || /^(active|draft)$/i.test(e.status))
        .map((e) => ({
          id: e.id,
          code: e.code || "",
          name: e.name || "",
          status: e.status || "",
          accountId: e.end_client?.id || e.end_client_account_id || null,
          accountName: e.end_client?.name || "",
        }));
    },

    createTask: (task) => request("POST", "/api/cowork/tasks", task),
    logTime: (entry) => request("POST", "/api/cowork/time", entry),
    createTouchpoint: (touchpoint) => request("POST", "/api/cowork/touchpoints", touchpoint),
  };
}

/**
 * Runs the chosen steps in order and reports each one. A failed step does not
 * stop the others, so one bad task never loses the time entry or the notes.
 */
async function sendNote(client, note, options) {
  const results = { tasks: [], time: null, notes: null };
  const title = (note.title || "Untitled meeting").trim();
  const meetingDay = isoDate(noteDate(note));

  for (const task of Array.isArray(options.tasks) ? options.tasks : []) {
    const taskTitle = String(task.title || "").trim();
    if (!taskTitle) continue;
    const description = [
      `From meeting: ${title} (${meetingDay})`,
      task.owner ? `Owner: ${task.owner}` : null,
      task.dueText && !task.dueDate ? `Due: ${task.dueText}` : null,
    ]
      .filter(Boolean)
      .join("\n");
    try {
      const created = await client.createTask({
        title: taskTitle,
        workstream: options.workstream,
        description,
        ...(task.dueDate ? { due_date: task.dueDate } : {}),
        ...(options.accountId ? { account_id: options.accountId } : {}),
      });
      results.tasks.push({ title: taskTitle, ok: true, id: created?.id || null });
    } catch (error) {
      results.tasks.push({ title: taskTitle, ok: false, error: error.message });
    }
  }

  const minutes = Math.round(Number(options.logMinutes) || 0);
  if (minutes > 0) {
    if (!options.engagementId) {
      results.time = { ok: false, error: "Choose an engagement to log time against." };
    } else {
      try {
        const entry = await client.logTime({
          duration_minutes: minutes,
          engagement_id: options.engagementId,
          entry_date: meetingDay,
          description: `Meeting: ${title}`,
          ...(options.accountId ? { account_id: options.accountId } : {}),
        });
        results.time = { ok: true, minutes, warning: entry?.warning || null };
      } catch (error) {
        results.time = { ok: false, error: error.message };
      }
    }
  }

  if (options.fileNotes) {
    const body = (note.enhanced_content || note.content || "").trim();
    if (!options.accountId && !options.engagementId) {
      results.notes = { ok: false, error: "Choose an account or engagement to file the notes on." };
    } else if (!body) {
      results.notes = { ok: false, error: "This note has no content to file yet." };
    } else {
      try {
        await client.createTouchpoint({
          type: "meeting",
          subject: title,
          body,
          occurred_at: noteDate(note).toISOString(),
          ...(options.accountId ? { account_id: options.accountId } : {}),
          ...(options.engagementId ? { engagement_id: options.engagementId } : {}),
        });
        results.notes = { ok: true };
      } catch (error) {
        results.notes = { ok: false, error: error.message };
      }
    }
  }

  return results;
}

// ---------------------------------------------------------------------------
// IPC
// ---------------------------------------------------------------------------

function register(ipcMain, { environmentManager, databaseManager }) {
  const getKey = () => environmentManager._getKey(KEY_NAME);
  const client = createClient({ getKey });
  const guard =
    (fn) =>
    async (_event, ...args) => {
      try {
        return { success: true, ...(await fn(...args)) };
      } catch (error) {
        return { success: false, error: error.message, code: error.code || null };
      }
    };

  ipcMain.handle("trailhead-os-status", () => ({
    configured: Boolean((getKey() || "").trim()),
    baseUrl: TRAILHEAD_OS_BASE_URL,
    workstreams: WORKSTREAMS,
  }));

  ipcMain.handle(
    "trailhead-os-set-key",
    guard(async (key) => {
      await environmentManager._saveKey(KEY_NAME, String(key || "").trim());
      return {};
    })
  );

  ipcMain.handle(
    "trailhead-os-lookup",
    guard(async (accountQuery) => {
      const [accounts, engagements] = await Promise.all([
        client.searchAccounts(accountQuery),
        client.listEngagements(),
      ]);
      return { accounts, engagements };
    })
  );

  ipcMain.handle(
    "trailhead-os-prepare",
    guard(async (noteId) => {
      const note = databaseManager.getNote(noteId);
      if (!note) throw new Error("Note not found");
      return {
        title: note.title || "",
        hasEnhanced: Boolean((note.enhanced_content || "").trim()),
        minutes: meetingMinutes(note),
        actions: parseActions(note.enhanced_content || "", noteDate(note)),
      };
    })
  );

  ipcMain.handle(
    "trailhead-os-send",
    guard(async (noteId, options) => {
      const note = databaseManager.getNote(noteId);
      if (!note) throw new Error("Note not found");
      return { results: await sendNote(client, note, options || {}) };
    })
  );
}

module.exports = {
  TRAILHEAD_OS_BASE_URL,
  KEY_NAME,
  WORKSTREAMS,
  parseActions,
  parseDueDate,
  meetingMinutes,
  asList,
  createClient,
  sendNote,
  register,
};
