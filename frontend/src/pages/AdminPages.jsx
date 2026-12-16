import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowLeftRight, BarChart3, CalendarDays, CreditCard, LayoutDashboard, LogOut, MapPin, PieChart, RefreshCw, Search, Settings, ShieldCheck, Users, Wallet } from "lucide-react";

import { StatusBadge, Loading } from "../components/common";
import BrandLogo from "../components/BrandLogo";
import { useAuth } from "../context/AuthContext";
import { adminApi, authApi } from "../services/api";
import { formatDateTime, formatMoney } from "../utils/format";

export function AdminGuard({ children }) {
  const { user, loading } = useAuth();
  const [access, setAccess] = useState("checking");

  useEffect(() => {
    let active = true;
    if (loading) return () => { active = false; };
    if (!user) {
      setAccess("denied");
      return () => { active = false; };
    }
    setAccess("checking");
    adminApi.me()
      .then(() => { if (active) setAccess("granted"); })
      .catch(() => { if (active) setAccess("denied"); });
    return () => { active = false; };
  }, [user, loading]);

  if (loading || access === "checking") return <Loading message="Checking administrator access…" />;
  if (!user || access !== "granted") return <Navigate to="/admin/login" replace state={{ denied: true }} />;
  return children;
}

export function AdminLoginPage() {
  const { login, logout, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user) return;
    let active = true;
    adminApi.me().then(() => {
      if (active) navigate("/admin", { replace: true });
    }).catch(() => {});
    return () => { active = false; };
  }, [user, navigate]);

  async function handleSubmit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await login(email.trim(), password);
      await adminApi.me();
      navigate("/admin", { replace: true });
    } catch {
      await logout().catch(() => {});
      setError("Sign-in failed or this verified account is not enabled for admin access.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="admin-login-page">
      <section className="admin-login-card" aria-labelledby="admin-login-title">
        <header className="admin-login-brand"><BrandLogo tone="dark" size="compact" /></header>
        <div className="admin-login-content">
          <div className="admin-login-mark"><ShieldCheck size={22} aria-hidden="true" /></div>
          <p className="admin-eyebrow">PAYSplit ADMIN CONSOLE</p>
          <h1 id="admin-login-title">Welcome back!</h1>
          <p className="admin-login-intro">Sign in with an administrator-enabled PaySplit account.</p>
          {location.state?.denied ? <p className="admin-login-notice" role="status">Administrator access is required to open this area.</p> : null}
          {location.state?.notice ? <p className="admin-success" role="status">{location.state.notice}</p> : null}
          <form onSubmit={handleSubmit} className="admin-login-form">
            <label htmlFor="admin-email">Email</label>
            <input id="admin-email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Enter your email" />
            <label htmlFor="admin-password">Password</label>
            <input id="admin-password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" />
            {error ? <p className="admin-error" role="alert">{error}</p> : null}
            <button type="submit" disabled={busy}>{busy ? "Signing in…" : "Confirm"}</button>
          </form>
          <Link className="admin-return-link" to="/">Return to PaySplit</Link>
        </div>
        <footer>PaySplit Admin · Protected access</footer>
      </section>
    </main>
  );
}

function AdminHeader() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  async function signOut() {
    await logout();
    navigate("/admin/login", { replace: true });
  }
  return (
    <header className="admin-topbar">
      <Link to="/admin" className="admin-brand" aria-label="PaySplit admin overview"><BrandLogo tone="dark" size="compact" /></Link>
      <nav className="admin-nav" aria-label="Administrator navigation">
        <NavLink to="/admin" end><LayoutDashboard size={16} />Dashboard</NavLink>
        <NavLink to="/admin/users"><Users size={16} />Users</NavLink>
        <NavLink to="/admin/transactions"><ArrowLeftRight size={16} />Transactions</NavLink>
        <NavLink to="/admin/destinations"><MapPin size={16} />Destinations</NavLink>
        <NavLink to="/admin/wallets"><Wallet size={16} />Wallets</NavLink>
        <NavLink to="/admin/split-rules"><PieChart size={16} />Split Rules</NavLink>
        <NavLink to="/admin/analytics"><BarChart3 size={16} />Analytics</NavLink>
        <NavLink to="/admin/settings"><Settings size={16} />Settings</NavLink>
      </nav>
      <div className="admin-topbar-user"><span className="admin-avatar">{(user?.full_name || "A").slice(0, 1).toUpperCase()}</span><span>{user?.full_name || "Admin"}</span><button type="button" onClick={signOut} aria-label="Sign out"><LogOut size={16} /></button></div>
    </header>
  );
}

export function AdminLayout() {
  return <div className="admin-app"><AdminHeader /><main className="admin-main"><Outlet /></main><footer className="admin-footer">PaySplit Admin Console · Access and data views are audited</footer></div>;
}

function AdminPageHeading({ title, subtitle, action }) {
  return <div className="admin-page-heading"><div><p className="admin-eyebrow">ADMIN CONSOLE</p><h1>{title}</h1><p>{subtitle}</p></div>{action}</div>;
}

function MetricCard({ label, value, note, icon: Icon }) {
  return <article className="admin-metric-card"><div className="admin-metric-heading"><span>{label}</span><span className="admin-metric-icon"><Icon size={17} /></span></div><strong>{value}</strong><small>{note}</small></article>;
}

export function AdminOverviewPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  async function load() {
    setRefreshing(true); setError("");
    try { setData(await adminApi.overview()); }
    catch { setError("Could not load the admin overview. Check your session and try again."); }
    finally { setRefreshing(false); }
  }
  useEffect(() => { load(); }, []);
  const metrics = data?.metrics;
  return (
    <>
      <AdminPageHeading title="Overview" subtitle="Monitor user onboarding, identity review, and recorded allocation activity." action={<button className="admin-secondary-button" onClick={load} disabled={refreshing}><RefreshCw size={15} className={refreshing ? "admin-spin" : ""} />Refresh</button>} />
      {error ? <p className="admin-error admin-page-error" role="alert">{error}</p> : null}
      {!data && !error ? <Loading message="Loading administrator overview…" /> : null}
      {metrics ? <>
        <section className="admin-metrics-grid" aria-label="Admin metrics">
          <MetricCard label="Total users" value={metrics.total_users.toLocaleString()} note={`${metrics.active_users.toLocaleString()} active accounts`} icon={Users} />
          <MetricCard label="KYC approved" value={metrics.kyc_approved_users.toLocaleString()} note="Latest approved verification status" icon={ShieldCheck} />
          <MetricCard label="KYC in review" value={metrics.kyc_in_review_users.toLocaleString()} note="Pending or in-review status" icon={RefreshCw} />
          <MetricCard label="Successful allocations" value={formatMoney(metrics.successful_allocation_minor, metrics.currency)} note={`${metrics.successful_allocations.toLocaleString()} completed NGN allocations`} icon={LayoutDashboard} />
        </section>
        <section className="admin-data-grid">
          <article className="admin-panel">
            <div className="admin-panel-heading"><div><h2>Recent users</h2><p>Minimal account and verification status</p></div><Link to="/admin/users">Manage users <span aria-hidden="true">→</span></Link></div>
            <UserTable users={data.recent_users} compact />
          </article>
          <article className="admin-panel">
            <div className="admin-panel-heading"><div><h2>Recent allocation activity</h2><p>Most recent transaction records</p></div></div>
            <ActivityTable rows={data.recent_activity} compact />
          </article>
        </section>
        <p className="admin-data-note">Amounts are recorded allocation activity, not a claim that salary deposits or production payouts occurred. KYC outcomes are provider-webhook authoritative.</p>
      </> : null}
    </>
  );
}

function UserTable({ users = [], compact = false, onPaySalary, payoutEnabled = false, workingUserId = null }) {
  if (!users.length) return <div className="admin-empty">No user records match this view.</div>;
  return <div className={`admin-table-wrap${compact ? " is-compact" : ""}`}><table className="admin-table"><thead><tr>
    <th>User</th>{compact ? <><th>Joined</th><th>Identity</th><th>Account</th></> : <><th>Country</th><th>Date joined</th><th>KYC verification</th><th>Latest income</th><th>Total allocated</th><th>Account</th><th>Action</th></>}
  </tr></thead><tbody>{users.map((user) => <tr key={user.id}>
    <td><Link className="admin-user-link" to={`/admin/users/${user.id}`}><strong>{user.full_name}</strong><small>{user.email}</small></Link></td>
    {compact ? <><td>{formatDateTime(user.joined_at)}</td><td><StatusBadge status={user.kyc_status} /></td><td><StatusBadge status={user.account_status} /></td></> : <>
      <td>{user.country_code || "—"}</td><td>{formatDateTime(user.joined_at)}</td><td><StatusBadge status={user.kyc_status} /></td>
      <td>{user.latest_income ? <><strong>{formatMoney(user.latest_income.amount_minor, user.latest_income.currency)}</strong><small>{user.latest_income.is_simulated ? "Simulated record" : "Recorded income"}</small></> : "—"}</td>
      <td>{formatMoney(user.total_allocated_minor || 0, "NGN")}</td><td><StatusBadge status={user.account_status} /></td>
      <td><div className="admin-row-actions"><Link className="admin-view-link" to={`/admin/users/${user.id}`}>View profile</Link><button type="button" className="admin-pay-button" disabled={!payoutEnabled || user.account_status !== "active" || !user.latest_income || user.latest_income.already_executed || workingUserId === user.id} title={!payoutEnabled ? "Sandbox salary execution is disabled by the backend." : user.latest_income?.already_executed ? "This pay cycle has already been executed." : undefined} onClick={() => onPaySalary?.(user)}>{workingUserId === user.id ? "Working…" : user.latest_income?.already_executed ? "Executed" : "Pay salary"}</button></div></td>
    </>}
  </tr>)}</tbody></table></div>;
}

function ActivityTable({ rows = [], compact = false }) {
  if (!rows.length) return <div className="admin-empty">No allocation activity recorded yet.</div>;
  return <div className={`admin-table-wrap${compact ? " is-compact" : ""}`}><table className="admin-table"><thead><tr><th>User</th><th>Activity</th><th>Amount</th><th>Status</th></tr></thead><tbody>{rows.map((row) => <tr key={row.id}><td><strong>{row.user_name}</strong><small>{formatDateTime(row.created_at)}</small></td><td>{row.type.replaceAll("_", " ")}</td><td>{formatMoney(row.amount_minor, row.currency)}</td><td><StatusBadge status={row.status} /></td></tr>)}</tbody></table></div>;
}

export function AdminUsersPage() {
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [verification, setVerification] = useState("all");
  const [offset, setOffset] = useState(0);
  const [result, setResult] = useState(null);
  const [metrics, setMetrics] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [payingUser, setPayingUser] = useState(null);
  const [payPreview, setPayPreview] = useState(null);
  const [payResult, setPayResult] = useState(null);
  const [payError, setPayError] = useState("");
  const [payPreviewLoading, setPayPreviewLoading] = useState(false);
  const [payWorking, setPayWorking] = useState(false);
  const [confirmationText, setConfirmationText] = useState("");
  const idempotencyKey = useRef(null);
  useEffect(() => { adminApi.overview().then((value) => setMetrics(value.metrics)).catch(() => {}); }, []);
  useEffect(() => {
    let active = true;
    setLoading(true); setError("");
    adminApi.users({ search, verification: verification === "all" ? "" : verification, limit: 10, offset })
      .then((value) => { if (active) setResult(value); })
      .catch(() => { if (active) setError("Could not load user records."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [search, verification, offset]);
  const totalPages = Math.max(1, Math.ceil((result?.total || 0) / 10));
  const page = Math.floor(offset / 10) + 1;
  function changeVerification(value) { setVerification(value); setOffset(0); }
  async function startPaySalary(user) {
    setPayingUser(user); setPayPreview(null); setPayResult(null); setPayError(""); setConfirmationText("");
    setPayPreviewLoading(true); idempotencyKey.current = crypto.randomUUID();
    try { setPayPreview(await adminApi.salaryPreview(user.id, user.latest_income.id)); }
    catch (err) { setPayError(err.message || "Could not prepare the sandbox execution preview."); }
    finally { setPayPreviewLoading(false); }
  }
  async function confirmPaySalary(event) {
    event.preventDefault();
    if (!payingUser || !payPreview || confirmationText.trim().toUpperCase() !== "PAY SALARY") return;
    setPayWorking(true); setPayError("");
    try {
      const response = await adminApi.paySalary(payingUser.id, {
        income_event_id: payPreview.income_event_id,
        expected_total_allocated_minor: payPreview.total_allocated_minor,
        expected_remaining_minor: payPreview.remaining_minor,
        confirmation: "PAY SALARY",
      }, idempotencyKey.current);
      setPayResult(response);
      const updated = await adminApi.users({ search, verification: verification === "all" ? "" : verification, limit: 10, offset });
      setResult(updated);
      adminApi.overview().then((value) => setMetrics(value.metrics)).catch(() => {});
    } catch (err) { setPayError(err.message || "Sandbox execution failed. Review the status before retrying."); }
    finally { setPayWorking(false); }
  }
  function closePayDialog() {
    if (payWorking) return;
    setPayingUser(null); setPayPreview(null); setPayResult(null); setPayError(""); idempotencyKey.current = null;
  }
  return <>
    <AdminPageHeading title="Users" subtitle="Browse account and financial activity. Salary actions execute the latest split plan in HePaid sandbox only." />
    <section className="admin-metrics-grid admin-user-metrics" aria-label="User verification summary">
      <MetricCard label="Total users" value={(metrics?.total_users ?? "—").toLocaleString?.() ?? "—"} note="Accounts registered" icon={Users} />
      <MetricCard label="Verified users" value={(metrics?.kyc_approved_users ?? "—").toLocaleString?.() ?? "—"} note="Latest KYC status approved" icon={ShieldCheck} />
      <MetricCard label="Pending verification" value={(metrics?.kyc_in_review_users ?? "—").toLocaleString?.() ?? "—"} note="Pending or in review" icon={RefreshCw} />
      <MetricCard label="Active accounts" value={(metrics?.active_users ?? "—").toLocaleString?.() ?? "—"} note="Not suspended or closed" icon={CreditCard} />
    </section>
    <article className="admin-panel admin-users-panel">
      <div className="admin-panel-heading admin-users-heading"><div><h2>All users</h2><p>{result ? `${result.total.toLocaleString()} matching records` : "Search the account directory"}</p></div>
        <div className="admin-filter-pills" role="group" aria-label="Filter users by verification"><button className={verification === "all" ? "selected" : ""} onClick={() => changeVerification("all")}>All</button><button className={verification === "verified" ? "selected" : ""} onClick={() => changeVerification("verified")}>Verified</button><button className={verification === "unverified" ? "selected" : ""} onClick={() => changeVerification("unverified")}>Unverified</button></div>
      </div>
      {result?.sandbox_payouts_enabled ? <p className="admin-sandbox-banner"><ShieldCheck size={15} />HePaid sandbox enabled. This action runs the employee’s existing split plan; it is not a direct salary deposit.</p> : <p className="admin-sandbox-banner is-disabled"><ShieldCheck size={15} />Salary execution is disabled. The backend must explicitly enable the HePaid sandbox flow.</p>}
      <form className="admin-search-form" onSubmit={(event) => { event.preventDefault(); setOffset(0); setSearch(searchInput.trim()); }}><label htmlFor="admin-user-search"><Search size={17} /><span className="sr-only">Search users</span></label><input id="admin-user-search" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Search by name or email" /><button type="submit">Search</button></form>
      {error ? <p className="admin-error admin-page-error" role="alert">{error}</p> : null}
      {loading ? <Loading message="Loading users…" /> : <UserTable users={result?.items || []} payoutEnabled={!!result?.sandbox_payouts_enabled} onPaySalary={startPaySalary} workingUserId={payPreviewLoading && payingUser ? payingUser.id : null} />}
      <div className="admin-pagination"><span>{result?.total ? `Showing ${offset + 1}–${Math.min(offset + 10, result.total)} of ${result.total.toLocaleString()} records` : "No user records"}</span><div><button type="button" disabled={page <= 1 || loading} onClick={() => setOffset(Math.max(0, offset - 10))} aria-label="Previous page">‹</button><b>{page}</b><span>of {totalPages}</span><button type="button" disabled={page >= totalPages || loading} onClick={() => setOffset(offset + 10)} aria-label="Next page">›</button></div></div>
    </article>
    <p className="admin-data-note">Income figures may be simulated. “Total allocated” reflects successful records, not confirmed production payouts. Admin execution is gated to a recognized HePaid test host, audited, KYC/limit checked, and duplicate-cycle protected.</p>
    {payingUser ? <div className="admin-modal-backdrop" role="presentation"><section className="admin-pay-modal" role="dialog" aria-modal="true" aria-labelledby="admin-pay-title">
      <button type="button" className="admin-modal-close" onClick={closePayDialog} disabled={payWorking} aria-label="Close dialog">×</button>
      <p className="admin-eyebrow">HEPAID SANDBOX</p><h2 id="admin-pay-title">Pay salary · {payingUser.full_name}</h2>
      <p className="admin-modal-intro">This runs the latest recorded income event through the user’s current split rules. It does not send a direct salary deposit.</p>
      {payPreviewLoading ? <Loading message="Preparing split preview…" /> : null}
      {payError ? <p className="admin-error admin-page-error" role="alert">{payError}</p> : null}
      {payPreview ? <>
        <div className="admin-pay-summary"><div><span>Pay cycle</span><strong>{payPreview.pay_cycle_key}</strong></div><div><span>Recorded income</span><strong>{formatMoney(payPreview.income_amount_minor, payPreview.currency)}{payPreview.is_simulated ? " · simulated" : ""}</strong></div><div><span>Split total</span><strong>{formatMoney(payPreview.total_allocated_minor, payPreview.currency)}</strong></div><div><span>Remaining</span><strong>{formatMoney(payPreview.remaining_minor, payPreview.currency)}</strong></div></div>
        <div className="admin-pay-allocations"><h3>Planned allocations</h3>{payPreview.allocations.map((allocation, index) => <div key={`${allocation.label}-${index}`}><span><strong>{allocation.label}</strong><small>{allocation.destination_label} · {allocation.destination_type === "beneficiary" ? "HePaid test transfer" : "Internal wallet allocation"}</small></span><b>{formatMoney(allocation.amount_minor, payPreview.currency)}</b></div>)}</div>
        {payPreview.beneficiary_transfer_minor ? <p className="admin-sandbox-warning">Beneficiary transfers will be submitted to the HePaid test endpoint. No production provider is permitted by this admin action.</p> : <p className="admin-sandbox-warning">This plan contains only internal wallet allocations and will not create an external bank transfer.</p>}
        {!payResult ? <form className="admin-confirm-pay" onSubmit={confirmPaySalary}><label htmlFor="pay-confirmation">Type <strong>PAY SALARY</strong> to confirm the sandbox execution</label><input id="pay-confirmation" value={confirmationText} onChange={(event) => setConfirmationText(event.target.value)} autoComplete="off" /><div><button type="button" className="admin-secondary-button" onClick={closePayDialog} disabled={payWorking}>Cancel</button><button type="submit" disabled={payWorking || confirmationText.trim().toUpperCase() !== "PAY SALARY"}>{payWorking ? "Submitting…" : "Confirm sandbox execution"}</button></div></form> : <div className="admin-pay-result" role="status"><strong>Execution {payResult.status}</strong><span>Cycle {payResult.pay_cycle_key} · {formatMoney(payResult.total_allocated_minor, payResult.currency)} allocated · sandbox</span><button type="button" className="admin-secondary-button" onClick={closePayDialog}>Done</button></div>}
      </> : null}
      {!payPreviewLoading && !payPreview && !payError ? <p className="admin-info-empty">No preview is available. Close this window and refresh the user list.</p> : null}
    </section></div> : null}
  </>;
}

const DETAIL_TABS = [
  { id: "transactions", label: "Transactions" },
  { id: "splits", label: "Split" },
  { id: "wallets", label: "Wallets" },
  { id: "beneficiaries", label: "Beneficiary" },
  { id: "verification", label: "Profile & Verification" },
];

function ordinal(value) {
  const number = Number(value);
  const suffix = number % 100 >= 11 && number % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" }[number % 10] || "th");
  return `${number}${suffix}`;
}

export function AdminUserDetailPage() {
  const { userId } = useParams();
  const [profile, setProfile] = useState(null);
  const [profileError, setProfileError] = useState("");
  const [tab, setTab] = useState("transactions");
  const [tabData, setTabData] = useState(null);
  const [tabError, setTabError] = useState("");
  const [loading, setLoading] = useState(true);
  const [offset, setOffset] = useState(0);
  const [activitySearchInput, setActivitySearchInput] = useState("");
  const [activitySearch, setActivitySearch] = useState("");
  useEffect(() => {
    let active = true;
    setLoading(true); setProfileError("");
    adminApi.userDetail(userId).then((value) => { if (active) setProfile(value); })
      .catch(() => { if (active) setProfileError("Could not load this user profile."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [userId]);
  useEffect(() => {
    if (tab === "verification") { setTabData(profile?.verification || null); return; }
    let active = true;
    setTabError(""); setTabData(null);
    const methods = {
      transactions: () => adminApi.userTransactions(userId, { search: activitySearch, limit: 10, offset }),
      splits: () => adminApi.userSplits(userId),
      wallets: () => adminApi.userWallets(userId),
      beneficiaries: () => adminApi.userBeneficiaries(userId),
    };
    methods[tab]().then((value) => { if (active) setTabData(value); })
      .catch(() => { if (active) setTabError("Could not load this section."); });
    return () => { active = false; };
  }, [userId, tab, offset, profile, activitySearch]);
  function selectTab(value) { setTab(value); setOffset(0); }
  const latestIncome = profile?.financial_summary?.latest_income_minor;
  const txnPage = tabData?.limit ? Math.floor((tabData.offset || 0) / tabData.limit) + 1 : 1;
  const txnPages = tabData?.limit ? Math.max(1, Math.ceil(tabData.total / tabData.limit)) : 1;

  if (loading) return <Loading message="Loading user profile…" />;
  if (profileError || !profile) return <><AdminPageHeading title="User profile" subtitle="The requested account could not be loaded." /><p className="admin-error admin-page-error" role="alert">{profileError || "User record not found."}</p><Link className="admin-secondary-button" to="/admin/users"><ArrowLeft size={15} />Back to users</Link></>;
  return <>
    <div className="admin-breadcrumb"><Link to="/admin">Dashboard</Link><span>/</span><Link to="/admin/users">Manage Users</Link><span>/</span><span>{profile.full_name}</span></div>
    <div className="admin-profile-banner"><div className="admin-profile-avatar">{profile.full_name.slice(0, 1).toUpperCase()}</div><div className="admin-profile-identity"><div><h1>{profile.full_name}</h1><StatusBadge status={profile.kyc_status} /></div><p>{profile.email}<span>Country: {profile.country_code || "—"}</span><span>Joined: {formatDateTime(profile.joined_at)}</span></p></div><Link className="admin-back-link" to="/admin/users"><ArrowLeft size={15} />Back to users</Link></div>
    <section className="admin-profile-stats" aria-label="User account summary">
      <MetricCard label="Active wallets" value={(profile.counts.wallets || 0).toLocaleString()} note={latestIncome != null ? `Latest income ${formatMoney(latestIncome, profile.financial_summary.latest_income_currency)}${profile.financial_summary.latest_income_is_simulated ? " · simulated" : ""}` : "No income event recorded"} icon={Wallet} />
      <MetricCard label="Saved beneficiaries" value={(profile.counts.beneficiaries || 0).toLocaleString()} note="Payout identifiers remain masked" icon={CreditCard} />
      <MetricCard label="Active split rules" value={(profile.counts.active_split_rules || 0).toLocaleString()} note="Current allocation rules" icon={LayoutDashboard} />
      <MetricCard label="Pay day" value={`${ordinal(profile.pay_day)} of month`} note="Configured account setting" icon={CalendarDays} />
    </section>
    <nav className="admin-detail-tabs" aria-label="User detail sections">{DETAIL_TABS.map((item) => <button type="button" key={item.id} className={tab === item.id ? "active" : ""} onClick={() => selectTab(item.id)}>{item.label}</button>)}</nav>
    <article className="admin-panel admin-detail-panel"><div className="admin-panel-heading"><div><h2>{tab === "verification" ? "Profile & Verification" : tab === "splits" ? "All Split Rules" : tab === "wallets" ? "Wallets" : tab === "beneficiaries" ? "All Beneficiaries" : "Financial Activity"}</h2><p>{tab === "beneficiaries" ? "Payout account identifiers are masked in this view." : tab === "verification" ? "Salary account numbers are masked; identity-document values are excluded." : "Read-only view of recorded account activity."}</p></div>
      {tab === "transactions" ? <form className="admin-detail-toolbar" onSubmit={(event) => { event.preventDefault(); setOffset(0); setActivitySearch(activitySearchInput.trim()); }}><label htmlFor="admin-activity-search"><Search size={15} /><span className="sr-only">Search financial activity</span></label><input id="admin-activity-search" value={activitySearchInput} onChange={(event) => setActivitySearchInput(event.target.value)} placeholder="Search activity" /><button type="submit">Search</button></form> : null}
    </div>
    {tabError ? <p className="admin-error admin-page-error" role="alert">{tabError}</p> : null}
    {!tabData && !tabError ? <Loading message="Loading account records…" /> : null}
    {tab === "transactions" && tabData ? <>
      {tabData.items.length ? <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Reference</th><th>Activity</th><th>Category</th><th>Date</th><th>Status</th><th>Amount</th></tr></thead><tbody>{tabData.items.map((row) => <tr key={row.id}><td><strong>{row.id.slice(0, 17).toUpperCase()}</strong></td><td>{row.description || row.type.replaceAll("_", " ")}</td><td>{row.type.replaceAll("_", " ")}</td><td>{formatDateTime(row.created_at)}</td><td><StatusBadge status={row.status} /></td><td>{formatMoney(row.amount_minor, row.currency)}</td></tr>)}</tbody></table></div> : <div className="admin-empty">No financial activity recorded for this user.</div>}
      <div className="admin-pagination"><span>{tabData.total ? `Showing ${tabData.offset + 1}–${Math.min(tabData.offset + tabData.limit, tabData.total)} of ${tabData.total.toLocaleString()} entries` : "No activity entries"}</span><div><button type="button" disabled={txnPage <= 1} onClick={() => setOffset(Math.max(0, offset - 10))} aria-label="Previous activity page">‹</button><b>{txnPage}</b><span>of {txnPages}</span><button type="button" disabled={txnPage >= txnPages} onClick={() => setOffset(offset + 10)} aria-label="Next activity page">›</button></div></div>
    </> : null}
    {tab === "splits" && tabData ? tabData.items.length ? <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Rule name</th><th>Destination</th><th>Method</th><th>Date created</th><th>Status</th></tr></thead><tbody>{tabData.items.map((row) => <tr key={row.id}><td><strong>{row.name}</strong></td><td>{row.destination_label} <small>{row.destination_type}</small></td><td>{row.allocation_type === "fixed" ? formatMoney(row.fixed_amount_minor) : `${(row.percentage_basis_points / 100).toFixed(2)}%`}</td><td>{formatDateTime(row.created_at)}</td><td><StatusBadge status={row.is_active ? "active" : "inactive"} /></td></tr>)}</tbody></table></div> : <div className="admin-empty">No split rules saved.</div> : null}
    {tab === "wallets" && tabData ? tabData.items.length ? <div className="admin-wallet-grid">{tabData.items.map((wallet) => <div className="admin-wallet-card" key={wallet.id}><div className="admin-wallet-icon"><Wallet size={18} /></div><div><strong>{wallet.name}</strong><small>{wallet.status} · {wallet.currency}</small></div><b>{formatMoney(wallet.balance_minor, wallet.currency)}</b><small>Posted ledger balance</small></div>)}</div> : <div className="admin-empty">No wallets saved.</div> : null}
    {tab === "beneficiaries" && tabData ? tabData.items.length ? <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Recipient / entity</th><th>Provider</th><th>Masked destination</th><th>Category</th><th>Next split</th><th>Status</th></tr></thead><tbody>{tabData.items.map((row) => <tr key={row.id}><td><strong>{row.display_name}</strong></td><td>{row.provider}</td><td>{row.masked_destination || "••••"}</td><td>{row.beneficiary_type}</td><td>{ordinal(profile.pay_day)} of month</td><td><StatusBadge status={row.status} /></td></tr>)}</tbody></table></div> : <div className="admin-empty">No beneficiaries saved.</div> : null}
    {tab === "verification" && tabData ? <div className="admin-profile-verification-grid">
      <aside className="admin-profile-info-column">
        <section className="admin-profile-info-card"><h3>Account Details</h3>
          {profile.account_details.accounts.length ? profile.account_details.accounts.map((account, index) => <div className="admin-account-detail" key={`${account.masked_account_number}-${index}`}>
            <div className="admin-info-pair"><span>Account Number</span><strong>{account.masked_account_number}</strong></div>
            <div className="admin-info-pair"><span>Account Name</span><strong>{account.account_name}</strong></div>
            <div className="admin-info-pair"><span>Bank Name</span><strong>{account.bank_name}</strong></div>
            <div className="admin-info-pair"><span>Provider status</span><StatusBadge status={profile.account_details.status} /></div>
          </div>) : <p className="admin-info-empty">No salary account is available for this user.</p>}
        </section>
        <section className="admin-profile-info-card"><h3>Other Details</h3>
          <div className="admin-info-pair"><span>Latest recorded income</span><strong>{profile.financial_summary.latest_income_minor != null ? formatMoney(profile.financial_summary.latest_income_minor, profile.financial_summary.latest_income_currency) : "—"}</strong></div>
          {profile.financial_summary.latest_income_received_at ? <div className="admin-info-pair"><span>Income date</span><strong>{formatDateTime(profile.financial_summary.latest_income_received_at)}{profile.financial_summary.latest_income_is_simulated ? " · Simulated" : ""}</strong></div> : null}
          <div className="admin-info-pair"><span>Phone number</span><strong>Not on file</strong></div>
          <div className="admin-info-pair"><span>Government ID</span><strong>Not shown</strong></div>
        </section>
      </aside>
      <section className="admin-profile-info-card admin-kyc-checklist"><h3>KYC Verification Checklist</h3>
        <div className="admin-checklist-row"><div><strong>Identity verification</strong><small>{tabData.provider ? `Provider: ${tabData.provider}` : "Provider verification has not started"}</small></div><StatusBadge status={tabData.status || "not_started"} /></div>
        <div className="admin-checklist-row"><div><strong>Email verification</strong><small>{profile.email_verified_at ? `Verified ${formatDateTime(profile.email_verified_at)}` : "Email address is not verified"}</small></div><StatusBadge status={profile.email_verified_at ? "approved" : "pending"} /></div>
        <div className="admin-checklist-row"><div><strong>Submitted</strong><small>{formatDateTime(tabData.submitted_at)}</small></div><span>{tabData.submitted_at ? "Recorded" : "—"}</span></div>
        <div className="admin-checklist-row"><div><strong>Verification outcome</strong><small>{formatDateTime(tabData.verified_at)}</small></div><StatusBadge status={tabData.status || "not_started"} /></div>
        <p className="admin-privacy-note">Only normalized verification status is stored in PaySplit. Provider checklist artifacts and identity-document values are not displayed here.</p>
      </section>
    </div> : null}
    </article>
    <p className="admin-data-note">This user detail is visible only in the server-authorized admin console. Payout account values are masked; identity-document numbers and raw KYC payloads are never included.</p>
  </>;
}

export function AdminSettingsPage() {
  const { user, refreshUser, logout } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ full_name: "", country_code: "NG", timezone: "Africa/Lagos", pay_day: 1 });
  const [passwordForm, setPasswordForm] = useState({ current_password: "", new_password: "", confirm_password: "" });
  const [profileError, setProfileError] = useState("");
  const [profileNotice, setProfileNotice] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [profileSaving, setProfileSaving] = useState(false);
  const [passwordSaving, setPasswordSaving] = useState(false);
  useEffect(() => {
    if (user) setForm({
      full_name: user.full_name || "",
      country_code: user.country_code || "NG",
      timezone: user.timezone || "Africa/Lagos",
      pay_day: user.pay_day || 1,
    });
  }, [user]);
  async function saveProfile(event) {
    event.preventDefault(); setProfileError(""); setProfileNotice(""); setProfileSaving(true);
    try {
      await authApi.updateMe({ ...form, pay_day: Number(form.pay_day) });
      await refreshUser(); setProfileNotice("Profile updated.");
    } catch (err) { setProfileError(err.message || "Could not update profile."); }
    finally { setProfileSaving(false); }
  }
  async function changePassword(event) {
    event.preventDefault(); setPasswordError("");
    if (passwordForm.new_password !== passwordForm.confirm_password) {
      setPasswordError("The new password entries do not match."); return;
    }
    if (passwordForm.new_password.length < 8) {
      setPasswordError("Use at least 8 characters for the new password."); return;
    }
    setPasswordSaving(true);
    try {
      await authApi.changePassword({ current_password: passwordForm.current_password, new_password: passwordForm.new_password });
      setPasswordForm({ current_password: "", new_password: "", confirm_password: "" });
      await logout().catch(() => {});
      navigate("/admin/login", { replace: true, state: { notice: "Password updated. Sign in again with your new password." } });
    } catch (err) { setPasswordError(err.message || "Could not change password."); }
    finally { setPasswordSaving(false); }
  }
  async function signOut() { await logout().catch(() => {}); navigate("/admin/login", { replace: true }); }
  return <>
    <div className="admin-breadcrumb"><Link to="/admin">Dashboard</Link><span>/</span><span>Settings</span></div>
    <AdminPageHeading title="Settings" subtitle="Manage your administrator account and security." />
    <div className="admin-settings-page-grid">
      <aside className="admin-panel admin-settings-account-card"><div className="admin-settings-avatar">{(user?.full_name || "A").slice(0, 1).toUpperCase()}</div><div className="admin-settings-account-name"><strong>{user?.full_name || "Administrator"}</strong><small>Administrator</small></div><div className="admin-settings-account-meta"><span>Account ID</span><strong>{user?.email || "—"}</strong><span>Created</span><strong>{formatDateTime(user?.created_at)}</strong></div><button type="button" className="admin-settings-signout" onClick={signOut}><LogOut size={15} />Sign out</button></aside>
      <div className="admin-settings-forms">
        <section className="admin-panel admin-settings-form-panel"><h2>Personal details</h2>
          {profileError ? <p className="admin-error" role="alert">{profileError}</p> : null}{profileNotice ? <p className="admin-success" role="status">{profileNotice}</p> : null}
          <form onSubmit={saveProfile} className="admin-settings-form-grid">
            <label>Full name<input required maxLength={120} value={form.full_name} onChange={(event) => setForm({ ...form, full_name: event.target.value })} autoComplete="name" /></label>
            <label>Email address<input value={user?.email || ""} readOnly aria-readonly="true" /><small>Email changes require a separate verified-email flow.</small></label>
            <label>Country code<input maxLength={2} value={form.country_code} onChange={(event) => setForm({ ...form, country_code: event.target.value.toUpperCase() })} /></label>
            <label>Time zone<input required maxLength={64} value={form.timezone} onChange={(event) => setForm({ ...form, timezone: event.target.value })} /></label>
            <label>Pay day of month<input type="number" min="1" max="28" required value={form.pay_day} onChange={(event) => setForm({ ...form, pay_day: event.target.value })} /></label>
            <label>Phone number<input value="Not on file" readOnly aria-readonly="true" /></label>
            <div className="admin-settings-form-actions"><button type="submit" className="admin-primary-button" disabled={profileSaving}>{profileSaving ? "Saving…" : "Save changes"}</button></div>
          </form>
        </section>
        <section className="admin-panel admin-settings-form-panel"><h2>Security</h2><div className="admin-password-caption"><strong>Password</strong><small>Choose a unique password of at least 8 characters.</small></div>
          {passwordError ? <p className="admin-error" role="alert">{passwordError}</p> : null}
          <form onSubmit={changePassword} className="admin-password-form">
            <label>Current password<input type="password" autoComplete="current-password" required value={passwordForm.current_password} onChange={(event) => setPasswordForm({ ...passwordForm, current_password: event.target.value })} /></label>
            <div className="admin-settings-form-grid"><label>New password<input type="password" autoComplete="new-password" minLength={8} maxLength={128} required value={passwordForm.new_password} onChange={(event) => setPasswordForm({ ...passwordForm, new_password: event.target.value })} /></label><label>Confirm new password<input type="password" autoComplete="new-password" minLength={8} maxLength={128} required value={passwordForm.confirm_password} onChange={(event) => setPasswordForm({ ...passwordForm, confirm_password: event.target.value })} /></label></div>
            <button type="submit" className="admin-secondary-button" disabled={passwordSaving}>{passwordSaving ? "Updating…" : "Change password"}</button>
          </form>
          <p className="admin-data-note">Changing your password revokes all sessions. You’ll sign in again when the update succeeds.</p>
        </section>
      </div>
    </div>
  </>;
}
