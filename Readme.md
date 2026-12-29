# GitHub User Activity CLI

A zero-dependency Node.js command-line tool that fetches a GitHub user's recent public activity via the GitHub REST API and renders it as a color-coded terminal feed with conditional ETag caching, event filtering, push grouping, and activity analytics.

---

## Features

- **Zero External Dependencies:** Built strictly with native Node.js APIs (`fetch`, `AbortSignal.timeout`, `node:fs/promises`, `node:os`, `node:path`).
- **Conditional HTTP Caching (`ETag`):** Persists responses and `ETag` headers locally (`~/.github-activity-cache.json`) and sends `If-None-Match` on repeat calls to receive lightweight `304 Not Modified` responses.
- **Live Rate-Limit Tracking:** Reads `x-ratelimit-*` headers and displays remaining API quota and reset countdown in the footer, plus an exact wait time if rate-limited (`403` / `429`).
- **Smart Event Filtering (`--type`):** Supports full GitHub event names (`PushEvent`, `PullRequestEvent`), short aliases (`push`, `pr`, `star`, `issue`, `comment`, `fork`, `create`, `delete`, `release`), and comma-separated lists (`--type push,pr`).
- **Consecutive Push Grouping (`--group`):** Collapses back-to-back pushes to the same repository into a single rolled-up entry without mutating raw event data.
- **Activity Analytics Dashboard (`--stats`):** Summarizes total events analyzed, top repositories, peak coding hour in local time, and a dynamically scaled Unicode bar chart by event type.
- **Pipe-Safe Terminal Styling:** Uses native ANSI escape codes with relative timestamps (`14m ago`, `2d ago`), automatically disabling colors when piped or when `NO_COLOR` is set.
- **Optional Authentication (`GITHUB_TOKEN`):** Raises the GitHub API rate limit from 60 to 5,000 requests/hour and prevents `304 Not Modified` cache hits from consuming quota.
- **Graceful Error Handling:** Validates GitHub usernames locally (including optional leading `@`), handles `404`, `401`, `403`/`429`, 10-second timeouts, network failures, and recovers silently from corrupted cache files.

---

## Tech Stack & Engineering Concepts

- **Runtime:** Node.js `>= 18.0.0` (ES Modules)
- **API:** GitHub REST API (`/users/{username}/events?per_page=100`, API version `2026-03-10`)
- **Key Concepts Practiced:**
  - HTTP request/response lifecycle, required headers (`User-Agent`, `Accept`, `X-GitHub-Api-Version`), and status code handling
  - Conditional HTTP requests (`ETag` / `If-None-Match` / `304 Not Modified`) and bounded JSON disk caching
  - Zero-dependency CLI argument parsing (`--flag value` and `--flag=value`) and global command linking via `package.json` `bin`
  - Pure module separation between networking, persistence, formatting, and analytics

---

## Project Structure

```text
cli_github-activity/
├── src/
│   ├── index.js        # CLI entry point (#!/usr/bin/env node), arg parsing, filtering & orchestration
│   ├── api.js          # GitHub HTTP client, auth/ETag headers, timeout & rate-limit parsing
│   ├── cache.js        # Local disk cache (~/.github-activity-cache.json, capped at 25 users)
│   ├── formatter.js    # Event payload normalization, push grouping, relative time & ANSI styling
│   └── stats.js        # Analytics computation (top repos, peak hour) & Unicode bar chart
├── package.json        # Registers the global `github-activity` CLI command
└── .gitignore
```

---

## Installation & Setup

### Prerequisites
- [Node.js](https://nodejs.org/) **v18.0.0** or higher

### Clone and Link Globally

```bash
git clone [https://github.com/Shreshtha-ai/cli_github-activity.git](https://github.com/Shreshtha-ai/cli_github-activity.git)
cd cli_github-activity
npm link
```

Verify the command is available globally from any directory:

```bash
github-activity --help
```

*(To unlink later, run `npm unlink -g github-activity-cli`.)*

---

## Usage

```bash
github-activity <username> [options]
```

### Options

| Flag | Description | Default |
| :--- | :--- | :--- |
| `-t, --type <event>` | Filter by event type, alias, or comma-separated list (e.g., `PushEvent`, `push`, `pr,issue,star`) | All events |
| `-l, --limit <n>` | Maximum number of events to display (`1`–`100`) | `15` |
| `-g, --group` | Group consecutive pushes to the same repository | `false` |
| `-s, --stats` | Display activity summary and event breakdown bar chart | `false` |
| `--no-cache` | Bypass local ETag cache and force a fresh request | Cache enabled |
| `-h, --help` | Show usage instructions and exit | — |

### Supported `--type` Aliases

`push`, `pr` (`pull`, `pullrequest`), `review`, `issue` (`issues`), `comment` (`comments`), `star` (`stars`, `watch`), `fork` (`forks`), `create`, `delete`, `release` (`releases`), `public`.

---


### Sample Output

```text
GitHub Activity for @Shreshtha-ai  (cached · 304)
──────────────────────────────────────────────────────
• [PUSH]  Pushed commits to Shreshtha-ai/cli_github-activity (master) (1d ago)
• [PUSH]  Pushed commits to Shreshtha-ai/cli_task-tracker (master) (2d ago)
• [PUSH]  Pushed commits to Shreshtha-ai/scikit-learn (main) (2d ago)
──────────────────────────────────────────────────────
Showing 3 of 60 events · API quota: 5000/5000 (resets in 58m)

Activity Stats for @Shreshtha-ai
──────────────────────────────────────────────────────
Events analyzed:  60 across 5 repositories
Top repositories: Shreshtha-ai/cli_task-tracker (24), Shreshtha-ai/cli_github-activity (14)
Peak hour:        4:00 PM – 5:00 PM (12 events, local time)

Event Breakdown
  Push         ████████████████████   38 ( 63%)
  Create       ██████░░░░░░░░░░░░░░   11 ( 18%)
  PullRequest  ███░░░░░░░░░░░░░░░░░    6 ( 10%)
  Watch        ███░░░░░░░░░░░░░░░░░    5 (  8%)
──────────────────────────────────────────────────────
```

---

## Environment Variables

| Variable | Purpose |
| :--- | :--- |
| `GITHUB_TOKEN` | Optional Personal Access Token (no scopes needed for public activity). Raises the rate limit from `60/hr` to `5,000/hr` and ensures `304 Not Modified` responses do not count against your quota. |
| `NO_COLOR` | Set to any non-empty value to disable ANSI terminal colors. |

### Setting `GITHUB_TOKEN`

**Git Bash / macOS / Linux:**
```bash
export GITHUB_TOKEN="your_token_here"
```

**PowerShell:**
```powershell
$env:GITHUB_TOKEN="your_token_here"
```

## Notes on Caching & GitHub Events

- Cache entries are stored in `~/.github-activity-cache.json` and automatically pruned to the 25 most recently queried usernames.
- On authenticated requests, `304 Not Modified` responses consume **0** rate-limit quota; on unauthenticated requests (`60/hr` shared per IP), GitHub still counts `304` responses toward the hourly limit.
- GitHub's `/events` API only retains events from the last **30 days** and may lag slightly behind recent commits shown on a repository's web page.



