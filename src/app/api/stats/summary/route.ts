import { auth } from "@/auth";
import { getYouTubeStats, YouTubeStatsError } from "@/lib/youtube-stats";
import { getFacebookStats, getInstagramStats, MetaStatsError } from "@/lib/meta-stats";
import { canViewWebsiteAnalytics, getWebsiteAnalytics } from "@/lib/website-analytics";
import type { PlatformSummary, StatsSummary, SummaryPlatform } from "@/lib/summary-types";

// Dashboard totals: one request that gathers every connected platform's real numbers.
export async function GET() {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const loaders: [SummaryPlatform, () => Promise<PlatformSummary>][] = [
    ["youtube", async () => {
      const s = await getYouTubeStats(userId);
      return {
        platform: "youtube",
        account: s.channel.title,
        url: s.channel.url,
        followers: s.channel.subscribers,
        engagement: s.recentTotals.likes + s.recentTotals.comments,
        recentCount: s.recent.length,
        views: s.recentTotals.views,
      };
    }],
    ...(["facebook", "instagram"] as const).map((p): [SummaryPlatform, () => Promise<PlatformSummary>] => [p, async () => {
      const s = await (p === "facebook" ? getFacebookStats : getInstagramStats)(userId);
      return {
        platform: p,
        account: s.account.name,
        url: s.account.url,
        followers: s.followers,
        engagement: s.recentTotals.likes + s.recentTotals.comments + s.recentTotals.shares,
        recentCount: s.recent.length,
      };
    }]),
  ];

  const showWebsite = canViewWebsiteAnalytics(session.user?.email);
  const [results, website] = await Promise.all([
    Promise.allSettled(loaders.map(([, load]) => load())),
    showWebsite ? getWebsiteAnalytics(30).catch((err) => (console.error("[stats/summary] website", err), null)) : null,
  ]);

  const platforms: PlatformSummary[] = [];
  const problems: StatsSummary["problems"] = [];
  results.forEach((r, i) => {
    const platform = loaders[i][0];
    if (r.status === "fulfilled") return void platforms.push(r.value);
    const err = r.reason;
    const code = err instanceof YouTubeStatsError || err instanceof MetaStatsError ? err.code : "api";
    if (code === "not_connected") return; // simply not part of the totals
    if (code === "api") console.error(`[stats/summary] ${platform}`, err);
    problems.push({ platform, reason: code });
  });

  const yt = platforms.find((p) => p.platform === "youtube");
  const body: StatsSummary = {
    platforms,
    problems,
    totals: {
      followers: platforms.reduce((n, p) => n + (p.followers ?? 0), 0),
      engagement: platforms.reduce((n, p) => n + p.engagement, 0),
      youtubeViews: yt?.views ?? null,
    },
    website: website
      ? { site: website.site, visits: website.totals.visits, previousVisits: website.previous?.visits ?? null }
      : null,
    fetchedAt: new Date().toISOString(),
  };
  return Response.json(body, { headers: { "Cache-Control": "private, no-store" } });
}
