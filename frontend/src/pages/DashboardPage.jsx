import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Chart from "chart.js/auto";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  ChevronRight,
  Eye,
  EyeOff,
  Plus,
  Send,
  Wallet,
  ArrowDownToLine,
  BadgeCheck,
  CheckCircle2,
  Clock3,
  Search,
} from "lucide-react";
import { AllocationDonut, ErrorBox, Field, Loading, StatusBadge } from "../components/common";
import SetupChecklistModal from "../components/SetupChecklistModal";
import { useAuth } from "../context/AuthContext";
import { beneficiariesApi, executionsApi, incomeApi, opsApi, rulesApi } from "../services/api";
import { formatDateTime, formatMoney, toMinor } from "../utils/format";

const COLORS = ["#33a9f4", "#111315", "#e0e5e9", "#91d6ff", "#81909a", "#168de0"];
function percent(value, total) { return total > 0 ? Math.max(0, Math.min(100, (value / total) * 100)) : 0; }
function initials(name) { return (name || "?").split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase(); }
function timeGreeting() { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; }

function SetupChecklistBackground({ firstName }) {
  return <div className="setup-checklist-preview-bg">
    <section className="setup-preview-hero"><div className="setup-preview-kicker"><i/>YOUR PAY, MORE PURPOSEFUL</div><div className="setup-preview-greeting"><h1>Good Afternoon, {firstName}!</h1><p>Saturday, December 25th, 2025</p></div><div className="setup-preview-notice"><div><b>◉ Notification</b><span>View ›</span></div><p>Lorem Ipsum is simply dummy text of the printing and typesetting industry.</p></div><div className="setup-preview-actions"><button>Export</button><button>＋ Create Wallet</button></div></section>
    <section className="setup-preview-metrics"><article><small>SALARY ACCOUNT BALANCE</small><b>₦850,000</b><span>Direct deposit via Access Bank PLC</span></article><article><small>Split Allocation</small><b>₦612,500</b><span>72% of Salary</span></article><article><small>Total in Vaults</small><b>₦1,610,000</b><span>4 Target Pockets</span></article><article><small>Next Split Run</small><b>Nov 25, 2026</b><span>Fund Status · Unavailable</span></article></section>
    <section className="setup-preview-lower"><article><small>Salary Allocation &amp; Split Cash Flow</small><div className="setup-preview-bars"><i/><i/><i/><i/><i/></div></article><article><small>Salary Partition</small><div className="setup-preview-donut"/></article></section>
  </div>;
}

function SetupCompleteDashboardPreview({ firstName }) {
  const wallets = [
    { icon: "▰", name: "Dec Trip Fund", subtitle: "Vacation", amount: "₦220,000", color: "blue" },
    { icon: "◉", name: "Emergency Buffer", subtitle: "Emergency", amount: "₦220,000", color: "orange" },
    { icon: "▰", name: "Wallet Pocket", subtitle: "Investments", amount: "₦220,000", color: "purple" },
  ];
  const bars = [38, 0, 55, 15, 72, 18, 57, 33, 48];
  return <div className="setup-complete-viewport"><main className="setup-complete-canvas">
    <header className="setup-complete-nav"><a className="setup-complete-brand" href="/dashboard"><img src="/paysplit-mark.png" alt=""/><b>PaySplit</b></a><nav><a className="active" href="/dashboard">Dashboard</a><a href="/transactions">Transactions</a><a href="/destinations">Destination</a><a href="/rules">Split Rules</a></nav><div className="setup-complete-nav-actions"><button aria-label="Search"><Search/></button><button aria-label="Notifications"><Bell/></button><span><i/>Paul</span></div></header>
    <section className="setup-complete-hero"><div className="setup-complete-greeting"><h1>Good Afternoon, {firstName}!</h1><p>Saturday, December 25th, 2025</p></div><article className="setup-complete-notice"><div><b><Bell/> Notification</b><button>View <ChevronRight/></button></div><p>Split ₦47,500 to Emergency wallet account. Lorem ipsum is simply dummy text of the printing and typesetting industry.</p><span><i/><i/><i/></span></article><div className="setup-complete-hero-actions"><button>Export <ArrowDownToLine/></button><button>＋ Create Wallet</button></div></section>
    <section className="setup-complete-metrics"><article><small>Salary Account Balance</small><b>₦850,000</b><span>••••2245 Paul Clarke <i>View Account Details</i></span></article><article><small>Split Allocation <ChevronRight/></small><b>₦612,500</b><span>6 Split Rules <i>＋ 72% of Salary</i></span></article><article><small>Total in Wallets <ChevronRight/></small><b>₦1,610,000</b><span>Active wallets <i>4 Target Wallets</i></span></article><article><small>Expected Next Split Run <ChevronRight/></small><b>Nov 25, 2026</b><span>Fund Status: <i className="unavailable">Unavailable</i></span></article></section>
    <div className="setup-complete-main-grid"><section className="setup-complete-card setup-complete-cashflow"><header><b>Salary Allocation &amp; Split Cash Flow</b><button>• Wallets&nbsp; • Beneficiaries</button><select aria-label="Date range"><option>Dec 01 - Dec 30</option></select></header><div className="setup-complete-chart"><div className="setup-chart-ylabels"><span>₦45</span><span>₦35</span><span>₦25</span><span>₦15</span><span>₦5</span><span>-₦5</span></div><div className="setup-chart-plot"><div className="setup-chart-gridlines"><i/><i/><i/><i/><i/></div><div className="setup-chart-bars">{bars.map((height,index)=><span key={index} className={index%4===0?"blue":""} style={{height:`${height}%`}}/>)}</div><div className="setup-chart-tooltip"><b>December 05, 2025</b><span>+ ₦525,250&nbsp; <i>+2.5%</i></span><span>- ₦135,000&nbsp; <i>-2.0%</i></span></div></div></div><footer><span>Jun 25</span><span>Jul 25</span><span>Aug 25</span><span>Sep 25</span><span>Oct 25</span><span>Nov 25</span><span>Dec 25</span><span>Jan 25</span><span>Feb 25</span></footer></section>
      <section className="setup-complete-card setup-complete-partition"><header><div><b>Salary Partition</b><small>See how your money is divided</small></div><a href="/rules">See rules <ChevronRight/></a></header><div className="setup-partition-inner"><div className="setup-partition-donut"><div><small>Salary Remaining</small><b>₦237,500</b><i>28% Left</i></div></div><div className="setup-partition-legend"><span><i/><b>₦477,500<small>Wallets</small></b><ChevronRight/></span><span><i/><b>₦135,000<small>Beneficiaries</small></b><ChevronRight/></span></div></div></section></div>
    <div className="setup-complete-bottom-grid"><section className="setup-complete-card setup-complete-activity"><header><b>Recent Activity &amp; Splits</b><div><button>⌕ Search</button><button>All Transactions</button><button>Wallets</button><button>Beneficiaries</button></div></header><div className="setup-activity-table"><div className="setup-activity-head"><span>Description / Rules</span><span>Category</span><span>Date</span><span>Status</span><span>Amount</span></div>{[["Dec Trip Fund Wallet","Savings","Nov 21, 2025","Success","+₦50,000"],["Dec Trip Fund Wallet","Savings","Nov 29, 2025","Success","+₦50,000"]].map((row,i)=><div className="setup-activity-row" key={i}><i/><span>◉ &nbsp;{row[0]}</span><span>{row[1]}</span><span>{row[2]}</span><span className="success">{row[3]}</span><span>{row[4]}</span></div>)}</div><footer>Showing 5 of 7 activity entries <a>View Full Ledger <ChevronRight/></a></footer></section>
      <section className="setup-complete-card setup-complete-wallets"><header><b>Wallets</b><ChevronRight/></header>{wallets.map((wallet)=><article key={wallet.name}><i className={wallet.color}>{wallet.icon}</i><span><b>{wallet.name}</b><small>{wallet.subtitle}</small></span><strong>{wallet.amount}</strong></article>)}</section></div>
  </main></div>;
}

export default function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [summary, setSummary] = useState(null);
  const [beneficiaries, setBeneficiaries] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [unread, setUnread] = useState(0);
  const [error, setError] = useState(null);
  const [showNotifications, setShowNotifications] = useState(false);
  const [hideBalance, setHideBalance] = useState(false);
  const [incomeMajor, setIncomeMajor] = useState("");
  const [preview, setPreview] = useState(null);
  const [runMessage, setRunMessage] = useState(null);
  const [showSetupChecklist, setShowSetupChecklist] = useState(() => new URLSearchParams(window.location.search).get("setup-checklist") === "1");
  const showSetupDashboardPreview = import.meta.env.DEV && new URLSearchParams(window.location.search).get("setup-dashboard") === "1";
  const setupStepParam = new URLSearchParams(window.location.search).get("setup-step");
  const setupInitialStep = setupStepParam === "link-account" ? 1 : setupStepParam === "wallets" ? 2 : setupStepParam === "recipients" ? 3 : setupStepParam === "rules" ? 4 : 0;
  const chartRef = useRef(null);
  const chartInstance = useRef(null);

  const load = useCallback(async () => {
    setError(null);
    const previewParams = new URLSearchParams(window.location.search);
    if (import.meta.env.DEV && (previewParams.get("figmaPreview") === "1" || previewParams.get("setup-checklist") === "1" || previewParams.get("setup-dashboard") === "1")) {
      setSummary({ available_balance_minor: 85000000, pending_outgoing_minor: 0, currency: "NGN", wallets: [], next_split_date: "28th", kyc_status: "approved", kyc_tier: "tier1_verified", recent_transactions: [], salary: { amount_minor: 85000000, received_at: new Date().toISOString() }, total_allocated_minor: 161000000, allocation_breakdown: [{ destination_type: "wallet", label: "Savings Wallet", amount_minor: 61250000 }, { destination_type: "beneficiary", label: "Recipients", amount_minor: 99750000 }] });
      setBeneficiaries([]);
      setNotifications([{ id: "figma-preview-notice", title: "Salary split notification", body: "Split ₦47,500 to Emergency wallet account.", read_at: null, created_at: new Date().toISOString() }]);
      setUnread(1);
      return;
    }
    try {
      const [dash, bens, notes] = await Promise.all([opsApi.dashboard(), beneficiariesApi.list(), opsApi.notifications()]);
      setSummary(dash);
      setBeneficiaries(bens.items || []);
      setNotifications(notes.items || []);
      setUnread((notes.items || []).filter((n) => !n.read_at).length);
    } catch (err) { setError(err); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const breakdown = useMemo(() => summary?.allocation_breakdown || [], [summary]);
  const available = summary?.available_balance_minor || 0;
  const salaryAmount = summary?.salary?.amount_minor || 0;
  const allocated = summary?.total_allocated_minor || 0;
  const wallets = summary?.wallets || [];
  const walletAllocated = breakdown.filter((item) => item.destination_type === "wallet").reduce((sum, item) => sum + item.amount_minor, 0);
  const beneficiaryAllocated = breakdown.filter((item) => item.destination_type !== "wallet").reduce((sum, item) => sum + item.amount_minor, 0);
  const firstName = (user?.full_name || "there").split(/\s+/)[0];

  useEffect(() => {
    if (!chartRef.current || !summary) return;
    chartInstance.current?.destroy();
    const rows = breakdown.map((item) => ({ label: item.label, amount: item.amount_minor }));
    if (available > 0) rows.push({ label: "Spend account remainder", amount: available });
    if (!rows.length) rows.push({ label: "Unallocated", amount: 1 });
    chartInstance.current = new Chart(chartRef.current.getContext("2d"), {
      type: "doughnut",
      data: { labels: rows.map((item) => item.label), datasets: [{ data: rows.map((item) => item.amount), backgroundColor: rows.map((_, i) => COLORS[i % COLORS.length]), borderWidth: 4, borderColor: "#fff", hoverOffset: 5 }] },
      options: { responsive: true, maintainAspectRatio: false, cutout: "76%", plugins: { legend: { display: false }, tooltip: { callbacks: { label: (ctx) => ` ${formatMoney(ctx.parsed, summary.currency)} · ${percent(ctx.parsed, salaryAmount).toFixed(1)}%` } } } },
    });
    return () => chartInstance.current?.destroy();
  }, [breakdown, available, salaryAmount, summary]);

  async function onSimulateAndPreview(event) {
    event.preventDefault(); setError(null); setRunMessage(null);
    try {
      const created = await incomeApi.simulate({ amount_minor: toMinor(incomeMajor) });
      const plan = await rulesApi.preview({ income_amount_minor: created.amount_minor });
      setPreview({ ...plan, income_event_id: created.id });
    } catch (err) { setError(err); }
  }
  async function onRunNow() {
    setError(null);
    try {
      const created = await executionsApi.create({ income_event_id: preview.income_event_id, expected_total_allocated_minor: preview.total_allocated_minor, expected_remaining_minor: preview.remaining_minor }, `web-${Date.now()}`);
      setRunMessage(`Split finished: ${created.status} — allocated ${formatMoney(created.total_allocated_minor)}.`);
      setPreview(null); await load();
    } catch (err) { setError(err); }
  }
  function closeSetupChecklist() {
    setShowSetupChecklist(false);
    navigate(import.meta.env.DEV ? "/dashboard?setup-dashboard=1" : "/dashboard", { replace: true });
  }
  function exportTransactions() {
    const rows = [["Description", "Date", "Type", "Amount", "Status"], ...(summary?.recent_transactions || []).map((t) => [t.description || t.type, t.created_at, t.type, (t.amount_minor / 100).toFixed(2), t.status])];
    const csv = rows.map((row) => row.map((cell) => `"${String(cell ?? "").replaceAll('"', '""')}"`).join(",")).join("\n");
    const link = document.createElement("a"); link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); link.download = "paysplit-activity.csv"; link.click(); URL.revokeObjectURL(link.href);
  }
  if (!summary && !error) return <Loading />;

  const latestNotification = notifications[0];
  const latestTransaction = summary?.recent_transactions?.[0];
  const dateLabel = showSetupChecklist ? "Saturday, December 25th, 2025" : new Intl.DateTimeFormat("en-NG", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date());
  const greeting = showSetupChecklist ? "Good afternoon" : timeGreeting();
  if (showSetupDashboardPreview) return <SetupCompleteDashboardPreview firstName={firstName === "there" ? "Paul" : firstName}/>;

  return (
    <>
    {showSetupChecklist ? <header className="setup-dashboard-nav"><Link className="setup-nav-brand" to="/dashboard"><img src="/paysplit-mark.png" alt=""/>Paysplit</Link><nav aria-label="Main navigation"><Link className="active" to="/dashboard">Dashboard</Link><Link to="/transactions">Transactions</Link><Link to="/wallets">My Wallet</Link><Link to="/rules">Split Rules</Link></nav><div className="setup-nav-actions"><button type="button" aria-label="Notifications"><Bell/></button><button type="button" aria-label="Search"><Search/></button><span>{initials(user?.full_name || "Paul")}</span></div></header> : null}
    {showSetupChecklist && import.meta.env.DEV ? <SetupChecklistBackground firstName={firstName}/> : <div className="ps-dashboard">
      <section className="ps-dashboard-hero">
        <div className="ps-dash-glow" aria-hidden="true" />
        <div className="ps-hero-topline"><span className="ps-live-dot" /> YOUR PAY, MORE PURPOSEFUL <button className="ps-hero-bell" type="button" onClick={() => setShowNotifications((v) => !v)} aria-label="Show notifications"><Bell />{unread > 0 ? <i>{unread}</i> : null}</button></div>
        <div className="ps-hero-layout">
          <div className="ps-hero-copy"><h1>{greeting}, {firstName}!</h1><p>{dateLabel}</p></div>
          <div className="ps-hero-notification">
            <div className="ps-notice-heading"><span><Bell /> Notification</span><button type="button" onClick={() => setShowNotifications((v) => !v)}>View <ChevronRight /></button></div>
            <p>{latestNotification?.body || (latestTransaction ? `${latestTransaction.description || "A transaction"} · ${formatMoney(latestTransaction.amount_minor, latestTransaction.currency)}.` : "Your money updates and salary split notifications will appear here.")}</p>
            <div className="ps-notice-dots"><i className="selected" /><i /><i /></div>
          </div>
          <div className="ps-hero-actions"><button type="button" className="ps-outline-action" onClick={exportTransactions}><ArrowDownToLine /> Export</button><button type="button" className="ps-main-action" onClick={() => navigate("/wallets")}><Plus /> Create wallet</button></div>
        </div>
        {showNotifications ? <div className="ps-notice-popover"><div className="ps-notice-popover-title"><b>Notifications</b><span>{unread} unread</span></div>{notifications.length ? notifications.slice(0, 4).map((n) => <div className="ps-notice-row" key={n.id}><span className="ps-notice-icon"><Bell /></span><span><b>{n.title}</b><small>{n.body || "PaySplit account update"}</small></span></div>) : <p className="ps-notice-empty">You’re all caught up.</p>}</div> : null}
      </section>

      <ErrorBox error={error} />
      {runMessage ? <p className="ps-success-note"><CheckCircle2 />{runMessage}</p> : null}

      <div className="ps-dash-top-grid">
        <section className="ps-account-card">
          <div className="ps-account-top"><div><span className="ps-card-kicker">SALARY ACCOUNT BALANCE</span><p className="ps-account-value">{hideBalance ? "••••••" : showSetupChecklist ? "₦850,000" : formatMoney(available, summary?.currency || "NGN")}<button type="button" aria-label={hideBalance ? "Show balance" : "Hide balance"} onClick={() => setHideBalance((v) => !v)}>{hideBalance ? <Eye /> : <EyeOff />}</button></p></div><button className="ps-account-more" type="button" aria-label="Account menu">···</button></div>
          <div className="ps-account-bottom"><span className="ps-card-account-mark">▰</span><span>{summary?.salary ? `Last salary · ${formatDateTime(summary.salary.received_at)}` : "Salary account not linked"}</span><Link to="/verify-identity">Account details <ChevronRight /></Link></div>
          <div className="ps-account-footer"><span className="ps-card-chip" /> PERSONAL ACCOUNT <span className="ps-card-owner">{user?.full_name || "PaySplit member"}</span></div>
        </section>

        <section className="ps-partition-card">
          <div className="ps-card-heading"><div><h2>Salary Partition</h2><p>See how your money is divided</p></div><Link to="/rules">See rules <ChevronRight /></Link></div>
          <div className="ps-partition-body"><div className="ps-partition-chart"><canvas ref={chartRef} aria-label="Salary partition chart" /><div className="ps-chart-center"><small>Spend account<br />remainder</small><b>{formatMoney(available, summary?.currency || "NGN")}</b></div></div><div className="ps-partition-legend"><div><i className="ps-legend-blue"/><span>Wallets</span><b>{formatMoney(walletAllocated, summary?.currency || "NGN")}</b></div><div><i className="ps-legend-dark"/><span>Beneficiaries</span><b>{formatMoney(beneficiaryAllocated, summary?.currency || "NGN")}</b></div></div></div>
        </section>
      </div>

      <Link to="/verify-identity" className="ps-onboarding"><span className="ps-onboarding-icon"><BadgeCheck /></span><span className="ps-onboarding-copy"><b>Complete Onboarding</b><small>Verify your account to unlock splitting and get a dedicated account number.</small></span><ChevronRight /></Link>

      <div className="ps-dash-lower-grid">
        <section className="ps-section-card ps-wallets-section"><div className="ps-card-heading"><div><h2>My Wallets</h2><p>Money set aside for what matters</p></div><Link to="/wallets">See all <ChevronRight /></Link></div>
          {wallets.length ? <div className="ps-wallet-grid">{wallets.slice(0, 4).map((wallet) => <Link to="/wallets" className="ps-wallet-tile" key={wallet.wallet_id}><span className="ps-wallet-icon"><Wallet /></span><span className="ps-wallet-copy"><b>{wallet.name}</b><small>Personal wallet</small></span><strong>{formatMoney(wallet.balance_minor, wallet.currency)}</strong><span className="ps-wallet-progress"><i style={{ width: `${wallet.balance_minor > 0 ? Math.min(100, 32 + percent(wallet.balance_minor, Math.max(1, available))) : 0}%` }} /></span></Link>)}</div> : <div className="ps-wallet-empty"><span className="ps-wallet-icon"><Wallet /></span><span><b>No wallets yet</b><small>Create a wallet for savings, bills or a personal goal.</small></span><Link to="/wallets" className="ps-add-wallet"><Plus /> Create wallet</Link></div>}
        </section>
        <section className="ps-section-card ps-transactions-section"><div className="ps-card-heading"><div><h2>Recent Activity</h2><p>Your latest money movements</p></div><Link to="/transactions">View all <ChevronRight /></Link></div>
          {summary?.recent_transactions?.length ? <div className="ps-activity-list">{summary.recent_transactions.slice(0, 4).map((t) => <div className="ps-activity-row" key={t.id}><span className={`ps-activity-icon ${t.status === "success" ? "is-success" : t.status === "failed" ? "is-failed" : "is-pending"}`}>{t.type?.toLowerCase().includes("income") || t.type?.toLowerCase().includes("salary") ? <ArrowDownLeft /> : <ArrowUpRight />}</span><span className="ps-activity-copy"><b>{t.description || t.type}</b><small>{formatDateTime(t.created_at)}</small></span><span className="ps-activity-amount">{formatMoney(t.amount_minor, t.currency)}<StatusBadge status={t.status} /></span></div>)}</div> : <div className="ps-no-activity"><Clock3 /><b>No activity yet</b><small>When your salary is split, every movement will show up here.</small></div>}
        </section>
      </div>

      <section className="ps-cashflow-card"><div className="ps-card-heading"><div><h2>Salary Allocation &amp; Split Cash Flow</h2><p>A simple view of your latest split</p></div><span className="ps-cashflow-range">This month <ChevronRight /></span></div>
        {breakdown.length ? <div className="ps-flow-list">{breakdown.slice(0, 5).map((item, i) => <div className="ps-flow-row" key={`${item.destination_id}-${item.label}`}><span className="ps-flow-dot" style={{ background: COLORS[i % COLORS.length] }} /><span>{item.label}</span><div className="ps-flow-track"><i style={{ width: `${percent(item.amount_minor, salaryAmount || allocated)}%`, background: COLORS[i % COLORS.length] }} /></div><b>{formatMoney(item.amount_minor, summary?.currency || "NGN")}</b></div>)}</div> : <div className="ps-flow-empty"><div className="ps-flow-illustration"><span /><span /><span /></div><p>Once you add a split rule, your salary cash flow will appear here.</p><Link to="/rules">Set up split rules <ChevronRight /></Link></div>}
      </section>

      <section className="ps-run-card"><div><h2>Preview a salary split</h2><p>Sandbox only — no real money moves. Review the allocation before confirming.</p></div><form onSubmit={onSimulateAndPreview}><Field label="Income amount (₦)"><input className="input" type="number" min="0.01" step="0.01" required value={incomeMajor} onChange={(e) => setIncomeMajor(e.target.value)} /></Field><button className="ps-main-action"><Send /> Record &amp; preview</button></form>{preview ? <div className="ps-preview-content"><AllocationDonut allocations={preview.allocations} remainingMinor={preview.remaining_minor} totalMinor={preview.income_amount_minor} /><table className="mt-5 w-full text-sm"><tbody>{preview.allocations.map((a) => <tr key={a.rule_id} className="border-b border-neutral-100"><td className="py-2">{a.label}</td><td className="py-2 text-right tabular-nums">{formatMoney(a.amount_minor)}</td></tr>)}<tr className="font-semibold"><td className="py-2">Remaining in available balance</td><td className="py-2 text-right tabular-nums">{formatMoney(preview.remaining_minor)}</td></tr></tbody></table><button type="button" className="btn-accent mt-4" onClick={onRunNow}>Confirm run</button></div> : null}</section>
    </div>}
    {showSetupChecklist ? <SetupChecklistModal onClose={closeSetupChecklist} referencePreview={import.meta.env.DEV} initialStep={import.meta.env.DEV ? setupInitialStep : 0}/> : null}
    </>
  );
}
