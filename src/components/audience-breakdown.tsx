"use client";
import Link from "next/link";
import { AlertTriangle, ArrowRight } from "lucide-react";
import { PlatformIcon } from "@/components/platform-icon";
import type { StatsSummary } from "@/lib/summary-types";
import { formatNumber } from "@/lib/utils";

const NAMES = { youtube: "YouTube", facebook: "Facebook", instagram: "Instagram" } as const;
const COLORS = { youtube: "#EF4444", facebook: "#3B82F6", instagram: "#EC4899" } as const;

/** Real followers and recent engagement per platform (replaces the old sample chart). */
export function AudienceBreakdown({ summary, failed }: { summary: StatsSummary | null; failed: boolean }) {
  const maxFollowers = Math.max(1, ...(summary?.platforms ?? []).map((p) => p.followers ?? 0));

  return (
    <div className="bg-white/[0.03] border border-white/[0.07] rounded-2xl p-6 h-full flex flex-col">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h3 className="text-white font-semibold text-base">Audience by platform</h3>
          <p className="text-white/30 text-xs mt-0.5">Followers, plus likes, comments &amp; shares on your latest posts</p>
        </div>
      </div>

      {summary === null && !failed && (
        <div className="space-y-4">
          {[0, 1, 2].map((i) => <div key={i} className="h-14 rounded-xl bg-white/[0.03] animate-pulse" />)}
        </div>
      )}
      {failed && <p className="text-white/30 text-sm py-10 text-center">Couldn&apos;t load your platform stats.</p>}

      {summary && summary.platforms.length === 0 && summary.problems.length === 0 && (
        <div className="py-10 text-center">
          <p className="text-white/40 text-sm mb-3">Connect YouTube, Facebook or Instagram to see your audience here.</p>
          <Link href="/accounts" className="inline-flex items-center gap-1 text-violet-400 text-sm font-medium hover:text-violet-300">
            Connect accounts <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      )}

      {summary && summary.platforms.length > 0 && (
        <ul className="space-y-4">
          {summary.platforms.map((p) => (
            <li key={p.platform} className="flex items-center gap-4">
              <PlatformIcon platform={p.platform} size="md" />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-3 mb-1.5">
                  <a href={p.url} target="_blank" rel="noopener noreferrer" className="text-white/80 text-sm font-medium truncate hover:text-white">
                    {NAMES[p.platform]} <span className="text-white/30 font-normal">· {p.account}</span>
                  </a>
                  <span className="text-white text-sm font-semibold tabular-nums shrink-0">
                    {p.followers === null ? "Hidden" : formatNumber(p.followers)}{" "}
                    <span className="text-white/30 font-normal text-xs">{p.platform === "youtube" ? "subscribers" : "followers"}</span>
                  </span>
                </div>
                <div className="h-2 rounded-full bg-white/[0.05] overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${((p.followers ?? 0) / maxFollowers) * 100}%`, background: COLORS[p.platform] }}
                  />
                </div>
                <p className="text-white/30 text-xs mt-1.5">
                  {formatNumber(p.engagement)} interactions on the latest {p.recentCount} {p.platform === "youtube" ? "videos" : "posts"}
                  {p.views !== undefined && <> · {formatNumber(p.views)} views</>}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}

      {summary && summary.problems.length > 0 && (
        <div className="mt-5 pt-4 border-t border-white/5 space-y-2">
          {summary.problems.map((p) => (
            <p key={p.platform} className="flex items-center gap-2 text-xs text-amber-200/70">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              {p.reason === "reconnect"
                ? <>{NAMES[p.platform]} needs to be reconnected. <Link href="/accounts" className="underline hover:text-amber-100">Accounts</Link></>
                : <>Couldn&apos;t read {NAMES[p.platform]} right now.</>}
            </p>
          ))}
        </div>
      )}

      <Link
        href="/analytics"
        className="flex items-center justify-center gap-2 mt-auto pt-5 text-violet-400 text-sm font-medium hover:text-violet-300 transition-colors"
      >
        Full analytics <ArrowRight className="w-4 h-4" />
      </Link>
    </div>
  );
}
