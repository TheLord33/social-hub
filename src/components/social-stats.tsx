"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Users, Heart, MessageCircle, Share2, ExternalLink, RefreshCw, Sparkles, LayoutGrid } from "lucide-react";
import { PlatformIcon } from "@/components/platform-icon";
import type { PlatformStats } from "@/lib/platform-stats-types";
import { cn, formatNumber } from "@/lib/utils";

const NAMES = { facebook: "Facebook", instagram: "Instagram" } as const;
type MetaPlatform = keyof typeof NAMES;

function Stat({ icon: Icon, label, value, hint, color, bg }: {
  icon: typeof Users; label: string; value: string; hint?: string; color: string; bg: string;
}) {
  return (
    <div className="bg-white/[0.03] border border-white/[0.07] rounded-2xl p-4">
      <div className={cn("w-9 h-9 rounded-xl flex items-center justify-center mb-3", bg)}>
        <Icon className={color} size={18} />
      </div>
      <p className="text-white/40 text-xs font-medium mb-1">{label}</p>
      <p className="text-white text-xl font-bold">{value}</p>
      {hint && <p className="text-white/25 text-xs mt-1">{hint}</p>}
    </div>
  );
}

const ago = (iso: string) => {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days < 1) return "today";
  if (days === 1) return "yesterday";
  if (days < 30) return `${days} days ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
};

const fmt = (n: number | null | undefined) => (n === null || n === undefined ? "—" : formatNumber(n));

type State = "loading" | "ready" | "not_connected" | "reconnect" | "error";

/** Real stats for the signed-in user's connected Facebook Page or Instagram account. */
export function SocialStats({ platform }: { platform: MetaPlatform }) {
  const name = NAMES[platform];
  const [data, setData] = useState<PlatformStats | null>(null);
  const [state, setState] = useState<State>("loading");
  const [reloadKey, setReloadKey] = useState(0);

  const reload = () => {
    setState("loading");
    setReloadKey((k) => k + 1);
  };

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/stats/${platform}`, { cache: "no-store" })
      .then(async (res) => {
        if (cancelled) return;
        if (res.status === 404) return setState("not_connected");
        if (res.status === 409) return setState("reconnect");
        if (!res.ok) return setState("error");
        setData(await res.json());
        setState("ready");
      })
      .catch(() => !cancelled && setState("error"));
    return () => {
      cancelled = true;
    };
  }, [platform, reloadKey]);

  if (state === "not_connected") return null;

  const second = data?.stats.find((s) => s.key !== "followers");
  const n = data?.recent.length ?? 0;
  const recentHint = data ? `Latest ${n} post${n === 1 ? "" : "s"}` : undefined;

  return (
    <section className="mb-10">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-4">
        <div className="flex items-center gap-3">
          <PlatformIcon platform={platform} size="lg" />
          <div>
            <h2 className="text-white font-semibold text-lg">{name}</h2>
            <p className="text-white/40 text-sm">
              {data ? (
                <a href={data.account.url} target="_blank" rel="noopener noreferrer" className="hover:text-white/70">
                  {data.account.name}
                </a>
              ) : (
                `Your ${name} account`
              )}{" "}
              · live numbers from {name}
            </p>
          </div>
        </div>
        {state !== "reconnect" && (
          <button
            onClick={reload}
            disabled={state === "loading"}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-white/50 hover:text-white bg-white/[0.03] border border-white/[0.07] disabled:opacity-50"
          >
            <RefreshCw size={12} className={cn(state === "loading" && "animate-spin")} /> Refresh
          </button>
        )}
      </div>

      {state === "reconnect" && (
        <div className="bg-amber-500/5 border border-amber-500/20 rounded-2xl p-5 flex items-center justify-between gap-4">
          <p className="text-amber-200/80 text-sm">
            {name} needs to be reconnected before SocialHub can read its stats.
          </p>
          <Link href="/accounts" className="px-3 py-1.5 rounded-lg text-xs font-medium text-white bg-white/10 hover:bg-white/15 shrink-0">
            Go to Accounts
          </Link>
        </div>
      )}

      {state === "error" && (
        <div className="bg-red-500/5 border border-red-500/20 rounded-2xl p-5 flex items-center justify-between gap-4">
          <p className="text-red-300/80 text-sm">Couldn&apos;t load {name} stats right now.</p>
          <button
            onClick={reload}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-white/70 hover:text-white bg-white/5"
          >
            <RefreshCw size={12} /> Try again
          </button>
        </div>
      )}

      {(state === "loading" || state === "ready") && (
        <div className={cn("transition-opacity", state === "loading" && "opacity-50")}>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
            <Stat icon={Users} label="Followers" value={data ? fmt(data.followers) : "—"}
              color="text-sky-400" bg="bg-sky-500/10" />
            <Stat icon={LayoutGrid} label={second?.label ?? "—"} value={fmt(second?.value)}
              hint={platform === "instagram" ? "All time" : undefined}
              color="text-cyan-400" bg="bg-cyan-500/10" />
            <Stat icon={Heart} label={`${data?.reactionLabel ?? "Likes"} on recent posts`}
              value={data ? formatNumber(data.recentTotals.likes) : "—"} hint={recentHint}
              color="text-pink-400" bg="bg-pink-500/10" />
            <Stat icon={MessageCircle} label="Comments on recent posts"
              value={data ? formatNumber(data.recentTotals.comments) : "—"} hint={recentHint}
              color="text-violet-400" bg="bg-violet-500/10" />
          </div>

          <div className="bg-white/[0.03] border border-white/[0.07] rounded-2xl p-5">
            <h3 className="text-white font-semibold text-sm mb-4">Latest posts</h3>
            {data?.notice && (
              <p className="text-amber-200/70 text-xs bg-amber-500/5 border border-amber-500/15 rounded-lg px-3 py-2 mb-4">
                {data.notice}
              </p>
            )}
            {data && data.recent.length === 0 ? (
              !data.notice && <p className="text-white/25 text-sm py-6 text-center">No posts on this account yet.</p>
            ) : (
              <ul className="divide-y divide-white/5">
                {(data?.recent ?? []).map((p) => (
                  <li key={p.id} className="flex items-center gap-4 py-3 first:pt-0 last:pb-0">
                    <a href={p.url} target="_blank" rel="noopener noreferrer" className="shrink-0">
                      {p.thumbnail ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.thumbnail} alt="" className="w-16 h-16 object-cover rounded-lg bg-white/5" />
                      ) : (
                        <div className="w-16 h-16 rounded-lg bg-white/5 flex items-center justify-center">
                          <PlatformIcon platform={platform} size="sm" />
                        </div>
                      )}
                    </a>
                    <div className="min-w-0 flex-1">
                      <a href={p.url} target="_blank" rel="noopener noreferrer"
                        className="text-white/85 text-sm hover:text-white line-clamp-2 flex items-start gap-1.5">
                        <span className="min-w-0">{p.text || <span className="text-white/40 italic">No caption</span>}</span>
                        <ExternalLink className="w-3 h-3 mt-1 shrink-0 text-white/30" />
                      </a>
                      <p className="text-white/30 text-xs mt-1 flex items-center gap-2">
                        {ago(p.publishedAt)}
                        {p.viaSocialHub && (
                          <span className="flex items-center gap-1 text-violet-300/80 bg-violet-500/10 px-1.5 py-0.5 rounded">
                            <Sparkles className="w-3 h-3" /> via SocialHub
                          </span>
                        )}
                      </p>
                    </div>
                    <div className="hidden sm:flex items-center gap-4 text-xs text-white/60 tabular-nums shrink-0">
                      <span className="flex items-center gap-1" title={data?.reactionLabel}><Heart className="w-3.5 h-3.5 text-white/30" />{formatNumber(p.likes)}</span>
                      <span className="flex items-center gap-1" title="Comments"><MessageCircle className="w-3.5 h-3.5 text-white/30" />{formatNumber(p.comments)}</span>
                      {p.shares !== undefined && (
                        <span className="flex items-center gap-1" title="Shares"><Share2 className="w-3.5 h-3.5 text-white/30" />{formatNumber(p.shares)}</span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
