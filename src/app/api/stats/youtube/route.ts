import { auth } from "@/auth";
import { getYouTubeStats, YouTubeStatsError } from "@/lib/youtube-stats";

// The signed-in user's own YouTube channel stats.
export async function GET() {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const stats = await getYouTubeStats(userId);
    return Response.json(stats, { headers: { "Cache-Control": "private, no-store" } });
  } catch (err) {
    if (err instanceof YouTubeStatsError) {
      const status = err.code === "not_connected" ? 404 : err.code === "reconnect" ? 409 : 502;
      if (status === 502) console.error("[stats/youtube]", err.message);
      return Response.json({ error: err.message, code: err.code }, { status });
    }
    console.error("[stats/youtube]", err);
    return Response.json({ error: "Could not load YouTube stats" }, { status: 502 });
  }
}
