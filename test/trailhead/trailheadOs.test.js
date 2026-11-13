const test = require("node:test");
const assert = require("node:assert/strict");

const os = require("../../src/helpers/trailheadOs");

// Friday 13 November 2026
const MEETING = new Date(2026, 10, 13, 10, 0, 0);

const ENHANCED = `## Summary
- Pricing call.

## Decisions
- None recorded.

## Actions
- [ ] Send the revised proposal (Me, Friday)
- [ ] Confirm the minimum order quantity (Them, 20 November)
- [ ] Book the factory visit (Jo Smith)
- [ ] Check the lead time (2026-12-01)
- [x] Share the price list
- [ ] Chase the contract (owner not stated)
`;

test("due dates resolve relative to the meeting date", () => {
  assert.equal(os.parseDueDate("2026-12-01", MEETING), "2026-12-01");
  assert.equal(os.parseDueDate("Friday", MEETING), "2026-11-20", "the next Friday, not today");
  assert.equal(os.parseDueDate("by Monday", MEETING), "2026-11-16");
  assert.equal(os.parseDueDate("tomorrow", MEETING), "2026-11-14");
  assert.equal(os.parseDueDate("20 November", MEETING), "2026-11-20");
  assert.equal(os.parseDueDate("3rd Jan", MEETING), "2027-01-03", "a passed date rolls to next year");
  assert.equal(os.parseDueDate("31 February", MEETING), null);
  assert.equal(os.parseDueDate("end of Q1", MEETING), null);
  assert.equal(os.parseDueDate("Me", MEETING), null);
});

test("actions are read from the Actions section with owner and due date", () => {
  const actions = os.parseActions(ENHANCED, MEETING);
  assert.deepEqual(
    actions.map((a) => [a.title, a.owner, a.dueDate, a.done]),
    [
      ["Send the revised proposal", "Me", "2026-11-20", false],
      ["Confirm the minimum order quantity", "Them", "2026-11-20", false],
      ["Book the factory visit", "Jo Smith", null, false],
      ["Check the lead time", null, "2026-12-01", false],
      ["Share the price list", null, null, true],
      ["Chase the contract (owner not stated)", null, null, false],
    ]
  );
});

test("no actions when the section is missing or says none recorded", () => {
  assert.deepEqual(os.parseActions("## Summary\n- x", MEETING), []);
  assert.deepEqual(os.parseActions("## Actions\n- None recorded.\n", MEETING), []);
  assert.deepEqual(os.parseActions("## Actions\nNone recorded.\n", MEETING), []);
});

test("meeting length comes from the last transcript timestamp", () => {
  assert.equal(os.meetingMinutes({ transcript: JSON.stringify([{ timestamp: 5 }, { timestamp: 1790 }]) }), 30);
  assert.equal(os.meetingMinutes({ transcript: JSON.stringify([{ timestamp: 20 }]) }), 1);
  assert.equal(os.meetingMinutes({ transcript: "" }), 0);
  assert.equal(os.meetingMinutes({ transcript: "plain text" }), 0);
});

function fakeFetch(handler) {
  const calls = [];
  const impl = async (url, init) => {
    calls.push({ url, method: init.method, headers: init.headers, body: init.body ? JSON.parse(init.body) : null });
    const { status = 200, json = {} } = handler(url, init) || {};
    return { ok: status >= 200 && status < 300, status, json: async () => json };
  };
  return { impl, calls };
}

test("the client sends the key as a bearer token and never puts it in an error", async () => {
  const { impl, calls } = fakeFetch(() => ({ status: 401, json: { error: "Unauthorised" } }));
  const client = os.createClient({ getKey: () => "secret-key-123", fetchImpl: impl });
  await assert.rejects(client.searchAccounts("qola"), (error) => {
    assert.equal(error.message, "Trailhead OS rejected the API key.");
    assert.doesNotMatch(error.message, /secret-key-123/);
    return true;
  });
  assert.equal(calls[0].headers.Authorization, "Bearer secret-key-123");
  assert.match(calls[0].url, /^https:\/\/app\.trailheadholdings\.uk\/api\/cowork\/accounts\?limit=20&search=qola$/);
});

test("with no key nothing is sent", async () => {
  const { impl, calls } = fakeFetch(() => ({}));
  const client = os.createClient({ getKey: () => "", fetchImpl: impl });
  await assert.rejects(client.listEngagements(), { code: "NO_KEY" });
  assert.equal(calls.length, 0);
});

test("sending creates the chosen tasks, logs time and files the notes", async () => {
  const { impl, calls } = fakeFetch((url) =>
    url.endsWith("/time") ? { json: { id: "t1", warning: { over: 2 } } } : { status: 201, json: { id: "x1" } }
  );
  const client = os.createClient({ getKey: () => "k", fetchImpl: impl });
  const note = {
    title: "Acme pricing call",
    created_at: "2026-11-13 10:00:00",
    enhanced_content: ENHANCED,
    content: "raw",
  };
  const [first, second] = os.parseActions(ENHANCED, MEETING);
  const results = await os.sendNote(client, note, {
    workstream: "consulting",
    accountId: "acc-1",
    engagementId: "eng-1",
    tasks: [first, { ...second, dueDate: null }],
    logMinutes: 45,
    fileNotes: true,
  });

  assert.deepEqual(results.tasks.map((t) => t.ok), [true, true]);
  assert.deepEqual(results.time, { ok: true, minutes: 45, warning: { over: 2 } });
  assert.deepEqual(results.notes, { ok: true });

  const [task1, task2, time, touchpoint] = calls.map((c) => c.body);
  assert.equal(task1.title, "Send the revised proposal");
  assert.equal(task1.workstream, "consulting");
  assert.equal(task1.due_date, "2026-11-20");
  assert.equal(task1.account_id, "acc-1");
  assert.match(task1.description, /From meeting: Acme pricing call \(2026-11-13\)/);
  assert.match(task1.description, /Owner: Me/);
  assert.equal(task2.due_date, undefined);
  assert.match(task2.description, /Due: 20 November/, "an unparsed date is kept as text");
  assert.deepEqual(
    { m: time.duration_minutes, e: time.engagement_id, d: time.entry_date },
    { m: 45, e: "eng-1", d: "2026-11-13" }
  );
  assert.equal(touchpoint.type, "meeting");
  assert.equal(touchpoint.subject, "Acme pricing call");
  assert.equal(touchpoint.body, ENHANCED.trim());
  assert.doesNotMatch(JSON.stringify(calls.map((c) => c.body)), /transcript/i);
});

test("one failed step does not stop the rest, and missing targets are reported", async () => {
  const { impl } = fakeFetch((url) =>
    url.endsWith("/tasks") ? { status: 400, json: { error: "workstream is required" } } : { status: 201, json: {} }
  );
  const client = os.createClient({ getKey: () => "k", fetchImpl: impl });
  const note = { title: "T", created_at: "2026-11-13 10:00:00", enhanced_content: "## Actions\n- [ ] A" };
  const results = await os.sendNote(client, note, {
    workstream: "",
    accountId: null,
    engagementId: null,
    tasks: os.parseActions(note.enhanced_content, MEETING),
    logMinutes: 30,
    fileNotes: true,
  });
  assert.deepEqual(results.tasks, [{ title: "A", ok: false, error: "workstream is required" }]);
  assert.equal(results.time.ok, false);
  assert.equal(results.notes.ok, false);
});
