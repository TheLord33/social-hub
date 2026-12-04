import { auth } from "@/auth";
import {
  RANGE_DAYS,
  type RangeDays,
  canViewWebsiteAnalytics,
  getWebsiteAnalytics,
} from "@/lib/website-analytics";

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.email) return Response.json({ error: "Unauthorized" }, { status: 401 });

  // Owner-only feature: everyone else gets a plain 404 so the UI hides the section.
  if (!canViewWebsiteAnalytics(session.user.email)) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  const requested = Number(new URL(request.url).searchParams.get("days") ?? 30);
  const days: RangeDays = (RANGE_DAYS as readonly number[]).includes(requested)
    ? (requested as RangeDays)
    : 30;

  try {
    const data = await getWebsiteAnalytics(days);
    return Response.json(data, { headers: { "Cache-Control": "private, no-store" } });
  } catch (err) {
    console.error("[website-analytics]", err);
    return Response.json({ error: "Could not load website analytics from Cloudflare" }, { status: 502 });
  }
}
