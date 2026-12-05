// Shape returned by GET /api/stats/facebook and /api/stats/instagram
// (safe to import from client components).

export interface StatPost {
  id: string;
  text: string;
  thumbnail?: string;
  publishedAt: string;
  url: string;
  /** Likes (Instagram) or total reactions (Facebook). */
  likes: number;
  comments: number;
  /** Facebook only. */
  shares?: number;
  /** True when this post was published through SocialHub. */
  viaSocialHub: boolean;
}

export interface PlatformStats {
  platform: "facebook" | "instagram";
  account: { name: string; url: string; picture?: string };
  followers: number | null;
  /** Headline account numbers (followers first). Null = not available. */
  stats: { key: string; label: string; value: number | null }[];
  recent: StatPost[];
  /** Totals over the recent posts listed above. */
  recentTotals: { likes: number; comments: number; shares: number };
  /** What "likes" means on this platform, for labels. */
  reactionLabel: string;
  /** Shown when some numbers could not be read (e.g. a missing permission). */
  notice?: string;
  fetchedAt: string;
}
