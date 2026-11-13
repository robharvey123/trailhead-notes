import { normalizeDbDate } from "./dateFormatting.ts";

/**
 * Trailhead: one group per calendar day, newest day first and newest item
 * first within a day. Today and yesterday are named; older days show the date.
 */
export function groupItemsByDay<T>(
  items: T[],
  getDate: (item: T) => string,
  labels: { today: string; yesterday: string },
  locale?: string
): Array<DateGroup<T>> {
  const now = new Date();
  const todayKey = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const yesterdayKey = todayKey - 86_400_000;

  const byDay = new Map<number, Array<{ item: T; time: number }>>();
  for (const item of items) {
    const date = normalizeDbDate(getDate(item));
    const time = Number.isNaN(date.getTime()) ? 0 : date.getTime();
    const dayKey = time ? new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime() : 0;
    const bucket = byDay.get(dayKey);
    if (bucket) bucket.push({ item, time });
    else byDay.set(dayKey, [{ item, time }]);
  }

  return [...byDay.entries()]
    .sort(([a], [b]) => b - a)
    .map(([dayKey, entries]) => {
      const day = new Date(dayKey);
      // Roughly a day apart is enough to tell yesterday across a DST change.
      const isYesterday = Math.abs(dayKey - yesterdayKey) < 3_600_000 * 2;
      const label =
        dayKey === todayKey
          ? labels.today
          : isYesterday
            ? labels.yesterday
            : day.toLocaleDateString(locale, {
                weekday: "long",
                day: "numeric",
                month: "long",
                ...(day.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}),
              });
      return {
        label,
        items: entries.sort((a, b) => b.time - a.time).map((entry) => entry.item),
      };
    });
}

export interface DateGroup<T> {
  label: string;
  items: T[];
}

/**
 * Buckets items into Today / Yesterday / Previous 7 days / Older, in that
 * order, preserving item order within each group. The input is not assumed to
 * be sorted: `updated_at` mixes CURRENT_TIMESTAMP and ISO strings, so SQLite's
 * string ORDER BY can interleave days, and an edited note keeps its old slot
 * in the store.
 */
export function groupItemsByDate<T>(
  items: T[],
  getDate: (item: T) => string,
  t: (key: string) => string
): Array<DateGroup<T>> {
  if (items.length === 0) return [];

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const weekAgo = new Date(today);
  weekAgo.setDate(weekAgo.getDate() - 7);

  const labels = [t("chat.today"), t("chat.yesterday"), t("chat.previousWeek"), t("chat.older")];
  const buckets: T[][] = labels.map(() => []);
  for (const item of items) {
    const date = normalizeDbDate(getDate(item));
    const target = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
    const index =
      target >= today.getTime()
        ? 0
        : target >= yesterday.getTime()
          ? 1
          : target >= weekAgo.getTime()
            ? 2
            : 3;
    buckets[index].push(item);
  }

  return labels.flatMap((label, index) =>
    buckets[index].length > 0 ? [{ label, items: buckets[index] }] : []
  );
}
