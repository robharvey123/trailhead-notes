// Trailhead Notes: note export.
//
// buildNoteMarkdown   one Markdown document per note: enhanced notes, then the
//                     user's own notes, then the full transcript.
// buildShareable      the version meant for pasting into an email: the enhanced
//                     notes (or the raw notes when not yet enhanced) as both
//                     HTML and plain text.
//
// Pure functions, no Electron imports, so they can be unit tested with node.

const transcriptFormatter = require("./transcriptFormatter");

function parseSegments(note) {
  try {
    const parsed = JSON.parse(note.transcript || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function formatNoteDate(note) {
  const date = transcriptFormatter.parseNoteDate(note.created_at);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function parseParticipants(note) {
  try {
    const parsed = JSON.parse(note.participants || "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((p) => (typeof p === "string" ? p : p?.name || p?.displayName || p?.email || ""))
      .filter(Boolean);
  } catch {
    return [];
  }
}

function transcriptBody(note, segments, speakerMappings) {
  if (segments.length === 0) {
    // Uploads and imported notes can hold a plain-text transcript.
    const raw = typeof note.transcript === "string" ? note.transcript.trim() : "";
    return raw && !raw.startsWith("[") ? raw : "";
  }
  const md = transcriptFormatter.formatMd(note, segments, speakerMappings || {});
  // formatMd writes its own title block, then a rule. Keep what follows the rule.
  const marker = "\n---\n";
  const index = md.indexOf(marker);
  return (index === -1 ? md : md.slice(index + marker.length)).trim();
}

/** Pushes a section's own headings one level down so they nest under its title. */
function demoteHeadings(markdown) {
  return markdown.replace(/^(#{1,5})(\s+)/gm, "#$1$2");
}

function buildNoteMarkdown(note, speakerMappings = {}) {
  const title = (note.title || "Untitled").trim();
  const lines = [`# ${title}`, ""];

  const date = formatNoteDate(note);
  if (date) lines.push(`**Date:** ${date}`);
  const participants = parseParticipants(note);
  if (participants.length) lines.push(`**Attendees:** ${participants.join(", ")}`);
  if (date || participants.length) lines.push("");

  const enhanced = (note.enhanced_content || "").trim();
  const raw = (note.content || "").trim();
  const transcript = transcriptBody(note, parseSegments(note), speakerMappings);

  lines.push("## Enhanced notes", "", demoteHeadings(enhanced) || "_Not enhanced yet._", "");
  lines.push("## My notes", "", demoteHeadings(raw) || "_No notes were typed._", "");
  lines.push("## Transcript", "", transcript || "_No transcript._", "");

  return lines.join("\n");
}

function escapeHtml(text) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function inlineToHtml(text) {
  let out = escapeHtml(text);
  out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
  out = out.replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2">$1</a>');
  out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/__([^_]+)__/g, "<strong>$1</strong>");
  out = out.replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>");
  out = out.replace(/(^|[^\w_])_([^_\s][^_]*)_(?![\w_])/g, "$1<em>$2</em>");
  return out;
}

/**
 * Converts the Markdown subset the note generator produces (headings, nested
 * bullet and numbered lists, task items, emphasis, links, rules, paragraphs)
 * into plain HTML that mail clients keep intact.
 */
function markdownToHtml(markdown) {
  const html = [];
  const listStack = []; // [{ indent, tag }]
  let paragraph = [];

  const flushParagraph = () => {
    if (paragraph.length) {
      html.push(`<p>${paragraph.map(inlineToHtml).join("<br>")}</p>`);
      paragraph = [];
    }
  };
  const closeLists = (toIndent = -1) => {
    while (listStack.length && listStack[listStack.length - 1].indent > toIndent) {
      html.push(`</li></${listStack.pop().tag}>`);
    }
  };

  for (const rawLine of String(markdown || "").split(/\r?\n/)) {
    const line = rawLine.replace(/\t/g, "    ");
    const trimmed = line.trim();

    if (!trimmed) {
      flushParagraph();
      continue;
    }

    const heading = trimmed.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      flushParagraph();
      closeLists();
      const level = Math.min(heading[1].length, 4);
      html.push(`<h${level}>${inlineToHtml(heading[2])}</h${level}>`);
      continue;
    }

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      flushParagraph();
      closeLists();
      html.push("<hr>");
      continue;
    }

    const item = line.match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/);
    if (item) {
      flushParagraph();
      const indent = item[1].length;
      const tag = /^\d/.test(item[2]) ? "ol" : "ul";
      let text = item[3];
      const task = text.match(/^\[( |x|X)\]\s+(.*)$/);
      if (task) text = `${task[1] === " " ? "☐" : "☑"} ${task[2]}`;

      const top = listStack[listStack.length - 1];
      if (!top || indent > top.indent) {
        html.push(`<${tag}><li>${inlineToHtml(text)}`);
        listStack.push({ indent, tag });
      } else {
        closeLists(indent);
        const current = listStack[listStack.length - 1];
        if (current && current.indent === indent) {
          html.push(`</li><li>${inlineToHtml(text)}`);
        } else {
          html.push(`<${tag}><li>${inlineToHtml(text)}`);
          listStack.push({ indent, tag });
        }
      }
      continue;
    }

    closeLists();
    paragraph.push(trimmed);
  }

  flushParagraph();
  closeLists();
  return html.join("\n");
}

function markdownToText(markdown) {
  return String(markdown || "")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, "$1 ($2)")
    .replace(/^(\s*)[-*+]\s+\[( |x|X)\]\s+/gm, "$1- ")
    .trim();
}

function buildShareable(note) {
  const title = (note.title || "Untitled").trim();
  const body = (note.enhanced_content || note.content || "").trim();
  const markdown = `# ${title}\n\n${body}\n`;
  return { html: markdownToHtml(markdown), text: markdownToText(markdown) };
}

module.exports = {
  buildNoteMarkdown,
  buildShareable,
  markdownToHtml,
  markdownToText,
};
