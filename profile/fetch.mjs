import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(__dirname, 'config.json');
const OUT_DIR = path.join(__dirname, 'data');
const OUT_FILE = path.join(OUT_DIR, 'github.json');

const QUERY = `
query($login: String!) {
  user(login: $login) {
    login
    name
    followers {
      totalCount
    }
    repositories(first: 100, ownerAffiliations: OWNER, isFork: false, orderBy: { field: UPDATED_AT, direction: DESC }) {
      totalCount
      nodes {
        name
        stargazerCount
        isPrivate
        languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
          edges {
            size
            node {
              name
              color
            }
          }
        }
      }
    }
    pullRequests(states: [OPEN, CLOSED, MERGED]) {
      totalCount
    }
    issues(states: [OPEN, CLOSED]) {
      totalCount
    }
    contributionsCollection {
      totalCommitContributions
      restrictedContributionsCount
      totalPullRequestContributions
      totalIssueContributions
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            date
            contributionCount
            contributionLevel
          }
        }
      }
    }
  }
}
`;

function computeStreaks(weeks) {
  const days = weeks
    .flatMap((w) => w.contributionDays)
    .sort((a, b) => a.date.localeCompare(b.date));

  let longest = { count: 0, start: null, end: null };
  let run = { count: 0, start: null, end: null };

  for (const day of days) {
    if (day.contributionCount > 0) {
      if (run.count === 0) run.start = day.date;
      run.count += 1;
      run.end = day.date;
      if (run.count > longest.count) {
        longest = { ...run };
      }
    } else {
      run = { count: 0, start: null, end: null };
    }
  }

  let current = { count: 0, start: null, end: null };
  if (days.length > 0) {
    let idx = days.length - 1;
    // Allow today to be 0 if yesterday had contributions
    if (days[idx].contributionCount === 0 && idx > 0 && days[idx - 1].contributionCount > 0) {
      idx -= 1;
    }
    while (idx >= 0 && days[idx].contributionCount > 0) {
      if (current.count === 0) current.end = days[idx].date;
      current.start = days[idx].date;
      current.count += 1;
      idx -= 1;
    }
  }

  return { current, longest, daysCount: days.length };
}

async function main() {
  const token = process.env.GITHUB_TOKEN;
  if (!token) {
    console.log('GITHUB_TOKEN not set — skipping live GitHub fetch. Renderer will use sample data.');
    return;
  }

  const config = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'));
  const login = config.username;
  if (!login) {
    console.error('Missing "username" in profile/config.json');
    process.exit(1);
  }

  console.log(`Fetching GitHub GraphQL data for ${login}...`);
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': `${login}-profile-cards`,
    },
    body: JSON.stringify({ query: QUERY, variables: { login } }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`GitHub API HTTP ${res.status}: ${text}`);
  }

  const json = await res.json();
  if (json.errors?.length) {
    throw new Error(`GitHub GraphQL error: ${JSON.stringify(json.errors)}`);
  }

  const user = json.data?.user;
  if (!user) {
    throw new Error(`User "${login}" not found in GraphQL response.`);
  }

  const repos = (user.repositories?.nodes || []).filter((r) => !r.isPrivate);
  const stars = repos.reduce((sum, r) => sum + (r.stargazerCount || 0), 0);

  const langMap = new Map();
  for (const repo of repos) {
    for (const edge of repo.languages?.edges || []) {
      const name = edge.node?.name;
      if (!name) continue;
      const prev = langMap.get(name) || { name, size: 0, color: edge.node?.color || '#E1141A' };
      prev.size += edge.size || 0;
      if (!prev.color && edge.node?.color) prev.color = edge.node.color;
      langMap.set(name, prev);
    }
  }

  const languages = Array.from(langMap.values())
    .sort((a, b) => b.size - a.size);

  const cal = user.contributionsCollection.contributionCalendar;
  const streaks = computeStreaks(cal.weeks);

  const output = {
    fetchedAt: new Date().toISOString(),
    sample: false,
    username: user.login,
    name: user.name,
    followers: user.followers?.totalCount || 0,
    stats: {
      commits:
        (user.contributionsCollection.totalCommitContributions || 0) +
        (user.contributionsCollection.restrictedContributionsCount || 0),
      prs: user.pullRequests?.totalCount || 0,
      issues: user.issues?.totalCount || 0,
      stars,
      repos: user.repositories?.totalCount || repos.length,
    },
    languages,
    calendar: {
      totalContributions: cal.totalContributions || 0,
      weeks: cal.weeks,
    },
    streaks,
  };

  await fs.mkdir(OUT_DIR, { recursive: true });
  await fs.writeFile(OUT_FILE, JSON.stringify(output, null, 2), 'utf8');
  console.log(`Saved ${path.relative(ROOT, OUT_FILE)} (${output.calendar.totalContributions} contributions, ${output.stats.repos} repos, ${output.stats.stars} stars).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
