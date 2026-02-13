"use client";

import { useMemo, useState } from "react";
import Insights from "./insights";
import SectionTitle from "@/components/common/section-title";
import { GlobalDataTable } from "@/components/common/global-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";

import { useDashboard } from "@/hooks/dashboard";
import { useUserInfo } from "@/helpers/use-user";

import {
  ArrowDownLeft,
  ArrowUpRight,
  BadgeCheck,
  CalendarDays,
  Filter,
  RefreshCw,
  Search,
  Wallet,
  AlertTriangle,
  Hourglass,
  Hash,
} from "lucide-react";

type TxRow = {
  id: string;
  amount: string;
  status: string;
  createdAt: string;

  game_name?: string;
  game?: { id: string; name: string };

  type?: string;
  direction?: string;
  reference_type?: string;
};

function statusVariant(status?: string) {
  const s = String(status ?? "").toLowerCase();
  if (["confirmed", "completed", "paid", "approved", "granted"].includes(s))
    return "success";
  if (["pending", "processing", "initiated", "requested"].includes(s))
    return "primary";
  return "destructive";
}

function directionVariant(direction?: string) {
  const d = String(direction ?? "").toLowerCase();
  return d === "credit" ? "success" : "destructive";
}

function prettyStatus(s?: string) {
  const x = String(s ?? "").toLowerCase();
  if (!x) return "-";
  return x.charAt(0).toUpperCase() + x.slice(1);
}

function formatMoney(amount: string, currency = "USD") {
  const n = Number(amount);
  if (!Number.isFinite(n)) return amount;
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(n);
  } catch {
    return `$${n.toFixed(2)}`;
  }
}

function formatCompactDate(iso: string) {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function startOfDayISO(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x.toISOString();
}

type DateFilter = "all" | "today" | "last7" | "last30";
const DATE_OPTIONS: { value: DateFilter; label: string }[] = [
  { value: "all", label: "All time" },
  { value: "today", label: "Today" },
  { value: "last7", label: "Last 7 days" },
  { value: "last30", label: "Last 30 days" },
];

type StatusFilter =
  | "all"
  | "pending"
  | "processing"
  | "completed"
  | "confirmed"
  | "approved"
  | "paid"
  | "failed"
  | "rejected";

const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "pending", label: "Pending" },
  { value: "processing", label: "Processing" },
  { value: "confirmed", label: "Confirmed" },
  { value: "approved", label: "Approved" },
  { value: "paid", label: "Paid" },
  { value: "completed", label: "Completed" },
  { value: "rejected", label: "Rejected" },
  { value: "failed", label: "Failed" },
];

export default function Dashboard() {
  const { id } = useUserInfo();

  // keep your server params stable
  const [params] = useState({
    page: 1,
    limit: 10,
    user_id: id ?? "",
  });

  const { data, isLoading } = useDashboard(params);

  const totals = data?.totals ?? {
    totalDeposits: 0,
    totalWithdraws: 0,
    totalRewards: 0,
  };

  // --- UI Filters (draft + applied like your other pages) ---
  const [filters, setFilters] = useState<{
    date: DateFilter;
    status: StatusFilter;
    search: string;
  }>({ date: "all", status: "all", search: "" });

  const [applied, setApplied] = useState(filters);

  const apply = () => setApplied(filters);
  const reset = () => {
    const cleared = { date: "all", status: "all", search: "" } as const;
    setFilters(cleared);
    setApplied(cleared);
  };

  const activeFiltersCount =
    (applied.date !== "all" ? 1 : 0) +
    (applied.status !== "all" ? 1 : 0) +
    (applied.search.trim() ? 1 : 0);

  const hasDraftChanges =
    filters.date !== applied.date ||
    filters.status !== applied.status ||
    filters.search !== applied.search;

  // ✅ Normalize once
  const depositsRaw: TxRow[] = useMemo(() => {
    const items = Array.isArray(data?.pages?.deposits?.items)
      ? data.pages.deposits.items
      : [];
    return items.map((d: any) => ({
      id: d.id ?? d._id,
      amount: String(d.amount ?? "0"),
      status: String(d.status ?? "pending"),
      createdAt: d.createdAt ?? new Date().toISOString(),
      game_name: d.game_name ?? d.game?.name ?? d.gameName ?? "-",
      game: d.game,
      type: d.type,
      direction: d.direction,
      reference_type: d.reference_type,
    }));
  }, [data]);

  const withdrawsRaw: TxRow[] = useMemo(() => {
    const items = Array.isArray(data?.pages?.withdraws?.items)
      ? data.pages.withdraws.items
      : [];
    return items.map((w: any) => ({
      id: w.id ?? w._id,
      amount: String(w.amount ?? "0"),
      status: String(w.status ?? "pending"),
      createdAt: w.createdAt ?? new Date().toISOString(),
      game_name: w.game_name ?? w.game?.name ?? w.gameName ?? "-",
      game: w.game,
      type: w.type,
      direction: w.direction ?? "debit",
      reference_type: w.reference_type ?? w.method ?? "-",
    }));
  }, [data]);

  // ✅ Apply filters (client-side)
  const filterRows = (rows: TxRow[]) => {
    const q = applied.search.trim().toLowerCase();

    let cutoff: Date | null = null;
    if (applied.date !== "all") {
      const now = new Date();
      if (applied.date === "today") cutoff = new Date(startOfDayISO(now));
      if (applied.date === "last7") {
        const d = new Date(now);
        d.setDate(d.getDate() - 7);
        cutoff = new Date(startOfDayISO(d));
      }
      if (applied.date === "last30") {
        const d = new Date(now);
        d.setDate(d.getDate() - 30);
        cutoff = new Date(startOfDayISO(d));
      }
    }

    return rows.filter((r) => {
      // status
      if (applied.status !== "all") {
        const s = String(r.status ?? "").toLowerCase();
        if (s !== String(applied.status).toLowerCase()) return false;
      }

      // date
      if (cutoff) {
        const created = new Date(r.createdAt);
        if (Number.isFinite(created.getTime()) && created < cutoff) return false;
      }

      // search
      if (q) {
        const hay = [
          r.id,
          r.amount,
          r.status,
          r.game_name,
          r.reference_type,
          r.direction,
          r.type,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  };

  const deposits = useMemo(() => filterRows(depositsRaw), [depositsRaw, applied]);
  const withdraws = useMemo(
    () => filterRows(withdrawsRaw),
    [withdrawsRaw, applied]
  );

  // ✅ KPI mini-cards (based on filtered results)
  const kpis = useMemo(() => {
    const currency = "USD";

    const depCompletedAmt = deposits
      .filter((r) => ["confirmed", "completed"].includes(String(r.status).toLowerCase()))
      .reduce((acc, r) => acc + (Number(r.amount) || 0), 0);

    const wdPaidAmt = withdraws
      .filter((r) =>
        ["paid", "approved", "completed"].includes(String(r.status).toLowerCase())
      )
      .reduce((acc, r) => acc + (Number(r.amount) || 0), 0);

    const depPending = deposits.filter((r) =>
      ["pending", "initiated", "processing"].includes(String(r.status).toLowerCase())
    ).length;

    const wdPending = withdraws.filter((r) =>
      ["requested", "pending", "processing"].includes(String(r.status).toLowerCase())
    ).length;

    const depFailed = deposits.filter((r) =>
      ["failed", "rejected"].includes(String(r.status).toLowerCase())
    ).length;

    const wdFailed = withdraws.filter((r) =>
      ["failed", "rejected"].includes(String(r.status).toLowerCase())
    ).length;

    return {
      currency,
      depCompletedAmt,
      wdPaidAmt,
      depPending,
      wdPending,
      depFailed,
      wdFailed,
    };
  }, [deposits, withdraws]);

  if (isLoading) {
    return (
      <div className="p-10 text-white flex items-center justify-center h-full">
        <Spinner className="size-12" />
      </div>
    );
  }

  return (
    <div className="space-y-6 mt-12">
      {/* Top: Title + actions */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <SectionTitle title="Dashboard" />
          <div className="text-xs text-white/50">
            Overview of deposits and redeems for your account.
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            className="rounded-2xl"
            onClick={() => window.location.reload()}
            title="Refresh"
          >
            <RefreshCw className="mr-2 size-4" />
            Refresh
          </Button>
        </div>
      </div>

      {/* INSIGHTS (keep your component) */}
      <Insights totals={totals} />

      {/* KPI strip (more premium) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-white/10 bg-white/5 p-4 shadow-[0_0_0_1px_rgba(255,255,255,0.03)]">
          <div className="flex items-center justify-between">
            <div className="text-xs text-white/60">Deposits completed</div>
            <Wallet className="size-4 text-white/70" />
          </div>
          <div className="mt-2 text-2xl font-semibold text-white">
            {formatMoney(String(kpis.depCompletedAmt), kpis.currency)}
          </div>
          <div className="mt-1 text-xs text-white/40">
            {deposits.length} record(s) shown
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/5 p-4 shadow-[0_0_0_1px_rgba(255,255,255,0.03)]">
          <div className="flex items-center justify-between">
            <div className="text-xs text-white/60">Redeems paid</div>
            <BadgeCheck className="size-4 text-white/70" />
          </div>
          <div className="mt-2 text-2xl font-semibold text-white">
            {formatMoney(String(kpis.wdPaidAmt), kpis.currency)}
          </div>
          <div className="mt-1 text-xs text-white/40">
            {withdraws.length} record(s) shown
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/5 p-4 shadow-[0_0_0_1px_rgba(255,255,255,0.03)]">
          <div className="flex items-center justify-between">
            <div className="text-xs text-white/60">Pending</div>
            <Hourglass className="size-4 text-white/70" />
          </div>
          <div className="mt-2 text-2xl font-semibold text-white">
            {kpis.depPending + kpis.wdPending}
          </div>
          <div className="mt-1 text-xs text-white/40">
            Deposits {kpis.depPending} • Redeems {kpis.wdPending}
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/5 p-4 shadow-[0_0_0_1px_rgba(255,255,255,0.03)]">
          <div className="flex items-center justify-between">
            <div className="text-xs text-white/60">Failed</div>
            <AlertTriangle className="size-4 text-white/70" />
          </div>
          <div className="mt-2 text-2xl font-semibold text-white">
            {kpis.depFailed + kpis.wdFailed}
          </div>
          <div className="mt-1 text-xs text-white/40">
            Deposits {kpis.depFailed} • Redeems {kpis.wdFailed}
          </div>
        </div>
      </div>

      {/* Filters (shared for both tables) */}
      <div className="rounded-2xl border border-white/10 bg-white/5 p-4 shadow-[0_0_0_1px_rgba(255,255,255,0.03)]">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:flex-1">
            <div className="space-y-2">
              <Label className="text-white/80">Status</Label>
              <div className="relative">
                <Filter className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-white/40" />
                <select
                  value={filters.status}
                  onChange={(e) =>
                    setFilters((p) => ({ ...p, status: e.target.value as StatusFilter }))
                  }
                  className="h-10 w-full rounded-2xl border border-white/10 bg-white/5 pl-10 pr-3 text-white outline-none focus:ring-2 focus:ring-white/10"
                >
                  {STATUS_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value} className="bg-[#0f0f0f]">
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-white/80">Date</Label>
              <div className="relative">
                <CalendarDays className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-white/40" />
                <select
                  value={filters.date}
                  onChange={(e) =>
                    setFilters((p) => ({ ...p, date: e.target.value as DateFilter }))
                  }
                  className="h-10 w-full rounded-2xl border border-white/10 bg-white/5 pl-10 pr-3 text-white outline-none focus:ring-2 focus:ring-white/10"
                >
                  {DATE_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value} className="bg-[#0f0f0f]">
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2 sm:col-span-2 lg:col-span-1">
              <Label className="text-white/80">Search</Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-white/40" />
                <Input
                  value={filters.search}
                  onChange={(e) => setFilters((p) => ({ ...p, search: e.target.value }))}
                  placeholder="Game, amount, status, id..."
                  className="h-10 rounded-2xl border-white/10 bg-white/5 pl-10 text-white placeholder:text-white/30 focus-visible:ring-white/10"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              className="rounded-2xl"
              onClick={apply}
              disabled={!hasDraftChanges}
              title={!hasDraftChanges ? "No changes to apply" : "Apply filters"}
            >
              Apply
            </Button>
            <Button
              variant="secondary"
              className="rounded-2xl"
              onClick={reset}
              disabled={activeFiltersCount === 0 && !filters.search}
            >
              Reset
            </Button>

            {activeFiltersCount > 0 ? (
              <div className="ml-0 text-xs text-white/60 lg:ml-2">
                {activeFiltersCount} filter{activeFiltersCount > 1 ? "s" : ""} active
              </div>
            ) : (
              <div className="ml-0 text-xs text-white/40 lg:ml-2">No filters applied</div>
            )}
          </div>
        </div>
      </div>

      {/* Tables */}
      <div className="gap-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2">
        {/* Deposits */}
        <GlobalDataTable<TxRow>
          title="Deposits"
          columns={[
            {
              key: "id",
              title: "ID",
              render: (row) => (
                <div className="flex items-center gap-2">
                  <Hash className="size-4 text-white/40" />
                  <span className="font-mono text-xs text-white/80">
                    {String(row.id).slice(0, 10)}…
                  </span>
                </div>
              ),
            },
            { key: "game", title: "Game", render: (row) => row.game_name ?? "-" },
            {
              key: "amount",
              title: "Amount",
              align: "right",
              render: (row) => formatMoney(row.amount, "USD"),
            },
            {
              key: "status",
              title: "Status",
              render: (row) => (
                <Badge variant={statusVariant(row.status)}>{prettyStatus(row.status)}</Badge>
              ),
            },
            {
              key: "createdAt",
              title: "Date",
              render: (row) => <span className="text-white/80">{formatCompactDate(row.createdAt)}</span>,
            },
          ]}
          data={deposits}
          showActions={false}
        />

        {/* Redeems */}
        <GlobalDataTable<TxRow>
          title="Redeems"
          columns={[
            {
              key: "flow",
              title: "Flow",
              render: (row) => {
                const isCredit = String(row.direction ?? "").toLowerCase() === "credit";
                return (
                  <div className="flex items-center gap-2">
                    {isCredit ? (
                      <ArrowDownLeft className="size-4 text-white/70" />
                    ) : (
                      <ArrowUpRight className="size-4 text-white/70" />
                    )}
                    <Badge variant={directionVariant(row.direction)}>
                      {(row.direction ?? "-").toUpperCase()}
                    </Badge>
                  </div>
                );
              },
            },
            { key: "game", title: "Game", render: (row) => row.game_name ?? "-" },
            {
              key: "amount",
              title: "Amount",
              align: "right",
              render: (row) => formatMoney(row.amount, "USD"),
            },
            {
              key: "status",
              title: "Status",
              render: (row) => (
                <Badge variant={statusVariant(row.status)}>{prettyStatus(row.status)}</Badge>
              ),
            },
            { key: "reference_type", title: "Reference", render: (row) => row.reference_type ?? "-" },
            {
              key: "createdAt",
              title: "Date",
              render: (row) => <span className="text-white/80">{formatCompactDate(row.createdAt)}</span>,
            },
          ]}
          data={withdraws}
          showActions={false}
        />
      </div>
    </div>
  );
} 