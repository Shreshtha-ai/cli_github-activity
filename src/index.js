#!/usr/bin/env node
import { fetchUserEvents } from "./api.js";
import { getCachedEntry, saveCachedEntry } from "./cache.js";
import { formatActivityFeed } from "./formatter.js";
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

  return options;
}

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
const output = formatActivityFeed({
      username: options.username,
      events,
      fromCache,
      limit: options.limit,
      group: options.group,
      rateLimit: result.rateLimit,
    });

    console.log(output);  } 
    catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }
}
main();