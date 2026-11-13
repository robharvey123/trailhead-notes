// Trailhead Notes: the enhance prompt and the default templates.
//
// Enhance prompt
//   One Markdown file the user can edit without rebuilding:
//     <userData>/enhance-prompt.md
//   It is created on first use as a copy of the bundled default at
//   src/config/trailhead/enhance-prompt.md. Deleting it restores the default.
//
// Templates
//   src/config/trailhead/templates.json is seeded into the `actions` table as
//   ordinary (non built-in) templates, so they can be edited or deleted in the
//   app. Each is seeded once; a marker row stops a deleted template returning.

const fs = require("fs");
const path = require("path");

const CONFIG_DIR = path.join(__dirname, "..", "config", "trailhead");
const DEFAULT_PROMPT_PATH = path.join(CONFIG_DIR, "enhance-prompt.md");
const TEMPLATES_PATH = path.join(CONFIG_DIR, "templates.json");
const USER_PROMPT_FILE = "enhance-prompt.md";

const TEMPLATE_CLIENT_ID_PREFIX = "trailhead:";
const DEFAULT_TEMPLATE_CLIENT_ID = `${TEMPLATE_CLIENT_ID_PREFIX}general-meeting`;

function userPromptPath() {
  const { app } = require("electron");
  return path.join(app.getPath("userData"), USER_PROMPT_FILE);
}

function readDefaultPrompt() {
  return fs.readFileSync(DEFAULT_PROMPT_PATH, "utf8");
}

/** The enhance rules, from the user's editable copy (created on first use). */
function getEnhancePrompt() {
  const target = userPromptPath();
  try {
    if (!fs.existsSync(target)) {
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, readDefaultPrompt(), "utf8");
    }
    const text = fs.readFileSync(target, "utf8").trim();
    if (text) return { prompt: text, path: target };
  } catch {
    // Fall back to the bundled default below.
  }
  return { prompt: readDefaultPrompt().trim(), path: target };
}

function loadTemplates() {
  const parsed = JSON.parse(fs.readFileSync(TEMPLATES_PATH, "utf8"));
  return Array.isArray(parsed.templates) ? parsed.templates : [];
}

/** Adds any template from templates.json that has never been seeded. */
function seedTemplates(db) {
  db.exec(
    "CREATE TABLE IF NOT EXISTS trailhead_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)"
  );
  const isSeeded = db.prepare("SELECT 1 FROM trailhead_meta WHERE key = ?");
  const markSeeded = db.prepare(
    "INSERT OR IGNORE INTO trailhead_meta (key, value) VALUES (?, ?)"
  );
  const exists = db.prepare("SELECT 1 FROM actions WHERE client_id = ?");
  const insert = db.prepare(
    "INSERT INTO actions (name, description, prompt, icon, is_builtin, sort_order, translation_key, client_id, kind, sections, output) VALUES (?, ?, ?, 'sparkles', 0, ?, NULL, ?, 'template', ?, NULL)"
  );

  const templates = loadTemplates();
  db.transaction(() => {
    templates.forEach((template, index) => {
      if (!template?.id || !template?.name) return;
      const markerKey = `template-seeded:${template.id}`;
      if (isSeeded.get(markerKey)) return;
      const clientId = `${TEMPLATE_CLIENT_ID_PREFIX}${template.id}`;
      if (!exists.get(clientId)) {
        insert.run(
          template.name,
          template.description || "",
          template.prompt || "",
          index,
          clientId,
          Array.isArray(template.sections) && template.sections.length
            ? JSON.stringify(template.sections)
            : null
        );
      }
      markSeeded.run(markerKey, new Date().toISOString());
    });
  })();
}

module.exports = {
  getEnhancePrompt,
  seedTemplates,
  loadTemplates,
  TEMPLATE_CLIENT_ID_PREFIX,
  DEFAULT_TEMPLATE_CLIENT_ID,
};
