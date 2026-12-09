import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Chart from "chart.js/auto";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  ChevronDown,
  MoreHorizontal,
  PieChart,
  PiggyBank,
  Plus,
  Sparkles,
  Wallet,
} from "lucide-react";

import { AllocationDonut, EmptyState, ErrorBox, Field, Loading, StatusBadge } from "../components/common";
import { useAuth } from "../context/AuthContext";
import { beneficiariesApi, executionsApi, incomeApi, opsApi, rulesApi } from "../services/api";
import { formatDate, formatDateTime, formatMoney, toMinor } from "../utils/format";

const CHART_COLORS = ["#16A34A", "#0B1F3A", "#D97706", "#2563EB", "#7C3AED", "#DB2777", "#0891B2", "#65A30D"];
const AVATAR_COLORS = ["bg-emerald-100 text-emerald-800", "bg-blue-100 text-blue-800", "bg-amber-100 text-amber-800", "bg-purple-100 text-purple-800", "bg-rose-100 text-rose-800"];

function pct(part, whole) {
  if (!whole) return 0;
  return Math.min(100, Math.max(0, (part / whole) * 100));
}

function initials(name) {
  return (name || "?")
    .split(/\s+/)
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export default function DashboardPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [summary, setSummary] = useState(null);
  const [beneficiaries, setBeneficiaries] = useState([]);
  const [unread, setUnread] = useState(0);
  const [error, setError] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [openBeneficiaryMenu, setOpenBeneficiaryMenu] = useState(null);
  const [incomeMajor, setIncomeMajor] = useState("");
  const [preview, setPreview] = useState(null);
  const [runMessage, setRunMessage] = useState(null);
  const chartRef = useRef(null);
  const chartInstance = useRef(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [dash, bens, notes] = await Promise.all([
        opsApi.dashboard(),
        beneficiariesApi.list(),
        opsApi.notifications(),
      ]);
      setSummary(dash);
      setBeneficiaries(bens.items);
      setUnread(notes.items.filter((n) => !n.read_at).length);
    } catch (err) {
      setError(err);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const breakdown = useMemo(() => summary?.allocation_breakdown || [], [summary]);
  const salaryMinor = summary?.salary?.amount_minor || 0;
  const allocatedMinor = summary?.total_allocated_minor || 0;
  const remainingMinor = summary?.available_balance_minor || 0;

  useEffect(() => {
    if (!chartRef.current || !summary) return;
    chartInstance.current?.destroy();
    const ctx = chartRef.current.getContext("2d");
    chartInstance.current = new Chart(ctx, {
      type: "doughnut",
      data: {
        labels: breakdown.map((b) => b.label),
        datasets: [
          {
            data: breakdown.map((b) => b.amount_minor),
            backgroundColor: breakdown.map((_, i) => CHART_COLORS[i % CHART_COLORS.length]),
            borderWidth: 3,
            borderColor: "#ffffff",
            hoverOffset: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "68%",
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (item) => ` ${formatMoney(item.parsed)} (${pct(item.parsed, salaryMinor).toFixed(1)}%)`,
            },
          },
        },
      },
    });
    return () => chartInstance.current?.destroy();
  }, [breakdown, salaryMinor, summary]);

  async function onSimulateAndPreview(event) {
    event.preventDefault();
    setError(null);
    setRunMessage(null);
    try {
      const created = await incomeApi.simulate({ amount_minor: toMinor(incomeMajor) });
      const plan = await rulesApi.preview({ income_amount_minor: created.amount_minor });
      setPreview({ ...plan, income_event_id: created.id });
    } catch (err) {
      setError(err);
    }
  }

  async function onRunNow() {
    setError(null);
    try {
      const created = await executionsApi.create(
        {
          income_event_id: preview.income_event_id,
          expected_total_allocated_minor: preview.total_allocated_minor,
          expected_remaining_minor: preview.remaining_minor,
        },
        `web-${Date.now()}`
      );
      setRunMessage(`Split finished: ${created.status} — allocated ${formatMoney(created.total_allocated_minor)}.`);
      setPreview(null);
      await load();
    } catch (err) {
      setError(err);
    }
  }

  async function onSignOut() {
    await logout();
    navigate("/login");
  }

  if (!summary && !error) return <Loading />;

  const firstName = (user?.full_name || "there").split(/\s+/)[0];
  const allocatedByDestination = new Map(
    breakdown.map((b) => [b.destination_id, b.amount_minor])
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-bold tracking-tight text-ink">Welcome back, {firstName}!</h1>
          <p className="mt-1 text-sm text-neutral-600">Here's your PaySplit overview for this month.</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            aria-label="Notifications"
            onClick={() => navigate("/settings")}
            className="relative flex h-10 w-10 items-center justify-center rounded-full border border-neutral-200 bg-white text-neutral-700 shadow-sm transition hover:bg-neutral-50 focus:outline-none focus:ring-4 focus:ring-ink/10"
          >
            <Bell className="h-5 w-5" aria-hidden="true" />
            {unread > 0 ? (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
                {unread}
              </span>
            ) : null}
          </button>
          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              className="flex items-center gap-2.5 rounded-full border border-neutral-200 bg-white py-1.5 pl-1.5 pr-3 shadow-sm transition hover:bg-neutral-50 focus:outline-none focus:ring-4 focus:ring-ink/10"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-accent to-accentdark text-xs font-bold text-white">
                {initials(user?.full_name)}
              </span>
              <span className="hidden max-w-36 truncate text-sm font-semibold text-neutral-800 sm:block">
                {user?.full_name}
              </span>
              <ChevronDown className="h-4 w-4 text-neutral-500" aria-hidden="true" />
            </button>
            {menuOpen ? (
              <div className="absolute right-0 z-20 mt-2 w-44 rounded-xl border border-neutral-200 bg-white p-1.5 shadow-lift" role="menu">
                <button type="button" className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-neutral-50" onClick={() => { setMenuOpen(false); navigate("/settings"); }}>
                  Profile & settings
                </button>
                <button type="button" className="block w-full rounded-lg px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50" onClick={onSignOut}>
                  Sign out
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <ErrorBox error={error} />
      {runMessage ? <p className="rounded-xl bg-green-50 px-4 py-3 text-sm text-green-800">{runMessage}</p> : null}

      {/* Financial summary cards */}
      <div className="grid gap-4 md:grid-cols-3">
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-accentdark via-accent to-emerald-400 p-5 text-white shadow-lift">
          <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-white/15 blur-2xl" />
          <div className="relative flex items-start justify-between">
            <p className="text-sm font-medium text-white/80">Total Salary</p>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20">
              <Wallet className="h-5 w-5" aria-hidden="true" />
            </span>
          </div>
          <p className="relative mt-2 text-3xl font-bold tracking-tight tabular-nums">
            {summary?.salary ? formatMoney(salaryMinor, summary.salary.currency) : formatMoney(0)}
          </p>
          <p className="relative mt-1 text-xs text-white/75">
            {summary?.salary ? `Received ${formatDateTime(summary.salary.received_at)}` : "No income recorded yet"}
          </p>
        </section>

        <section className="card">
          <div className="flex items-start justify-between">
            <p className="text-sm font-medium text-neutral-500">Total Allocations</p>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent/10 text-accent">
              <PieChart className="h-5 w-5" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-3xl font-bold tracking-tight tabular-nums text-ink">{formatMoney(allocatedMinor)}</p>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-neutral-100">
            <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${pct(allocatedMinor, salaryMinor)}%` }} />
          </div>
          <p className="mt-2 text-xs text-neutral-500">{pct(allocatedMinor, salaryMinor).toFixed(1)}% of salary allocated</p>
        </section>

        <section className="card">
          <div className="flex items-start justify-between">
            <p className="text-sm font-medium text-neutral-500">Remaining Balance</p>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-gold">
              <PiggyBank className="h-5 w-5" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-3xl font-bold tracking-tight tabular-nums text-ink">{formatMoney(remainingMinor)}</p>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-neutral-100">
            <div className="h-full rounded-full bg-gold transition-all" style={{ width: `${pct(remainingMinor, salaryMinor)}%` }} />
          </div>
          <p className="mt-2 text-xs text-neutral-500">{pct(remainingMinor, salaryMinor).toFixed(1)}% of salary available</p>
        </section>
      </div>

      {/* Breakdown + beneficiaries */}
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="card lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-ink">Allocation Breakdown</h2>
            <Link className="text-sm font-medium text-accent hover:underline" to="/transactions">View Details</Link>
          </div>
          {breakdown.length === 0 ? (
            <div className="mt-4">
              <EmptyState message="No allocations yet. Record income below and run your first split — the breakdown will appear here." />
            </div>
          ) : (
            <div className="mt-4 flex flex-wrap items-center gap-6">
              <div className="relative h-56 w-56 shrink-0">
                <canvas ref={chartRef} aria-label="Allocation breakdown doughnut chart" />
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">Allocated</span>
                  <span className="text-lg font-bold tabular-nums text-ink">{pct(allocatedMinor, salaryMinor).toFixed(0)}%</span>
                </div>
              </div>
              <ul className="min-w-52 flex-1 space-y-2.5 text-sm">
                {breakdown.map((item, i) => (
                  <li key={`${item.destination_id}-${item.label}`} className="flex items-center gap-2.5">
                    <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: CHART_COLORS[i % CHART_COLORS.length] }} />
                    <span className="flex-1 text-neutral-700">{item.label}</span>
                    <span className="font-semibold tabular-nums text-ink">{formatMoney(item.amount_minor)}</span>
                    <span className="w-14 text-right tabular-nums text-neutral-500">{pct(item.amount_minor, salaryMinor).toFixed(1)}%</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section className="card">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-ink">Your Beneficiaries</h2>
            <Link className="btn-accent px-3 py-1.5 text-xs" to="/beneficiaries">
              <Plus className="h-4 w-4" aria-hidden="true" /> Add Beneficiary
            </Link>
          </div>
          {beneficiaries.length === 0 ? (
            <div className="mt-4"><EmptyState message="No beneficiaries yet. Add the people you pay each month." /></div>
          ) : (
            <ul className="mt-4 space-y-3">
              {beneficiaries.slice(0, 5).map((person, i) => (
                <li key={person.id} className="relative flex items-center gap-3">
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold ${AVATAR_COLORS[i % AVATAR_COLORS.length]}`}>
                    {initials(person.display_name)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-neutral-800">{person.display_name}</span>
                    <span className="block text-xs capitalize text-neutral-500">
                      {person.beneficiary_type} · {allocatedByDestination.has(person.id) ? formatMoney(allocatedByDestination.get(person.id)) : "No allocation yet"}
                    </span>
                  </span>
                  <button
                    type="button"
                    aria-label={`Options for ${person.display_name}`}
                    className="rounded-lg p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700"
                    onClick={() => setOpenBeneficiaryMenu(openBeneficiaryMenu === person.id ? null : person.id)}
                  >
                    <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
                  </button>
                  {openBeneficiaryMenu === person.id ? (
                    <div className="absolute right-0 top-10 z-20 w-40 rounded-xl border border-neutral-200 bg-white p-1.5 shadow-lift">
                      <Link className="block rounded-lg px-3 py-2 text-sm hover:bg-neutral-50" to="/beneficiaries" onClick={() => setOpenBeneficiaryMenu(null)}>
                        View / edit
                      </Link>
                      <Link className="block rounded-lg px-3 py-2 text-sm hover:bg-neutral-50" to="/rules" onClick={() => setOpenBeneficiaryMenu(null)}>
                        Add allocation rule
                      </Link>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Recent transactions + promo */}
      <div className="grid gap-4 lg:grid-cols-3">
        <section className="card lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-ink">Recent Transactions</h2>
            <Link className="text-sm font-medium text-accent hover:underline" to="/transactions">View All</Link>
          </div>
          {summary?.recent_transactions?.length ? (
            <ul className="mt-3 divide-y divide-neutral-100">
              {summary.recent_transactions.map((t) => (
                <li key={t.id} className="flex items-center gap-3 py-2.5 text-sm">
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                    t.status === "success" ? "bg-green-100 text-green-700" : t.status === "failed" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"
                  }`}>
                    {t.status === "success" ? <ArrowDownLeft className="h-4 w-4" aria-hidden="true" /> : <ArrowUpRight className="h-4 w-4" aria-hidden="true" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-neutral-800">{t.description || t.type}</span>
                    <span className="block text-xs text-neutral-500">{formatDateTime(t.created_at)}</span>
                  </span>
                  <span className={`font-semibold tabular-nums ${t.status === "success" ? "text-green-700" : t.status === "failed" ? "text-red-600" : "text-amber-700"}`}>
                    {formatMoney(t.amount_minor, t.currency)}
                  </span>
                  <StatusBadge status={t.status} />
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-4"><EmptyState message="No transactions yet — run your first split below." /></div>
          )}
        </section>

        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-accentdark via-emerald-800 to-inkdeep p-6 text-white shadow-lift">
          <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-14 h-44 w-44 rounded-full bg-white/10 blur-2xl" />
          <div aria-hidden="true" className="pointer-events-none absolute -bottom-16 -left-8 h-40 w-40 rounded-full bg-emerald-300/20 blur-2xl" />
          <Sparkles className="relative h-6 w-6 text-emerald-300" aria-hidden="true" />
          <h2 className="relative mt-3 text-xl font-bold leading-snug">Smarter Money Management</h2>
          <p className="relative mt-2 text-sm leading-relaxed text-white/75">
            With PaySplit, you're always in control of your finances.
          </p>
          <PiggyBank className="relative mt-6 h-20 w-20 text-white/25" aria-hidden="true" />
          <Link to="/rules" className="relative mt-4 inline-block rounded-xl bg-white px-4 py-2 text-sm font-bold text-accentdark shadow-sm transition hover:bg-emerald-50">
            Create an allocation
          </Link>
        </section>
      </div>

      {/* Run a split */}
      <section className="card">
        <h2 className="text-base font-bold text-ink">Run a split</h2>
        <p className="mt-1 text-sm text-neutral-600">Sandbox only — no real money moves. Record income, preview the exact allocation, then confirm.</p>
        <form onSubmit={onSimulateAndPreview} className="mt-4 flex max-w-md items-end gap-2">
          <Field label="Income amount (₦)">
            <input className="input" type="number" min="0.01" step="0.01" required value={incomeMajor} onChange={(e) => setIncomeMajor(e.target.value)} />
          </Field>
          <button className="btn-primary">Record & preview</button>
        </form>
        {preview ? (
          <div className="mt-5">
            <AllocationDonut
              allocations={preview.allocations}
              remainingMinor={preview.remaining_minor}
              totalMinor={preview.income_amount_minor}
            />
            <table className="mt-5 w-full text-sm">
              <tbody>
                {preview.allocations.map((a) => (
                  <tr key={a.rule_id} className="border-b border-neutral-100">
                    <td className="py-2">{a.label}</td>
                    <td className="py-2 text-right tabular-nums">{formatMoney(a.amount_minor)}</td>
                  </tr>
                ))}
                <tr className="font-medium">
                  <td className="py-2">Remaining in available balance</td>
                  <td className="py-2 text-right tabular-nums">{formatMoney(preview.remaining_minor)}</td>
                </tr>
              </tbody>
            </table>
            <button type="button" className="btn-accent mt-4" onClick={onRunNow}>Confirm run</button>
          </div>
        ) : null}
      </section>
    </div>
  );
}
