const USE_COLOR = Boolean(process.stdout.isTTY) && !process.env.NO_COLOR;

const ANSI = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  cyan: "\x1b[36m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  magenta: "\x1b[35m",
  blue: "\x1b[34m",
  red: "\x1b[31m",
};

export function paint(code, text) {
  if (!USE_COLOR || !code) return String(text);
  return `${code}${text}${ANSI.reset}`;
}

export { ANSI };

function capitalize(str) {
  if (!str) return "";
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function pluralize(count, singular, plural = `${singular}s`) {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function formatRelativeTime(isoString) {
  const timestamp = Date.parse(isoString);
  if (Number.isNaN(timestamp)) return "";

  const diffSec = Math.floor((Date.now() - timestamp) / 1000);
  if (diffSec < 60) return "just now";

  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;

  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;

  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;

  const diffMonth = Math.floor(diffDay / 30);
  return `${diffMonth}mo ago`;
}

function getPushCommitCount(event) {
  const payload = event.payload || {};
  if (typeof payload.size === "number") return payload.size;
  if (typeof payload.distinct_size === "number") return payload.distinct_size;
  if (Array.isArray(payload.commits)) return payload.commits.length;
  return null;
}

export function groupConsecutivePushes(events) {
  const result = [];

  for (const event of events) {
    const prev = result[result.length - 1];
    const sameRepoPush =
      event.type === "PushEvent" &&
      prev &&
      prev.type === "PushEvent" &&
      prev.repo?.name === event.repo?.name;

    if (sameRepoPush) {
      const nextCount = getPushCommitCount(event);
      prev._pushCount += 1;
      prev._commitCount =
        prev._commitCount !== null && nextCount !== null
          ? prev._commitCount + nextCount
          : null;
    } else if (event.type === "PushEvent") {
      // Shallow copy so we never mutate the original cached/raw event objects
      result.push({
        ...event,
        _pushCount: 1,
        _commitCount: getPushCommitCount(event),
      });
    } else {
      result.push(event);
    }
  }

  return result;
}

function describeEvent(event) {
  const repo = paint(ANSI.cyan, event.repo?.name || "unknown/repo");
  const payload = event.payload || {};

  switch (event.type) {
    case "PushEvent": {
      const pushCount = event._pushCount ?? 1;
      const commitCount =
        event._commitCount !== undefined
          ? event._commitCount
          : getPushCommitCount(event);

      const branch = payload.ref ? payload.ref.replace("refs/heads/", "") : null;
      const branchSuffix = branch && pushCount === 1 ? paint(ANSI.dim, ` (${branch})`) : "";

      let text;
      if (pushCount > 1) {
        text =
          commitCount !== null
            ? `Pushed ${pluralize(commitCount, "commit")} across ${pushCount} pushes to ${repo}`
            : `Made ${pushCount} pushes to ${repo}`;
      } else {
        text =
          commitCount !== null
            ? `Pushed ${pluralize(commitCount, "commit")} to ${repo}${branchSuffix}`
            : `Pushed commits to ${repo}${branchSuffix}`;
      }

      return { badge: "PUSH", color: ANSI.green, text };
    }

    case "PullRequestEvent": {
      const action = capitalize(payload.action || "updated");
      const prNum = payload.pull_request?.number ?? payload.number;
      const label = prNum ? `PR #${prNum}` : "a pull request";
      return {
        badge: "PR",
        color: ANSI.magenta,
        text: `${action} ${label} in ${repo}`,
      };
    }

    case "PullRequestReviewEvent": {
      const prNum = payload.pull_request?.number;
      const label = prNum ? `PR #${prNum}` : "a pull request";
      return {
        badge: "REV",
        color: ANSI.magenta,
        text: `Reviewed ${label} in ${repo}`,
      };
    }

    case "IssuesEvent": {
      const action = capitalize(payload.action || "updated");
      const issueNum = payload.issue?.number;
      const label = issueNum ? `issue #${issueNum}` : "an issue";
      return {
        badge: "ISSUE",
        color: ANSI.yellow,
        text: `${action} ${label} in ${repo}`,
      };
    }

    case "IssueCommentEvent": {
      const issueNum = payload.issue?.number;
      const target = issueNum ? `#${issueNum}` : "an issue";
      return {
        badge: "CMNT",
        color: ANSI.blue,
        text: `Commented on ${target} in ${repo}`,
      };
    }

    case "WatchEvent":
      return {
        badge: "STAR",
        color: ANSI.yellow,
        text: `Starred ${repo}`,
      };

    case "ForkEvent": {
      const forkName = payload.forkee?.full_name;
      const detail = forkName ? ` to ${paint(ANSI.cyan, forkName)}` : "";
      return {
        badge: "FORK",
        color: ANSI.blue,
        text: `Forked ${repo}${detail}`,
      };
    }

    case "CreateEvent": {
      const refType = payload.ref_type || "resource";
      const refName = payload.ref ? ` "${payload.ref}"` : "";
      return {
        badge: "NEW",
        color: ANSI.green,
        text: `Created ${refType}${refName} in ${repo}`,
      };
    }

    case "DeleteEvent": {
      const refType = payload.ref_type || "resource";
      const refName = payload.ref ? ` "${payload.ref}"` : "";
      return {
        badge: "DEL",
        color: ANSI.red,
        text: `Deleted ${refType}${refName} in ${repo}`,
      };
    }

    case "ReleaseEvent": {
      const tag = payload.release?.tag_name || "a release";
      return {
        badge: "REL",
        color: ANSI.magenta,
        text: `Published release ${tag} in ${repo}`,
      };
    }

    case "PublicEvent":
      return {
        badge: "PUB",
        color: ANSI.green,
        text: `Made ${repo} public`,
      };

    default: {
      const cleanType = (event.type || "Event").replace(/Event$/, "");
      return {
        badge: "MISC",
        color: ANSI.dim,
        text: `${cleanType} activity in ${repo}`,
      };
    }
  }
}

function formatResetCountdown(resetAt) {
  const diffMs = resetAt.getTime() - Date.now();
  const minutes = Math.max(1, Math.ceil(diffMs / 60000));
  return `${minutes}m`;
}

export function formatFooter({ shownCount, totalCount, rateLimit }) {
  const parts = [`Showing ${shownCount} of ${totalCount} events`];

  if (rateLimit) {
    const wait = formatResetCountdown(rateLimit.resetAt);
    parts.push(`API quota: ${rateLimit.remaining}/${rateLimit.limit} (resets in ${wait})`);
  }

  return paint(ANSI.dim, parts.join(" · "));
}

export function formatActivityFeed({ username, events, fromCache, limit, group, rateLimit }) {
  const lines = [];
  const sourceTag = fromCache ? "cached · 304" : "live · 200";
  const divider = paint(ANSI.dim, "─".repeat(54));

  lines.push("");
  lines.push(
    `${paint(ANSI.bold, `GitHub Activity for @${username}`)}  ${paint(ANSI.dim, `(${sourceTag})`)}`
  );
  lines.push(divider);

  const prepared = group ? groupConsecutivePushes(events) : events;
  const visible = prepared.slice(0, limit);

  if (visible.length === 0) {
    lines.push(paint(ANSI.yellow, "No matching public activity found."));
  } else {
    for (const event of visible) {
      const { badge, color, text } = describeEvent(event);
      const paddedBadge = `[${badge}]`.padEnd(7);
      const time = formatRelativeTime(event.created_at);
      const timeSuffix = time ? ` ${paint(ANSI.dim, `(${time})`)}` : "";

      lines.push(`• ${paint(color, paddedBadge)} ${text}${timeSuffix}`);
    }
  }

  lines.push(divider);
  lines.push(
    formatFooter({
      shownCount: visible.length,
      totalCount: prepared.length,
      rateLimit,
    })
  );
  lines.push("");

  return lines.join("\n");
}