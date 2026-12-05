import { auth } from "@/auth";
import { getFacebookStats, getInstagramStats, MetaStatsError } from "@/lib/meta-stats";

const LOADERS = { facebook: getFacebookStats, instagram: getInstagramStats } as const;

// The signed-in user's own Facebook Page / Instagram account stats.
// (YouTube has its own static route at /api/stats/youtube, which takes precedence.)
export async function GET(_request: Request, { params }: { params: Promise<{ platform: string }> }) {
  const { platform } = await params;
  const load = LOADERS[platform as keyof typeof LOADERS];
  if (!load) return Response.json({ error: "Unknown platform" }, { status: 404 });

  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const stats = await load(userId);
    return Response.json(stats, { headers: { "Cache-Control": "private, no-store" } });
  } catch (err) {
    if (err instanceof MetaStatsError) {
      const status = err.code === "not_connected" ? 404 : err.code === "reconnect" ? 409 : 502;
      return Response.json({ error: err.message, code: err.code }, { status });
    }
    console.error(`[stats/${platform}]`, err);
    return Response.json({ error: `Could not load ${platform} stats` }, { status: 502 });
  }
}
