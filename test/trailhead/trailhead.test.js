const test = require("node:test");
const assert = require("node:assert/strict");
const { DatabaseSync } = require("node:sqlite");

const exporter = require("../../src/helpers/trailheadExport");
const content = require("../../src/helpers/trailheadContent");
const meeting = require("../../src/helpers/trailheadMeeting");

const NOTE = {
  title: "Acme sales call",
  created_at: "2026-11-12 14:00:00",
  participants: JSON.stringify([{ name: "Jo Smith" }]),
  content: "- pricing?\n- next step",
  enhanced_content: "## Pricing\n\n- Quoted **£4,200** per month\n\n## Actions\n\n- [ ] Send proposal (Me, Friday)",
  transcript: JSON.stringify([
    { text: "Hello there", source: "mic", speaker: "you", timestamp: 1 },
    { text: "Hi, thanks for joining", source: "system", speaker: "speaker_0", timestamp: 3 },
  ]),
};

test("markdown export has enhanced notes, raw notes and transcript, in that order", () => {
  const md = exporter.buildNoteMarkdown(NOTE);
  const enhanced = md.indexOf("## Enhanced notes");
  const raw = md.indexOf("## My notes");
  const transcript = md.indexOf("## Transcript");
  assert.ok(enhanced > 0 && raw > enhanced && transcript > raw);
  assert.match(md, /^# Acme sales call/);
  assert.match(md, /### Pricing/, "section headings nest under Enhanced notes");
  assert.match(md, /- pricing\?/);
  assert.match(md, /Hello there/);
  assert.match(md, /Hi, thanks for joining/);
});

test("markdown export copes with a note that has not been enhanced or recorded", () => {
  const md = exporter.buildNoteMarkdown({ title: "", content: "just notes" });
  assert.match(md, /^# Untitled/);
  assert.match(md, /_Not enhanced yet\._/);
  assert.match(md, /just notes/);
  assert.match(md, /_No transcript\._/);
});

test("shareable copy is HTML plus plain text of the enhanced notes only", () => {
  const { html, text } = exporter.buildShareable(NOTE);
  assert.match(html, /<h1>Acme sales call<\/h1>/);
  assert.match(html, /<strong>£4,200<\/strong>/);
  assert.match(html, /<ul><li>/);
  assert.doesNotMatch(html, /Hello there/, "transcript stays out of the email copy");
  assert.doesNotMatch(text, /\*\*/);
  assert.match(text, /Quoted £4,200 per month/);
});

test("markdownToHtml escapes HTML and closes nested lists", () => {
  const html = exporter.markdownToHtml("- a <b>\n  - nested\n- c\n\npara");
  assert.match(html, /a &lt;b&gt;/);
  assert.equal((html.match(/<ul>/g) || []).length, (html.match(/<\/ul>/g) || []).length);
  assert.match(html, /<p>para<\/p>/);
});

test("the six default templates are present and free of em dashes", () => {
  const templates = content.loadTemplates();
  assert.deepEqual(
    templates.map((t) => t.name),
    [
      "General meeting",
      "Sales call",
      "Client catch-up",
      "1:1",
      "Discovery call",
      "Supplier or distributor call",
    ]
  );
  for (const template of templates) {
    const headings = template.sections.map((s) => s.heading);
    assert.deepEqual(headings.slice(-2), ["Decisions", "Actions"], template.name);
    assert.doesNotMatch(JSON.stringify(template), /[–—]/, template.name);
  }
});

test("templates are seeded once and a deleted template does not come back", () => {
  // better-sqlite3 is built for Electron; node:sqlite matches its API closely
  // enough once it has a transaction() helper.
  const db = new DatabaseSync(":memory:");
  db.transaction = (fn) => () => fn();
  db.exec(`CREATE TABLE actions (
    id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
    prompt TEXT NOT NULL, icon TEXT NOT NULL DEFAULT 'sparkles', is_builtin INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0, translation_key TEXT, client_id TEXT,
    kind TEXT NOT NULL DEFAULT 'template', sections TEXT, output TEXT)`);

  content.seedTemplates(db);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM actions").get().n, 6);
  const general = db
    .prepare("SELECT * FROM actions WHERE client_id = ?")
    .get(content.DEFAULT_TEMPLATE_CLIENT_ID);
  assert.equal(general.name, "General meeting");
  assert.equal(general.is_builtin, 0);

  db.prepare("DELETE FROM actions WHERE client_id = ?").run("trailhead:sales-call");
  db.prepare("UPDATE actions SET name = 'My general' WHERE id = ?").run(general.id);
  content.seedTemplates(db);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM actions").get().n, 5);
  assert.equal(
    db.prepare("SELECT name FROM actions WHERE id = ?").get(general.id).name,
    "My general",
    "an edited template is left alone"
  );
});

test("channel health tracks whether the other side was heard", () => {
  const silent = Buffer.alloc(4800);
  const loud = Buffer.alloc(4800);
  for (let i = 0; i < loud.length; i += 2) loud.writeInt16LE(i % 4 === 0 ? 4000 : -4000, i);

  meeting.reset();
  assert.equal(meeting.observe("system", silent, false), false);
  assert.deepEqual(
    { receiving: meeting.status().systemAudioReceiving, heard: meeting.status().systemAudioHeard },
    { receiving: true, heard: false },
    "a tap that delivers only silence is receiving but not heard"
  );
  meeting.observe("system", loud, false);
  assert.equal(meeting.status().systemAudioHeard, true);
  meeting.observe("mic", loud, false);
  assert.equal(meeting.status().micHeard, true);

  meeting.reset();
  assert.equal(meeting.status().systemAudioHeard, false, "reset clears the previous session");
});

test("pause drops audio from both channels until resumed, and a new session starts unpaused", async () => {
  const handlers = {};
  meeting.register({ handle: (channel, fn) => (handlers[channel] = fn) });
  const chunk = Buffer.alloc(4800, 1);

  meeting.reset();
  assert.equal((await handlers["trailhead-meeting-set-paused"](null, true)).paused, true);
  assert.equal(meeting.observe("mic", chunk, false), true);
  assert.equal(meeting.observe("system", chunk, false), true);
  assert.equal(meeting.status().systemAudioReceiving, false, "paused audio is not counted");

  await handlers["trailhead-meeting-set-paused"](null, false);
  assert.equal(meeting.observe("mic", chunk, false), false);

  await handlers["trailhead-meeting-set-paused"](null, true);
  meeting.reset();
  assert.equal(meeting.status().paused, false);
});
