// Shape returned by GET /api/stats/summary (safe to import from client components).

export type SummaryPlatform = "youtube" | "facebook" | "instagram";

export interface PlatformSummary {
  platform: SummaryPlatform;
  account: string;
  url: string;
  /** Null when the platform hides it. */
  followers: number | null;
  /** Likes/reactions + comments + shares on the latest posts or videos. */
  engagement: number;
  recentCount: number;
  /** Video views on the latest uploads (YouTube only). */
  views?: number;
}

export interface StatsSummary {
  platforms: PlatformSummary[];
  /** Connected platforms whose stats could not be read, and why. */
  problems: { platform: SummaryPlatform; reason: "reconnect" | "api" }[];
  totals: { followers: number; engagement: number; youtubeViews: number | null };
  /** Owner only: website visits for the last 30 days vs the 30 before. */
  website: { site: string; visits: number; previousVisits: number | null } | null;
  fetchedAt: string;
}
