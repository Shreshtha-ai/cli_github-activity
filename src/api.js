const BASE_URL = "https://api.github.com";

function parseRateLimit(headers) {
  const limit = headers.get("x-ratelimit-limit");
  const remaining = headers.get("x-ratelimit-remaining");
  const reset = headers.get("x-ratelimit-reset");

  if (!limit || !remaining || !reset) {
    return null;
  }
  return {
    limit: Number(limit),
    remaining: Number(remaining),
    // GitHub sends reset as a UNIX timestamp in seconds; JS Date expects milliseconds
    resetAt: new Date(Number(reset) * 1000),
  };
}

function formatResetWait(resetAt){
    const diffMs = resetAt.getTime() - Date.now()
    const minutes = Math.max(1, Math.ceil(diffMs / 60000));
    return `${minutes}m`;


}

export async function fetchUserEvents(username, {etag = null}= {}) {
    const url = `${BASE_URL}/users/${encodeURIComponent(username)}/events?per_page=100`;

    const headers = {
        "User-Agent": "github-activity-cli",
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2026-03-10",
    };
    if (etag) {
    headers["If-None-Match"] = etag;
  }
  if (process.env.GITHUB_TOKEN) {
  headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
}
  let response;
  try {
    response = await fetch(url,{headers,signal:AbortSignal.timeout(10000),})
    
  } catch (err) {
    if(err.name === "TimeoutError"){
        throw new Error("Request timed out after 10 seconds. Check your internet connection.");

    }
    throw new Error(`Network error while contacting GitHub: ${err.message}`)
    
  }
  const rateLimit = parseRateLimit(response.headers);

  if(response.status ===304){ //304 means our cached Etag is still fresh(does not consume api quota)
    return {
        notModified:true,
        events:null,
        etag,
        rateLimit,
    };
  }
  if (response.status === 404) {
    throw new Error(`GitHub user "${username}" was not found.`);
  }

  if (response.status === 401) {
    throw new Error("Authentication failed. Check your GITHUB_TOKEN environment variable.");
  }

  if (response.status === 403||response.status ===429) {
    if (rateLimit && rateLimit.remaining === 0) {
      const wait = formatResetWait(rateLimit.resetAt);
      throw new Error(
        `GitHub API rate limit exceeded (0/${rateLimit.limit}). Resets in ${wait}. Tip: set GITHUB_TOKEN to raise the limit to 5,000/hr.`
      );
    }
    throw new Error("Access forbidden by GitHub API (HTTP 403).");
  }

  if (!response.ok) {
    throw new Error(`GitHub API returned an unexpected error: ${response.status} ${response.statusText}.`);
  }


  const events = await response.json();
  if (!Array.isArray(events)) {
    throw new Error("Unexpected response format from GitHub API.");
  }
  return {
    notModified: false,
    events,
    etag: response.headers.get("etag"),
    rateLimit,
  };
}
    
