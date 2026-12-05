"use client";
import { useEffect, useState } from "react";
import { PLATFORMS, type Platform } from "@/lib/data";
import type { HistoryResponse } from "@/lib/history-types";
import type { StatsSummary } from "@/lib/summary-types";
import { StatsCard } from "@/components/stats-card";
import { HistoryPostCard } from "@/components/history-post-card";
import { AudienceBreakdown } from "@/components/audience-breakdown";
import { PlatformIcon } from "@/components/platform-icon";
import { Eye, Users, FileText, Heart, Globe, ArrowRight, PenSquare } from "lucide-react";
import Link from "next/link";

type Status = Partial<Record<Platform, { connected: boolean; username?: string }>>;

export default function Dashboard() {
  const [status, setStatus] = useState<Status | null>(null);
  const [history, setHistory] = useState<HistoryResponse | null>(null);
  const [summary, setSummary] = useState<StatsSummary | null>(null);
  const [failed, setFailed] = useState({ status: false, history: false, summary: false });

  useEffect(() => {
    fetch("/api/status", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then(setStatus)
      .catch(() => setFailed((f) => ({ ...f, status: true })));
    fetch("/api/history?limit=3", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then(setHistory)
      .catch(() => setFailed((f) => ({ ...f, history: true })));
    fetch("/api/stats/summary", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then(setSummary)
      .catch(() => setFailed((f) => ({ ...f, summary: true })));
  }, []);

  const connected = PLATFORMS.filter((p) => status?.[p.id]?.connected);

  const dash = failed.summary ? "—" : "…";
  const site = summary?.website;
  const siteGrowth =
    site && site.previousVisits ? Math.round(((site.visits - site.previousVisits) / site.previousVisits) * 100) : undefined;

  return (
    <div className="px-4 py-6 lg:px-8 lg:py-8 max-w-7xl">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-white">Dashboard</h1>
        <p className="text-white/40 text-sm mt-1">
          {new Date().toLocaleDateString("en-US", {
            weekday: "long",
            month: "long",
            day: "numeric",
          })}
        </p>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {site ? (
          <StatsCard
            label="Website Visits (30 days)"
            value={site.visits}
            growth={siteGrowth}
            icon={Globe}
            iconColor="text-emerald-400"
            iconBg="bg-emerald-500/10"
          />
        ) : (
          <StatsCard
            label="Video Views (latest videos)"
            value={summary?.totals.youtubeViews ?? (summary ? "—" : dash)}
            icon={Eye}
            iconColor="text-violet-400"
            iconBg="bg-violet-500/10"
          />
        )}
        <StatsCard
          label="Total Followers"
          value={summary ? summary.totals.followers : dash}
          icon={Users}
          iconColor="text-pink-400"
          iconBg="bg-pink-500/10"
        />
        <StatsCard
          label="Posts Published"
          value={history ? history.published : "—"}
          icon={FileText}
          iconColor="text-cyan-400"
          iconBg="bg-cyan-500/10"
        />
        <StatsCard
          label="Recent Engagement"
          value={summary ? summary.totals.engagement : dash}
          icon={Heart}
          iconColor="text-amber-400"
          iconBg="bg-amber-500/10"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
        {/* Chart */}
        <div className="lg:col-span-2">
          <AudienceBreakdown summary={summary} failed={failed.summary} />
        </div>

        {/* Connected Platforms (live from /api/status) */}
        <div className="bg-white/[0.03] border border-white/[0.07] rounded-2xl p-5 flex flex-col">
          <h3 className="text-white font-semibold text-base mb-4">Connected Platforms</h3>
          <div className="space-y-3">
            {status === null && !failed.status &&
              [0, 1, 2].map((i) => <div key={i} className="h-[60px] rounded-xl bg-white/[0.03] animate-pulse" />)}
            {failed.status && (
              <p className="text-white/30 text-sm py-4 text-center">Couldn&apos;t load your connections.</p>
            )}
            {status && connected.length === 0 && (
              <p className="text-white/30 text-sm py-4 text-center">No accounts connected yet.</p>
            )}
            {connected.map((platform) => (
              <div
                key={platform.id}
                className="flex items-center gap-3 p-3 rounded-xl bg-white/[0.03] hover:bg-white/[0.06] transition-colors"
              >
                <PlatformIcon platform={platform.id} size="md" />
                <div className="min-w-0 flex-1">
                  <p className="text-white/80 text-sm font-medium truncate">{platform.name}</p>
                  <p className="text-white/30 text-xs truncate">{status?.[platform.id]?.username}</p>
                </div>
                <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" title="Connected" />
              </div>
            ))}
          </div>
          <Link
            href="/accounts"
            className="flex items-center justify-center gap-2 mt-auto pt-4 text-violet-400 text-sm font-medium hover:text-violet-300 transition-colors"
          >
            Manage accounts <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>

      {/* Recent Posts (live from /api/history) */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-white font-semibold text-base">Recent Posts</h3>
          <Link
            href="/compose"
            className="text-violet-400 text-sm font-medium hover:text-violet-300 transition-colors flex items-center gap-1"
          >
            New post <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
        {history === null && !failed.history && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {[0, 1, 2].map((i) => <div key={i} className="h-44 rounded-2xl bg-white/[0.03] animate-pulse" />)}
          </div>
        )}
        {failed.history && (
          <p className="text-white/30 text-sm py-10 text-center">Couldn&apos;t load your recent posts.</p>
        )}
        {history && history.items.length === 0 && (
          <div className="bg-white/[0.03] border border-white/[0.07] rounded-2xl py-12 text-center">
            <p className="text-white/40 text-sm mb-3">Posts you publish from SocialHub will appear here.</p>
            <Link
              href="/compose"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-violet-500/20 text-violet-300 text-sm font-medium hover:bg-violet-500/30"
            >
              <PenSquare className="w-4 h-4" /> Write your first post
            </Link>
          </div>
        )}
        {history && history.items.length > 0 && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {history.items.map((post) => (
              <HistoryPostCard key={post.id} post={post} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
