// History of every post SocialHub has published (or tried to), per user.
// Immediate posts are recorded by /api/post; scheduled posts by the scheduler.
// Scheduled posts that went out before this history existed are merged in on read.
import { Redis } from "@upstash/redis";
import fs from "fs";
import path from "path";
import type { MediaType } from "./compatibility";
import type { PostResult } from "./post-engine";
import { listScheduled } from "./scheduled-store";

const FILE = path.join(process.cwd(), "data", "history.json");
const keyFor = (userId: string) => `socialhub:history:${userId}`;
const MAX_ENTRIES = 500;

export interface HistoryEntry {
  id: string;
  userId: string;
  content: string;
  platforms: string[];
  mediaType: MediaType;
  mediaUrl?: string;
  /** When the publish attempt happened (ISO). */
  publishedAt: string;
  source: "now" | "scheduled";
  scheduledId?: string;
  results: PostResult[];
}

// ── storage (branch-specific: Upstash on main) ───────────────────────────────

let _redis: Redis | null | undefined;
function getRedis(): Redis | null {
  if (_redis !== undefined) return _redis;
  _redis = process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
    ? new Redis({ url: process.env.UPSTASH_REDIS_REST_URL, token: process.env.UPSTASH_REDIS_REST_TOKEN })
    : null;
  return _redis;
}

// ── storage (shared) ─────────────────────────────────────────────────────────

async function read(userId: string): Promise<HistoryEntry[]> {
  const redis = getRedis();
  if (redis) return (await redis.get<HistoryEntry[]>(keyFor(userId))) ?? [];
  try {
    const all: Record<string, HistoryEntry[]> = JSON.parse(fs.readFileSync(FILE, "utf-8"));
    return all[userId] ?? [];
  } catch {
    return [];
  }
}

async function write(userId: string, entries: HistoryEntry[]): Promise<void> {
  const redis = getRedis();
  if (redis) {
    await redis.set(keyFor(userId), entries);
    return;
  }
  let all: Record<string, HistoryEntry[]> = {};
  try { all = JSON.parse(fs.readFileSync(FILE, "utf-8")); } catch {}
  all[userId] = entries;
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(all, null, 2));
}

// ── public API ───────────────────────────────────────────────────────────────

export async function recordPost(
  entry: Omit<HistoryEntry, "id" | "publishedAt"> & { publishedAt?: string }
): Promise<void> {
  const full: HistoryEntry = {
    ...entry,
    id: `post_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    publishedAt: entry.publishedAt ?? new Date().toISOString(),
  };
  const entries = await read(entry.userId);
  entries.unshift(full);
  await write(entry.userId, entries.slice(0, MAX_ENTRIES));
}

/** Never let history bookkeeping break publishing. */
export async function recordPostSafely(entry: Parameters<typeof recordPost>[0]): Promise<void> {
  try {
    await recordPost(entry);
  } catch (err) {
    console.error("[post-history] could not record post", err);
  }
}

/** Newest first. Includes scheduled posts published before history was recorded. */
export async function listHistory(userId: string): Promise<HistoryEntry[]> {
  const [entries, scheduled] = await Promise.all([read(userId), listScheduled(userId)]);
  const known = new Set(entries.map((e) => e.scheduledId).filter(Boolean));
  const backfilled: HistoryEntry[] = scheduled
    .filter((s) => s.status !== "pending" && s.results && !known.has(s.id))
    .map((s) => ({
      id: `sched-${s.id}`,
      userId: s.userId,
      content: s.content,
      platforms: s.platforms,
      mediaType: s.mediaType,
      mediaUrl: s.mediaUrl,
      publishedAt: s.scheduledFor,
      source: "scheduled",
      scheduledId: s.id,
      results: s.results ?? [],
    }));
  return [...entries, ...backfilled].sort(
    (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
  );
}

/** Link to the post on the platform, when one can be derived. */
export function postLink(result: PostResult): string | undefined {
  // Older Instagram results stored /p/<mediaId>/, which is not a working link.
  if (result.platform === "instagram" && result.postUrl && result.postId && result.postUrl.includes(`/p/${result.postId}/`)) {
    return undefined;
  }
  if (result.postUrl) return result.postUrl;
  if (result.platform === "linkedin" && result.postId?.startsWith("urn:li:")) {
    return `https://www.linkedin.com/feed/update/${result.postId}/`;
  }
  return undefined;
}
