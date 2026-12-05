// Real YouTube numbers for a user's connected channel (YouTube Data API v3).
// Uses the youtube.readonly scope SocialHub already requests, so no reconnect is needed.
// Quota: 3 units per call (channels + playlistItems + videos), well inside the 10k/day default.
import { getToken, refreshYouTubeIfNeeded } from "./tokens";
import { listHistory } from "./post-history";

const API = "https://www.googleapis.com/youtube/v3";
const RECENT_VIDEOS = 12;

export interface YouTubeVideoStats {
  id: string;
  title: string;
  thumbnail?: string;
  publishedAt: string;
  url: string;
  views: number;
  likes: number;
  comments: number;
  /** True when this video was uploaded through SocialHub. */
  viaSocialHub: boolean;
}

export interface YouTubeStats {
  channel: {
    id: string;
    title: string;
    url: string;
    thumbnail?: string;
    /** Null when the channel hides its subscriber count. */
    subscribers: number | null;
    views: number;
    videos: number;
  };
  recent: YouTubeVideoStats[];
  /** Totals over the recent videos listed above. */
  recentTotals: { views: number; likes: number; comments: number };
  fetchedAt: string;
}

export class YouTubeStatsError extends Error {
  constructor(message: string, readonly code: "not_connected" | "reconnect" | "api") {
    super(message);
  }
}

const num = (v: unknown) => (typeof v === "string" || typeof v === "number" ? Number(v) || 0 : 0);

async function yt<T>(path: string, accessToken: string): Promise<T> {
  const res = await fetch(`${API}/${path}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  if (res.status === 401 || res.status === 403) {
    const body = await res.json().catch(() => ({}));
    console.error("[youtube-stats]", res.status, body?.error?.message);
    throw new YouTubeStatsError("YouTube rejected SocialHub's access. Reconnect YouTube on the Accounts page.", "reconnect");
  }
  if (!res.ok) throw new YouTubeStatsError(`YouTube API error ${res.status}`, "api");
  return res.json() as Promise<T>;
}

type Thumbs = { default?: { url: string }; medium?: { url: string }; high?: { url: string } };

export async function getYouTubeStats(userId: string): Promise<YouTubeStats> {
  if (!(await getToken("youtube", userId))) throw new YouTubeStatsError("YouTube is not connected", "not_connected");
  const accessToken = await refreshYouTubeIfNeeded(userId);
  if (!accessToken) throw new YouTubeStatsError("YouTube session expired. Reconnect YouTube on the Accounts page.", "reconnect");

  const channels = await yt<{
    items?: {
      id: string;
      snippet: { title: string; customUrl?: string; thumbnails?: Thumbs };
      statistics: { viewCount?: string; subscriberCount?: string; hiddenSubscriberCount?: boolean; videoCount?: string };
      contentDetails: { relatedPlaylists: { uploads?: string } };
    }[];
  }>("channels?part=snippet,statistics,contentDetails&mine=true", accessToken);

  const ch = channels.items?.[0];
  if (!ch) throw new YouTubeStatsError("No YouTube channel found for this account", "api");

  let recent: YouTubeVideoStats[] = [];
  const uploads = ch.contentDetails.relatedPlaylists.uploads;
  if (uploads) {
    const playlist = await yt<{ items?: { contentDetails: { videoId: string } }[] }>(
      `playlistItems?part=contentDetails&maxResults=${RECENT_VIDEOS}&playlistId=${encodeURIComponent(uploads)}`,
      accessToken
    );
    const ids = (playlist.items ?? []).map((i) => i.contentDetails.videoId);
    if (ids.length) {
      const [videos, history] = await Promise.all([
        yt<{
          items?: {
            id: string;
            snippet: { title: string; publishedAt: string; thumbnails?: Thumbs };
            statistics: { viewCount?: string; likeCount?: string; commentCount?: string };
          }[];
        }>(`videos?part=snippet,statistics&id=${ids.join(",")}`, accessToken),
        listHistory(userId).catch(() => []),
      ]);
      const ours = new Set(
        history.flatMap((h) => h.results.filter((r) => r.platform === "youtube" && r.postId).map((r) => r.postId!))
      );
      recent = (videos.items ?? [])
        .map((v) => ({
          id: v.id,
          title: v.snippet.title,
          thumbnail: v.snippet.thumbnails?.medium?.url ?? v.snippet.thumbnails?.default?.url,
          publishedAt: v.snippet.publishedAt,
          url: `https://www.youtube.com/watch?v=${v.id}`,
          views: num(v.statistics.viewCount),
          likes: num(v.statistics.likeCount),
          comments: num(v.statistics.commentCount),
          viaSocialHub: ours.has(v.id),
        }))
        .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
    }
  }

  return {
    channel: {
      id: ch.id,
      title: ch.snippet.title,
      url: ch.snippet.customUrl
        ? `https://www.youtube.com/${ch.snippet.customUrl}`
        : `https://www.youtube.com/channel/${ch.id}`,
      thumbnail: ch.snippet.thumbnails?.default?.url,
      subscribers: ch.statistics.hiddenSubscriberCount ? null : num(ch.statistics.subscriberCount),
      views: num(ch.statistics.viewCount),
      videos: num(ch.statistics.videoCount),
    },
    recent,
    recentTotals: recent.reduce(
      (t, v) => ({ views: t.views + v.views, likes: t.likes + v.likes, comments: t.comments + v.comments }),
      { views: 0, likes: 0, comments: 0 }
    ),
    fetchedAt: new Date().toISOString(),
  };
}
