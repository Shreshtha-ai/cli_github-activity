#!/usr/bin/env node
import { fetchUserEvents } from "./api.js";
import { getCachedEntry, saveCachedEntry } from "./cache.js";
import { formatActivityFeed } from "./formatter.js";
import { formatStatsReport } from "./stats.js";
function printHelp() {
  console.log(`
Usage:
  github-activity <username> [options]

Options:
  -t, --type <event>   Filter by event type (e.g., PushEvent, WatchEvent, push, pr)
  -l, --limit <n>      Max events to display (1-100, default: 15)
  -g, --group          Group consecutive pushes to the same repository
  -s, --stats          Show activity summary and bar chart
      --no-cache       Bypass local ETag cache and force a fresh request
  -h, --help           Show this help message

Examples:
  github-activity shreshtha
  github-activity shreshtha --type push --limit 10
  github-activity octocat --group --stats
`);
}
const EVENT_TYPE_ALIASES = {
  push: "PushEvent",
  pr: "PullRequestEvent",
  pull: "PullRequestEvent",
  pullrequest: "PullRequestEvent",
  review: "PullRequestReviewEvent",
  issue: "IssuesEvent",
  issues: "IssuesEvent",
  comment: "IssueCommentEvent",
  comments: "IssueCommentEvent",
  star: "WatchEvent",
  stars: "WatchEvent",
  watch: "WatchEvent",
  fork: "ForkEvent",
  forks: "ForkEvent",
  create: "CreateEvent",
  delete: "DeleteEvent",
  release: "ReleaseEvent",
  releases: "ReleaseEvent",
  public: "PublicEvent",
};

function resolveEventTypes(typeArg) { //takes whatever raw string user passed after type and convert it into a clean array of officicla github names
  return typeArg
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((raw) => {
      const lower = raw.toLowerCase();
      return EVENT_TYPE_ALIASES[lower] || raw;
    });
}

function filterEventsByType(events, typeArg) {
  if (!typeArg) {
    return { filtered: events, label: null };
  }

  const targets = resolveEventTypes(typeArg);
  const targetSet = new Set(targets.map((t) => t.toLowerCase()));

  const filtered = events.filter((event) =>
    targetSet.has((event.type || "").toLowerCase())
  );

  return {
    filtered,
    label: targets.join(", "),
  };
}

function parseArgs(argv) {
  const options = {
    username: null,
    type: null,
    limit: 15,
    group: false,
    stats: false,
    useCache: true,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const rawArg = argv[i];

    // Support both "--limit 5" and "--limit=5"
    let flag = rawArg;
    let inlineValue = null;

    if (rawArg.startsWith("--") && rawArg.includes("=")) {
      const eqIndex = rawArg.indexOf("=");
      flag = rawArg.slice(0, eqIndex);
      inlineValue = rawArg.slice(eqIndex + 1);
    }

    const readValue = (flagName) => {
      if (inlineValue !== null) {
        if (inlineValue.trim() === "") {
          throw new Error(`Option ${flagName} requires a value.`);
        }
        return inlineValue;
      }

      const next = argv[i + 1];
      if (!next || next.startsWith("-")) {
        throw new Error(`Option ${flagName} requires a value.`);
      }
      i++;
      return next;
    };

    switch (flag) {
      case "-h":
      case "--help":
        options.help = true;
        break;

      case "-t":
      case "--type":
        options.type = readValue(flag);
        break;

      case "-l":
      case "--limit": {
        const val = readValue(flag);
        if (!/^\d+$/.test(val)) {
          throw new Error(`Invalid value for ${flag}: "${val}". Expected a positive integer.`);
        }
        const parsed = Number(val);
        if (parsed < 1 || parsed > 100) {
          throw new Error(`Value for ${flag} must be between 1 and 100.`);
        }
        options.limit = parsed;
        break;
      }

      case "-g":
      case "--group":
        options.group = true;
        break;

      case "-s":
      case "--stats":
        options.stats = true;
        break;

      case "--no-cache":
        options.useCache = false;
        break;

      default:
        if (flag.startsWith("-")) {
          throw new Error(`Unknown option: "${flag}". Run with --help to see valid options.`);
        }
        if (options.username !== null) {
          throw new Error(`Unexpected extra argument: "${rawArg}". Only one username is allowed.`);
        }
        options.username = rawArg;
    }
  }

  if (!options.help && !options.username) {
    throw new Error("Missing required <username> argument.");
  }
  if (!options.help) {
    if (!options.username) {
      throw new Error("Missing required <username> argument. Run with --help for usage.");
    }

    // Allow "@octocat" as well as "octocat"
    options.username = options.username.replace(/^@/, "");

    if (!GITHUB_USERNAME_REGEX.test(options.username)) {
      throw new Error(
        `Invalid GitHub username "${options.username}". Usernames must be 1–39 alphanumeric characters or single hyphens.`
      );
    }
  }

  return options;
}

const GITHUB_USERNAME_REGEX = /^[a-zA-Z0-9](?:[a-zA-Z0-9]|-(?=[a-zA-Z0-9])){0,38}$/;


async function main() {
  try {
    const options = parseArgs(process.argv.slice(2));

    if (options.help) {
      printHelp();
      return;
    }

const cached = options.useCache ? await getCachedEntry(options.username) : null;

    const result = await fetchUserEvents(options.username, {
      etag: cached?.etag ?? null,
    });

    let events;
    let fromCache = false;

    if (result.notModified && cached) {
      events = cached.events;
      fromCache = true;
    } else {
      events = result.events;
      if (options.useCache) {
        await saveCachedEntry(options.username, {
          etag: result.etag,
          events,
        });
      }
    }
const { filtered: filteredEvents, label: filterLabel } = filterEventsByType(
      events,
      options.type
    );

    const output = formatActivityFeed({
      username: options.username,
      events: filteredEvents,
      fromCache,
      limit: options.limit,
      group: options.group,
      rateLimit: result.rateLimit,
    });

    console.log(output);

    if (options.stats) {
      const statsOutput = formatStatsReport({
        username: options.username,
        events: filteredEvents,
        activeFilter: filterLabel,
      });
      console.log(statsOutput);
    }    } 
    catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }
}
main();