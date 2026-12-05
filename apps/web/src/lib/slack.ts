// Sign in with Slack (OpenID Connect) + workspace directory lookup.

export interface Person {
  id: string;
  name: string;
  picture: string | null;
}

export function slackConfig() {
  const clientId = process.env.SLACK_CLIENT_ID;
  const clientSecret = process.env.SLACK_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error("SLACK_CLIENT_ID / SLACK_CLIENT_SECRET are not set");
  const base = process.env.PUBLIC_BASE_URL ?? "http://localhost:3000";
  return {
    clientId,
    clientSecret,
    redirectUri: `${base}/api/auth/callback`,
    team: process.env.SLACK_TEAM_ID, // restrict sign-in to one workspace (Hack Club)
  };
}

// --- Workspace directory (needs SLACK_BOT_TOKEN with users:read) -----------------
let cache: { at: number; people: Person[] } | null = null;
const TTL = 10 * 60 * 1000;
const MAX_PAGES = 60; // Hack Club is huge; cap work per refresh.

async function loadDirectory(token: string): Promise<Person[]> {
  if (cache && Date.now() - cache.at < TTL) return cache.people;
  const people: Person[] = [];
  let cursor = "";
  for (let page = 0; page < MAX_PAGES; page++) {
    const url = new URL("https://slack.com/api/users.list");
    url.searchParams.set("limit", "999");
    if (cursor) url.searchParams.set("cursor", cursor);
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    const data = await res.json();
    if (!data.ok) throw new Error(`slack users.list: ${data.error}`);
    for (const m of data.members ?? []) {
      if (m.deleted || m.is_bot || m.id === "USLACKBOT") continue;
      people.push({
        id: m.id,
        name: m.profile?.display_name || m.real_name || m.name,
        picture: m.profile?.image_72 ?? null,
      });
    }
    cursor = data.response_metadata?.next_cursor ?? "";
    if (!cursor) break;
  }
  cache = { at: Date.now(), people };
  return people;
}

export async function searchDirectory(q: string): Promise<Person[]> {
  const token = process.env.SLACK_BOT_TOKEN;
  if (!token) return [];
  const needle = q.toLowerCase();
  return (await loadDirectory(token)).filter((p) => p.name.toLowerCase().includes(needle)).slice(0, 8);
}
