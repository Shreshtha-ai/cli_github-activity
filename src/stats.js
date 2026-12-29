import { ANSI, paint } from "./formatter.js";

const BAR_WIDTH = 20;

function formatHour(hour) {
  const normalized = ((hour % 24) + 24) % 24;
  const suffix = normalized >= 12 ? "PM" : "AM";
  const twelveHour = normalized % 12 === 0 ? 12 : normalized % 12;
  return `${twelveHour}:00 ${suffix}`;
}

export function computeStats(events) {
  const typeCounts = new Map();
  const repoCounts = new Map();
  const hourCounts = new Array(24).fill(0);

  let validTimestamps = 0;

  for (const event of events) {
    const type = event.type || "UnknownEvent";
    typeCounts.set(type, (typeCounts.get(type) || 0) + 1);

    const repo = event.repo?.name;
    if (repo) {
      repoCounts.set(repo, (repoCounts.get(repo) || 0) + 1);
    }

    const date = new Date(event.created_at);
    if (!Number.isNaN(date.getTime())) {
      hourCounts[date.getHours()] += 1;
      validTimestamps += 1;
    }
  }

  const eventBreakdown = [...typeCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([type, count]) => ({
      type,
      count,
      percent: Math.round((count / events.length) * 100),
    }));

  const topRepos = [...repoCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([name, count]) => ({ name, count }));

  let peakHour = null;
  if (validTimestamps > 0) {
    let bestHour = 0;
    for (let h = 1; h < 24; h++) {
      if (hourCounts[h] > hourCounts[bestHour]) {
        bestHour = h;
      }
    }
    peakHour = {
      hour: bestHour,
      count: hourCounts[bestHour],
      label: `${formatHour(bestHour)} – ${formatHour(bestHour + 1)}`,
    };
  }

  return {
    totalEvents: events.length,
    uniqueRepos: repoCounts.size,
    topRepos,
    peakHour,
    eventBreakdown,
  };
}

export function formatStatsReport({ username, events, activeFilter = null }) {
  const lines = [];
  const divider = paint(ANSI.dim, "─".repeat(54));
  const titleSuffix = activeFilter ? paint(ANSI.dim, `  (filter: ${activeFilter})`) : "";

  lines.push(`${paint(ANSI.bold, `Activity Stats for @${username}`)}${titleSuffix}`);
  lines.push(divider);

  if (events.length === 0) {
    lines.push(paint(ANSI.yellow, "No events available to generate statistics."));
    lines.push(divider);
    lines.push("");
    return lines.join("\n");
  }

  const stats = computeStats(events);

  lines.push(
    `${paint(ANSI.bold, "Events analyzed:")}  ${stats.totalEvents} across ${stats.uniqueRepos} ${
      stats.uniqueRepos === 1 ? "repository" : "repositories"
    }`
  );

  if (stats.topRepos.length > 0) {
    const topFormatted = stats.topRepos
      .map((r) => `${paint(ANSI.cyan, r.name)} ${paint(ANSI.dim, `(${r.count})`)}`)
      .join(", ");
    lines.push(`${paint(ANSI.bold, "Top repositories:")} ${topFormatted}`);
  }

  if (stats.peakHour) {
    lines.push(
      `${paint(ANSI.bold, "Peak hour:")}        ${paint(ANSI.green, stats.peakHour.label)} ${paint(
        ANSI.dim,
        `(${stats.peakHour.count} events, local time)`
      )}`
    );
  }

  lines.push("");
  lines.push(paint(ANSI.bold, "Event Breakdown"));

  const maxCount = stats.eventBreakdown[0].count;
  const maxLabelLen = Math.max(
    ...stats.eventBreakdown.map((item) => item.type.replace(/Event$/, "").length)
  );

  for (const item of stats.eventBreakdown) {
    const label = item.type.replace(/Event$/, "").padEnd(maxLabelLen);
    const filled = Math.max(1, Math.round((item.count / maxCount) * BAR_WIDTH));
    const empty = BAR_WIDTH - filled;

    const bar =
      paint(ANSI.cyan, "█".repeat(filled)) + paint(ANSI.dim, "░".repeat(empty));
    const countStr = String(item.count).padStart(3);
    const pctStr = `${item.percent}%`.padStart(4);

    lines.push(`  ${label}  ${bar}  ${countStr} ${paint(ANSI.dim, `(${pctStr})`)}`);
  }

  lines.push(divider);
  lines.push("");

  return lines.join("\n");
}