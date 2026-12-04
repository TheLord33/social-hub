"use client";
import { useEffect, useMemo, useState } from "react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { Globe, Users, Eye, Layers, TrendingUp, TrendingDown, Monitor, Smartphone, Tablet, RefreshCw } from "lucide-react";
import { PlatformIcon } from "@/components/platform-icon";
import type { Platform } from "@/lib/data";
import type { WebsiteAnalytics as Data } from "@/lib/website-analytics";
import { cn, formatNumber } from "@/lib/utils";

const RANGES = [7, 30, 90] as const;
type Range = (typeof RANGES)[number];

const COLORS = { visits: "#34D399", pageViews: "#818CF8" };

// Map referrer hostnames to the social platforms SocialHub posts to.
const SOCIAL_HOSTS: [RegExp, Platform, string][] = [
  [/(^|\.)facebook\.com$|^fb\.me$/, "facebook", "Facebook"],
  [/(^|\.)instagram\.com$/, "instagram", "Instagram"],
  [/(^|\.)linkedin\.com$|^lnkd\.in$/, "linkedin", "LinkedIn"],
  [/^t\.co$|(^|\.)twitter\.com$|(^|\.)x\.com$/, "twitter", "X / Twitter"],
  [/(^|\.)youtube\.com$|^youtu\.be$/, "youtube", "YouTube"],
  [/(^|\.)reddit\.com$/, "reddit", "Reddit"],
  [/(^|\.)tiktok\.com$/, "tiktok", "TikTok"],
];

function describeReferrer(host: string): { label: string; platform?: Platform } {
  if (!host) return { label: "Direct, bookmarks or apps" };
  for (const [re, platform, label] of SOCIAL_HOSTS) if (re.test(host)) return { label, platform };
  if (/(^|\.)google\./.test(host)) return { label: "Google search" };
  if (/(^|\.)bing\.com$/.test(host)) return { label: "Bing search" };
  if (/(^|\.)duckduckgo\.com$/.test(host)) return { label: "DuckDuckGo" };
  return { label: host.replace(/^www\./, "") };
}

let regionNames: Intl.DisplayNames | null = null;
function countryName(code: string) {
  try {
    regionNames ??= new Intl.DisplayNames(["en"], { type: "region" });
    return regionNames.of(code) ?? code;
  } catch {
    return code;
  }
}

function growth(current: number, previous: number | undefined) {
  if (previous === undefined || previous === 0) return undefined;
  return Math.round(((current - previous) / previous) * 100);
}

const shortDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

interface ChartTooltipProps {
  active?: boolean;
  label?: string;
  payload?: { dataKey?: string | number; value?: number; color?: string }[];
}

const ChartTooltip = ({ active, payload, label }: ChartTooltipProps) => {
  if (!active || !payload?.length || !label) return null;
  return (
    <div className="bg-[#1a1a2e] border border-white/10 rounded-xl p-3 shadow-2xl">
      <p className="text-white/60 text-xs mb-2">{shortDate(label)}</p>
      {payload.map((p) => (
        <div key={String(p.dataKey)} className="flex items-center gap-2 text-sm">
          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: p.color }} />
          <span className="text-white/70">{p.dataKey === "visits" ? "Visits" : "Page views"}:</span>
          <span className="text-white font-semibold ml-auto pl-3">{(p.value ?? 0).toLocaleString()}</span>
        </div>
      ))}
    </div>
  );
};

function Stat({ icon: Icon, label, value, change, color, bg }: {
  icon: typeof Users; label: string; value: string; change?: number; color: string; bg: string;
}) {
  return (
    <div className="bg-white/[0.03] border border-white/[0.07] rounded-2xl p-4">
      <div className="flex items-start justify-between mb-3">
        <div className={cn("w-9 h-9 rounded-xl flex items-center justify-center", bg)}>
          <Icon className={color} size={18} />
        </div>
        {change !== undefined && (
          <div
            className={cn(
              "flex items-center gap-1 text-xs font-medium px-2 py-1 rounded-lg",
              change >= 0 ? "text-emerald-400 bg-emerald-400/10" : "text-red-400 bg-red-400/10"
            )}
            title="Compared with the previous period of the same length"
          >
            {change >= 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
            {Math.abs(change)}%
          </div>
        )}
      </div>
      <p className="text-white/40 text-xs font-medium mb-1">{label}</p>
      <p className="text-white text-xl font-bold">{value}</p>
    </div>
  );
}

function BarList({ title, rows, empty }: {
  title: string;
  rows: { key: string; label: React.ReactNode; value: number }[];
  empty: string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="bg-white/[0.03] border border-white/[0.07] rounded-2xl p-5">
      <h4 className="text-white font-semibold text-sm mb-4">{title}</h4>
      {rows.length === 0 ? (
        <p className="text-white/25 text-sm py-6 text-center">{empty}</p>
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.key} className="relative rounded-lg overflow-hidden">
              <div className="absolute inset-y-0 left-0 bg-white/[0.05]" style={{ width: `${(r.value / max) * 100}%` }} />
              <div className="relative flex items-center justify-between gap-3 px-3 py-2 text-sm">
                <span className="text-white/80 truncate min-w-0 flex items-center gap-2">{r.label}</span>
                <span className="text-white font-semibold tabular-nums">{r.value.toLocaleString()}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const DEVICE_ICONS: Record<string, typeof Monitor> = { desktop: Monitor, mobile: Smartphone, tablet: Tablet };

/** Website traffic for the owner's site. Renders nothing for users who don't have access. */
export function WebsiteAnalytics() {
  const [range, setRange] = useState<Range>(30);
  const [data, setData] = useState<Data | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "hidden" | "error">("loading");
  const [reloadKey, setReloadKey] = useState(0);

  // "loading" is set by whoever triggers a refetch (range change / retry), not here.
  const reload = (next?: Range) => {
    setState("loading");
    if (next !== undefined) setRange(next);
    else setReloadKey((k) => k + 1);
  };

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/website-analytics?days=${range}`, { cache: "no-store" })
      .then(async (res) => {
        if (cancelled) return;
        if (res.status === 404 || res.status === 401) return setState("hidden");
        if (!res.ok) return setState("error");
        setData(await res.json());
        setState("ready");
      })
      .catch(() => !cancelled && setState("error"));
    return () => {
      cancelled = true;
    };
  }, [range, reloadKey]);

  const socialVisits = useMemo(
    () => (data?.referrers ?? []).filter((r) => describeReferrer(r.host).platform).reduce((n, r) => n + r.visits, 0),
    [data]
  );

  if (state === "hidden") return null;

  const prev = data?.previous ?? undefined;
  const pagesPerVisit = data && data.totals.visits > 0 ? data.totals.pageViews / data.totals.visits : 0;

  return (
    <section className="mb-10">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 flex items-center justify-center">
            <Globe className="text-emerald-400" size={20} />
          </div>
          <div>
            <h2 className="text-white font-semibold text-lg">Website</h2>
            <p className="text-white/40 text-sm">
              {data?.site || "Your website"} · real visitors from Cloudflare Web Analytics
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 bg-white/[0.03] border border-white/[0.07] rounded-xl p-1">
          {RANGES.map((r) => (
            <button
              key={r}
              onClick={() => r !== range && reload(r)}
              className={cn(
                "px-3 py-1.5 rounded-lg text-xs font-medium transition-all",
                range === r ? "bg-emerald-500/20 text-emerald-300" : "text-white/40 hover:text-white/70"
              )}
            >
              {r} days
            </button>
          ))}
        </div>
      </div>

      {state === "error" && (
        <div className="bg-red-500/5 border border-red-500/20 rounded-2xl p-5 flex items-center justify-between gap-4">
          <p className="text-red-300/80 text-sm">Couldn&apos;t load website traffic from Cloudflare right now.</p>
          <button
            onClick={() => reload()}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-white/70 hover:text-white bg-white/5"
          >
            <RefreshCw size={12} /> Try again
          </button>
        </div>
      )}

      {state !== "error" && (
        <div className={cn("transition-opacity", state === "loading" && "opacity-50")}>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
            <Stat icon={Users} label="Visits" value={data ? formatNumber(data.totals.visits) : "—"}
              change={data ? growth(data.totals.visits, prev?.visits) : undefined}
              color="text-emerald-400" bg="bg-emerald-500/10" />
            <Stat icon={Eye} label="Page views" value={data ? formatNumber(data.totals.pageViews) : "—"}
              change={data ? growth(data.totals.pageViews, prev?.pageViews) : undefined}
              color="text-violet-400" bg="bg-violet-500/10" />
            <Stat icon={Layers} label="Pages per visit" value={data ? pagesPerVisit.toFixed(1) : "—"}
              color="text-cyan-400" bg="bg-cyan-500/10" />
            <Stat icon={Globe} label="Visits from social media" value={data ? formatNumber(socialVisits) : "—"}
              color="text-pink-400" bg="bg-pink-500/10" />
          </div>

          <div className="bg-white/[0.03] border border-white/[0.07] rounded-2xl p-6 mb-4">
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-white font-semibold text-base">Visitors over time</h3>
              <div className="flex items-center gap-4 text-xs text-white/50">
                <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full" style={{ background: COLORS.visits }} />Visits</span>
                <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full" style={{ background: COLORS.pageViews }} />Page views</span>
              </div>
            </div>
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={data?.daily ?? []} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  {Object.entries(COLORS).map(([key, color]) => (
                    <linearGradient key={key} id={`web-grad-${key}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={color} stopOpacity={0.3} />
                      <stop offset="95%" stopColor={color} stopOpacity={0} />
                    </linearGradient>
                  ))}
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                <XAxis dataKey="date" tickFormatter={shortDate} minTickGap={24}
                  tick={{ fill: "rgba(255,255,255,0.35)", fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: "rgba(255,255,255,0.35)", fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip content={<ChartTooltip />} />
                {(["pageViews", "visits"] as const).map((key) => (
                  <Area key={key} type="monotone" dataKey={key} stroke={COLORS[key]} strokeWidth={2}
                    fill={`url(#web-grad-${key})`} dot={false} activeDot={{ r: 4, fill: COLORS[key], strokeWidth: 0 }} />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <BarList
              title="Where visitors come from"
              empty="No visits in this period yet."
              rows={(data?.referrers ?? []).map((r) => {
                const { label, platform } = describeReferrer(r.host);
                return {
                  key: r.host || "direct",
                  value: r.visits,
                  label: (
                    <>
                      {platform ? <PlatformIcon platform={platform} size="sm" /> : <Globe size={14} className="text-white/30 shrink-0 mx-[7px]" />}
                      <span className="truncate">{label}</span>
                    </>
                  ),
                };
              })}
            />
            <BarList
              title="Most viewed pages"
              empty="No page views in this period yet."
              rows={(data?.pages ?? []).map((p) => ({
                key: p.path,
                value: p.pageViews,
                label: <span className="truncate font-mono text-xs">{p.path}</span>,
              }))}
            />
            <BarList
              title="Countries (page views)"
              empty="No visitors in this period yet."
              rows={(data?.countries ?? []).map((c) => ({ key: c.code, value: c.pageViews, label: countryName(c.code) }))}
            />
            <BarList
              title="Devices (page views)"
              empty="No visitors in this period yet."
              rows={(data?.devices ?? []).map((d) => {
                const Icon = DEVICE_ICONS[d.type] ?? Monitor;
                return {
                  key: d.type,
                  value: d.pageViews,
                  label: (
                    <>
                      <Icon size={14} className="text-white/40 shrink-0" />
                      <span className="capitalize">{d.type}</span>
                    </>
                  ),
                };
              })}
            />
          </div>
        </div>
      )}
    </section>
  );
}
