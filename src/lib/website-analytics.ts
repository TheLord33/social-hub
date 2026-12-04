// Website traffic from Cloudflare Web Analytics (RUM), read server-side only.
// The API token never reaches the browser. Configure via env vars:
//   CLOUDFLARE_ANALYTICS_TOKEN      read-only token (Account Analytics: Read)
//   CLOUDFLARE_ACCOUNT_ID           Cloudflare account ID
//   CLOUDFLARE_RUM_SITE_TAG         Web Analytics site tag
//   WEBSITE_ANALYTICS_SITE          site hostname shown in the UI, e.g. bonnellio.com
//   WEBSITE_ANALYTICS_OWNER_EMAILS  comma-separated SocialHub logins allowed to see it

export const RANGE_DAYS = [7, 30, 90] as const;
export type RangeDays = (typeof RANGE_DAYS)[number];

// Cloudflare rejects RUM queries spanning more than ~13 weeks.
const MAX_QUERY_DAYS = 92;

export interface WebsiteAnalytics {
  site: string;
  rangeDays: number;
  from: string;
  to: string;
  totals: { visits: number; pageViews: number };
  previous: { visits: number; pageViews: number } | null;
  daily: { date: string; visits: number; pageViews: number }[];
  pages: { path: string; pageViews: number }[];
  countries: { code: string; pageViews: number }[];
  referrers: { host: string; visits: number }[];
  devices: { type: string; pageViews: number }[];
}

interface Config {
  token: string;
  accountId: string;
  siteTag: string;
  site: string;
  owners: string[];
}

function getConfig(): Config | null {
  const token = process.env.CLOUDFLARE_ANALYTICS_TOKEN;
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const siteTag = process.env.CLOUDFLARE_RUM_SITE_TAG;
  const owners = (process.env.WEBSITE_ANALYTICS_OWNER_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (!token || !accountId || !siteTag || owners.length === 0) return null;
  return { token, accountId, siteTag, site: process.env.WEBSITE_ANALYTICS_SITE ?? "", owners };
}

/** True only when the feature is configured and this login is one of the owners. */
export function canViewWebsiteAnalytics(email: string | null | undefined): boolean {
  const config = getConfig();
  return !!config && !!email && config.owners.includes(email.toLowerCase());
}

interface Group {
  count: number;
  sum: { visits: number };
  dimensions?: Record<string, string>;
}

const QUERY = `
query ($accountTag: string!, $filter: AccountRumPageloadEventsAdaptiveGroupsFilter_InputObject, $prevFilter: AccountRumPageloadEventsAdaptiveGroupsFilter_InputObject) {
  viewer {
    accounts(filter: { accountTag: $accountTag }) {
      totals: rumPageloadEventsAdaptiveGroups(limit: 1, filter: $filter) { count sum { visits } }
      previous: rumPageloadEventsAdaptiveGroups(limit: 1, filter: $prevFilter) { count sum { visits } }
      daily: rumPageloadEventsAdaptiveGroups(limit: 100, filter: $filter, orderBy: [date_ASC]) { count sum { visits } dimensions { date } }
      pages: rumPageloadEventsAdaptiveGroups(limit: 10, filter: $filter, orderBy: [count_DESC]) { count sum { visits } dimensions { requestPath } }
      countries: rumPageloadEventsAdaptiveGroups(limit: 10, filter: $filter, orderBy: [count_DESC]) { count sum { visits } dimensions { countryName } }
      referrers: rumPageloadEventsAdaptiveGroups(limit: 15, filter: $filter, orderBy: [sum_visits_DESC]) { count sum { visits } dimensions { refererHost } }
      devices: rumPageloadEventsAdaptiveGroups(limit: 5, filter: $filter, orderBy: [count_DESC]) { count sum { visits } dimensions { deviceType } }
    }
  }
}`;

const iso = (d: Date) => d.toISOString().replace(/\.\d{3}Z$/, "Z");
const isoDate = (d: Date) => d.toISOString().slice(0, 10);

export async function getWebsiteAnalytics(rangeDays: RangeDays): Promise<WebsiteAnalytics> {
  const config = getConfig();
  if (!config) throw new Error("Website analytics is not configured");

  const now = new Date();
  const from = new Date(now.getTime() - rangeDays * 86_400_000);
  const prevFrom = new Date(from.getTime() - rangeDays * 86_400_000);
  const withPrev = rangeDays * 2 <= MAX_QUERY_DAYS;

  const base = { siteTag: config.siteTag, bot: 0 };
  const res = await fetch("https://api.cloudflare.com/client/v4/graphql", {
    method: "POST",
    headers: { Authorization: `Bearer ${config.token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      query: QUERY,
      variables: {
        accountTag: config.accountId,
        filter: { ...base, datetime_geq: iso(from), datetime_leq: iso(now) },
        // Cloudflare's GraphQL has no @include, so when the previous period is out of
        // reach we re-query the current one and ignore the result.
        prevFilter: withPrev
          ? { ...base, datetime_geq: iso(prevFrom), datetime_lt: iso(from) }
          : { ...base, datetime_geq: iso(from), datetime_leq: iso(now) },
      },
    }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Cloudflare API returned ${res.status}`);
  const json = await res.json();
  if (json.errors?.length) throw new Error(`Cloudflare API: ${json.errors[0].message}`);
  const acc = json.data?.viewer?.accounts?.[0];
  if (!acc) throw new Error("Cloudflare account not found for this token");

  const dim = (g: Group, key: string) => g.dimensions?.[key] ?? "";
  const totals = (acc.totals as Group[])[0];
  const previous = withPrev ? (acc.previous as Group[])[0] : undefined;

  // Fill days with no traffic so the chart shows gaps as zero, not missing points.
  const byDate = new Map((acc.daily as Group[]).map((g) => [dim(g, "date"), g]));
  const daily: WebsiteAnalytics["daily"] = [];
  for (let d = new Date(from); d <= now; d = new Date(d.getTime() + 86_400_000)) {
    const g = byDate.get(isoDate(d));
    daily.push({ date: isoDate(d), visits: g?.sum.visits ?? 0, pageViews: g?.count ?? 0 });
  }

  // Navigation inside the site shows up as a referrer of the site itself; drop it.
  const ownHosts = new Set([config.site, `www.${config.site}`].filter(Boolean));
  const referrers = (acc.referrers as Group[])
    .map((g) => ({ host: dim(g, "refererHost"), visits: g.sum.visits }))
    .filter((r) => r.visits > 0 && !ownHosts.has(r.host))
    .slice(0, 10);

  return {
    site: config.site,
    rangeDays,
    from: iso(from),
    to: iso(now),
    totals: { visits: totals?.sum.visits ?? 0, pageViews: totals?.count ?? 0 },
    previous: withPrev ? { visits: previous?.sum.visits ?? 0, pageViews: previous?.count ?? 0 } : null,
    daily,
    pages: (acc.pages as Group[]).map((g) => ({ path: dim(g, "requestPath") || "/", pageViews: g.count })),
    countries: (acc.countries as Group[]).map((g) => ({ code: dim(g, "countryName"), pageViews: g.count })),
    referrers,
    devices: (acc.devices as Group[]).map((g) => ({ type: dim(g, "deviceType") || "unknown", pageViews: g.count })),
  };
}
