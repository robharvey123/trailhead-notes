// Trailhead Notes: enhance-time helpers used by the note action store.

import { TRAILHEAD_LOCAL_ONLY } from "./trailhead";

/**
 * Puts the user's editable enhance rules (see src/helpers/trailheadContent.js)
 * ahead of the compiled template prompt. Read on every run, so an edit to the
 * file applies to the next enhance without a restart.
 */
export async function withTrailheadEnhanceRules(instructions: string): Promise<string> {
  if (!TRAILHEAD_LOCAL_ONLY) return instructions;
  try {
    const result = await window.electronAPI?.trailheadGetEnhancePrompt?.();
    const rules = result?.prompt?.trim();
    if (!rules) return instructions;
    return `${rules}\n\n---\n\nTEMPLATE AND FORMAT INSTRUCTIONS:\n\n${instructions}`;
  } catch {
    return instructions;
  }
}

/**
 * The rules ask for no em or en dashes; this makes it certain. Number ranges
 * become "3 to 5", a spaced dash becomes a comma, and anything left becomes a
 * hyphen.
 */
export function sanitiseTrailheadOutput(text: string): string {
  if (!TRAILHEAD_LOCAL_ONLY || !text) return text;
  return text
    .replace(/(\d)\s*[–—]\s*(\d)/g, "$1 to $2")
    .replace(/\s+[–—]\s+/g, ", ")
    .replace(/[–—]/g, "-");
}

/**
 * Anthropic accounts on the lower usage tiers cap input at about 30,000 tokens
 * a minute, so a long meeting sent in one request is refused with a 429 every
 * time. Above this size a transcript is summarised in parts instead, with each
 * request kept well under that cap.
 */
export const TRAILHEAD_SPLIT_THRESHOLD_TOKENS = 20_000;
const TRAILHEAD_CLOUD_PART_CONTEXT_TOKENS = 24_000;

/** The part budget for a cloud provider that needs long meetings split, or null. */
export function trailheadCloudSplitBudget(
  provider: string | undefined,
  modelId: string | undefined
): { maxContextTokens: number; modelName: string } | null {
  if (!TRAILHEAD_LOCAL_ONLY || provider !== "anthropic") return null;
  return { maxContextTokens: TRAILHEAD_CLOUD_PART_CONTEXT_TOKENS, modelName: modelId || provider };
}
