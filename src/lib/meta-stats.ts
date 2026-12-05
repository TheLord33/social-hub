// Real Facebook Page and Instagram account numbers (Meta Graph API).
// Uses only the permissions SocialHub already requests (pages_read_engagement,
// instagram_basic), so no reconnect is needed. Reach/impressions would need
// read_insights / instagram_manage_insights and are intentionally not used here.
import { getToken } from "./tokens";
import { listHistory } from "./post-history";
import type { PlatformStats, StatPost } from "./platform-stats-types";

const GRAPH = "https://graph.facebook.com/v21.0";
const RECENT_POSTS = 12;

export class MetaStatsError extends Error {
  constructor(
    message: string,
    readonly code: "not_connected" | "reconnect" | "api",
    /** Graph API error code, when Meta returned one. */
    readonly metaCode?: number
  ) {
    super(message);
  }
}

/** Meta's "missing permission/feature" errors (as opposed to a dead token). */
const isPermissionError = (err: unknown) =>
  err instanceof MetaStatsError && (err.metaCode === 10 || (err.metaCode !== undefined && err.metaCode >= 200 && err.metaCode < 300));

async function graph<T>(path: string, accessToken: string): Promise<T> {
  const sep = path.includes("?") ? "&" : "?";
  const res = await fetch(`${GRAPH}/${path}${sep}access_token=${encodeURIComponent(accessToken)}`, {
    cache: "no-store",
  });
  if (res.ok) return res.json() as Promise<T>;

  const body = await res.json().catch(() => ({}));
  const err = body?.error ?? {};
  console.error("[meta-stats]", res.status, err.code, err.message);
  // 190 = invalid/expired token → reconnect. 10 / 200-299 = missing permission → callers decide.
  if (err.code === 190) {
    throw new MetaStatsError("Meta rejected SocialHub's access. Reconnect Facebook & Instagram on the Accounts page.", "reconnect", 190);
  }
  throw new MetaStatsError(err.message ?? `Meta API error ${res.status}`, "api", err.code);
}

/** Post IDs SocialHub published to this platform (for the "via SocialHub" tag). */
async function ourPostIds(userId: string, platform: string): Promise<Set<string>> {
  const history = await listHistory(userId).catch(() => []);
  const ids = new Set<string>();
  for (const h of history) {
    for (const r of h.results) {
      if (r.platform !== platform || !r.postId) continue;
      ids.add(r.postId);
      // Facebook feed IDs are "<pageId>_<postId>"; photo/video endpoints return the bare object ID.
      const bare = r.postId.split("_").pop();
      if (bare) ids.add(bare);
    }
  }
  return ids;
}

const totals = (posts: StatPost[]) =>
  posts.reduce(
    (t, p) => ({ likes: t.likes + p.likes, comments: t.comments + p.comments, shares: t.shares + (p.shares ?? 0) }),
    { likes: 0, comments: 0, shares: 0 }
  );

// ── Facebook Page ────────────────────────────────────────────────────────────

export async function getFacebookStats(userId: string): Promise<PlatformStats> {
  const t = await getToken("facebook", userId);
  if (!t) throw new MetaStatsError("Facebook is not connected", "not_connected");

  type FbPost = {
    id: string;
    message?: string;
    created_time: string;
    permalink_url?: string;
    full_picture?: string;
    shares?: { count?: number };
    reactions?: { summary?: { total_count?: number } };
    comments?: { summary?: { total_count?: number } };
  };
  const base = `id,message,created_time,permalink_url,full_picture,shares`;
  const counts = `reactions.summary(total_count).limit(0),comments.summary(total_count).limit(0)`;

  // Reading post details can need pages_read_user_content, which older connections lack.
  // Try the full set, then progressively less, so the Page numbers always show.
  async function loadPosts(): Promise<{ posts: FbPost[]; notice?: string }> {
    const attempts: [string, string][] = [
      ["published_posts", `${base},${counts}`],
      ["posts", `${base},${counts}`],
      ["posts", base],
    ];
    let lastErr: unknown;
    for (const [edge, fields] of attempts) {
      try {
        const r = await graph<{ data?: FbPost[] }>(`${t!.pageId}/${edge}?limit=${RECENT_POSTS}&fields=${fields}`, t!.pageAccessToken);
        return {
          posts: r.data ?? [],
          notice: fields === base ? "Reaction and comment counts need an extra Facebook permission." : undefined,
        };
      } catch (err) {
        lastErr = err;
        if (!isPermissionError(err)) throw err;
      }
    }
    console.error("[meta-stats] facebook posts unavailable", lastErr instanceof Error ? lastErr.message : lastErr);
    return { posts: [], notice: "Facebook post details need an extra permission (pages_read_user_content)." };
  }

  const [page, { posts, notice }, ours] = await Promise.all([
    graph<{ name: string; link?: string; followers_count?: number; fan_count?: number; picture?: { data?: { url?: string } } }>(
      `${t.pageId}?fields=name,link,followers_count,fan_count,picture{url}`,
      t.pageAccessToken
    ),
    loadPosts(),
    ourPostIds(userId, "facebook"),
  ]);

  const recent: StatPost[] = posts.map((p) => ({
    id: p.id,
    text: p.message ?? "",
    thumbnail: p.full_picture,
    publishedAt: p.created_time,
    url: p.permalink_url ?? `https://www.facebook.com/${p.id}`,
    likes: p.reactions?.summary?.total_count ?? 0,
    comments: p.comments?.summary?.total_count ?? 0,
    shares: p.shares?.count ?? 0,
    viaSocialHub: ours.has(p.id) || ours.has(p.id.split("_").pop() ?? ""),
  }));

  return {
    platform: "facebook",
    account: {
      name: page.name,
      url: page.link ?? `https://www.facebook.com/${t.pageId}`,
      picture: page.picture?.data?.url,
    },
    followers: page.followers_count ?? null,
    stats: [
      { key: "followers", label: "Followers", value: page.followers_count ?? null },
      { key: "pageLikes", label: "Page likes", value: page.fan_count ?? null },
    ],
    recent,
    recentTotals: totals(recent),
    reactionLabel: "Reactions",
    notice,
    fetchedAt: new Date().toISOString(),
  };
}

// ── Instagram (professional account linked to the Page) ──────────────────────

export async function getInstagramStats(userId: string): Promise<PlatformStats> {
  const t = await getToken("instagram", userId);
  if (!t) throw new MetaStatsError("Instagram is not connected", "not_connected");

  const [user, media, ours] = await Promise.all([
    graph<{ username: string; name?: string; profile_picture_url?: string; followers_count?: number; follows_count?: number; media_count?: number }>(
      `${t.igUserId}?fields=username,name,profile_picture_url,followers_count,follows_count,media_count`,
      t.pageAccessToken
    ),
    graph<{
      data?: {
        id: string;
        caption?: string;
        media_type?: string;
        media_url?: string;
        thumbnail_url?: string;
        permalink?: string;
        timestamp: string;
        like_count?: number;
        comments_count?: number;
      }[];
    }>(
      `${t.igUserId}/media?limit=${RECENT_POSTS}` +
        `&fields=id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count`,
      t.pageAccessToken
    ),
    ourPostIds(userId, "instagram"),
  ]);

  const recent: StatPost[] = (media.data ?? []).map((m) => ({
    id: m.id,
    text: m.caption ?? "",
    // Videos/Reels only expose a playable media_url; use their thumbnail instead.
    thumbnail: m.media_type === "VIDEO" ? m.thumbnail_url : m.media_url ?? m.thumbnail_url,
    publishedAt: m.timestamp,
    url: m.permalink ?? `https://www.instagram.com/${user.username}/`,
    likes: m.like_count ?? 0,
    comments: m.comments_count ?? 0,
    viaSocialHub: ours.has(m.id),
  }));

  return {
    platform: "instagram",
    account: {
      name: `@${user.username}`,
      url: `https://www.instagram.com/${user.username}/`,
      picture: user.profile_picture_url,
    },
    followers: user.followers_count ?? null,
    stats: [
      { key: "followers", label: "Followers", value: user.followers_count ?? null },
      { key: "posts", label: "Posts", value: user.media_count ?? null },
    ],
    recent,
    recentTotals: totals(recent),
    reactionLabel: "Likes",
    fetchedAt: new Date().toISOString(),
  };
}
