import { auth } from "@/auth";
import { listHistory, postLink } from "@/lib/post-history";
import type { HistoryItem, HistoryResponse } from "@/lib/history-types";

export async function GET(request: Request) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const limit = Math.min(Math.max(Number(new URL(request.url).searchParams.get("limit")) || 50, 1), 500);
  const entries = await listHistory(userId);

  const items: HistoryItem[] = entries.slice(0, limit).map((e) => ({
    id: e.id,
    content: e.content,
    platforms: e.platforms,
    mediaType: e.mediaType,
    publishedAt: e.publishedAt,
    source: e.source,
    results: e.results.map((r) => ({
      platform: r.platform,
      success: r.success,
      url: r.success ? postLink(r) : undefined,
      error: r.success ? undefined : r.error,
    })),
  }));

  const body: HistoryResponse = {
    total: entries.length,
    published: entries.filter((e) => e.results.some((r) => r.success)).length,
    items,
  };
  return Response.json(body, { headers: { "Cache-Control": "private, no-store" } });
}
