import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowUpRight, ChevronRight, Pencil, RefreshCw, Search, Wallet as WalletIcon } from "lucide-react";
import { EmptyState, ErrorBox, Loading, StatusBadge } from "../components/common";
import { rulesApi, walletsApi } from "../services/api";
import { formatDateTime, formatMoney } from "../utils/format";

function ruleValue(rule, currency = "NGN") {
  if (!rule) return "—";
  return rule.allocation_type === "percentage"
    ? `${(Number(rule.percentage_basis_points || 0) / 100).toLocaleString()}%`
    : formatMoney(rule.fixed_amount_minor || 0, currency);
}

export default function WalletDetailPage() {
  const { walletId } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [rules, setRules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [editOpen, setEditOpen] = useState(false);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [summary, rulesResponse] = await Promise.all([walletsApi.summary(walletId), rulesApi.list()]);
      setData(summary);
      setName(summary.wallet.name || "");
      setRules((rulesResponse.items || []).filter((rule) => rule.destination_type === "wallet" && rule.destination_id === walletId));
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [walletId]);

  useEffect(() => { load(); }, [load]);

  const allocations = useMemo(() => (data?.allocations || []).filter((row) => {
    const matchesStatus = statusFilter === "All" || row.status === statusFilter.toLowerCase();
    const matchesSearch = `${row.reference} ${row.rule_name} ${row.pay_cycle_key}`.toLowerCase().includes(search.toLowerCase());
    return matchesStatus && matchesSearch;
  }), [data, search, statusFilter]);

  async function saveWallet(event) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await walletsApi.update(walletId, { name: name.trim() });
      setEditOpen(false);
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <div className="wallet-detail-page"><Loading message="Loading wallet details…"/></div>;
  if (!data) return <div className="wallet-detail-page"><ErrorBox error={error}/><Link className="wallet-back-link" to="/destinations"><ArrowLeft size={16}/> Back to Destinations</Link></div>;

  const wallet = data.wallet;
  const activeRules = rules.filter((rule) => rule.is_active);
  const latestAllocation = data.allocations?.[0];

  return <div className="wallet-detail-page">
    <div className="wallet-detail-topline"><div><p className="wallet-detail-eyebrow">DESTINATIONS</p><h1>Destinations</h1><div className="wallet-detail-crumbs"><Link to="/dashboard">Dashboard</Link><span>/</span><Link to="/destinations">Destinations</Link><span>/</span><b>{wallet.name}</b></div></div></div>
    <ErrorBox error={error}/>

    <section className="wallet-detail-titlebar">
      <Link className="wallet-back-link" to="/destinations" aria-label="Back to destinations"><ArrowLeft size={18}/><span>{wallet.name}</span></Link>
      <div className="wallet-detail-actions"><button type="button" className="wallet-edit-button" onClick={() => setEditOpen(true)}><Pencil size={14}/> Edit wallet</button><button type="button" className="wallet-refresh-button" onClick={load}><RefreshCw size={14}/> Refresh</button></div>
    </section>

    <section className="wallet-detail-metrics" aria-label="Wallet summary">
      <article className="wallet-metric"><span>Available balance</span><strong>{formatMoney(data.available_balance_minor, wallet.currency)}</strong><small>Current posted wallet balance</small></article>
      <article className="wallet-metric"><span>Total allocated</span><strong>{formatMoney(data.total_allocated_minor, wallet.currency)}</strong><small>Cumulative successful split allocations</small></article>
      <article className="wallet-metric"><span>Successful allocations</span><strong>{(data.allocations || []).filter((row) => row.status === "success").length}</strong><small>Recent allocation records shown below</small></article>
      <article className="wallet-metric wallet-metric-status"><span>Wallet status</span><strong><StatusBadge status={wallet.status}/></strong><small>Created {formatDateTime(wallet.created_at)}</small></article>
    </section>

    <section className="wallet-linked-rules">
      <div className="wallet-linked-head"><div><span className="wallet-linked-dot"/><h2>Linked split rules</h2></div><Link to="/rules">Manage rules <ChevronRight size={14}/></Link></div>
      {activeRules.length ? <div className="wallet-linked-body">{activeRules.map((rule) => <div className="wallet-rule-row" key={rule.id}><div><strong>{rule.name}</strong><small>{rule.allocation_type === "percentage" ? "Percentage allocation" : "Fixed allocation"}</small></div><b>{ruleValue(rule, wallet.currency)}</b></div>)}</div> : <div className="wallet-no-rules"><p>No active split rule is linked to this wallet.</p><Link to="/rules">Create or configure a rule <ChevronRight size={14}/></Link></div>}
      {activeRules.length ? <div className="wallet-rule-updated"><span>{latestAllocation ? `Last activity: ${formatDateTime(latestAllocation.created_at)}` : "No allocation activity yet"}</span><Link to="/rules">Reconfigure rule <ChevronRight size={14}/></Link></div> : null}
    </section>

    <section className="wallet-history-card">
      <header className="wallet-history-header"><div><h2>Wallet transaction history</h2><p>Split allocations posted to this wallet.</p></div><div className="wallet-history-tools"><label className="wallet-history-search"><Search size={15}/><input aria-label="Search wallet activity" placeholder="Search" value={search} onChange={(event) => setSearch(event.target.value)}/></label><div className="wallet-history-filters" role="group" aria-label="Allocation status">{["All", "Success", "Pending", "Failed"].map((value) => <button key={value} type="button" className={statusFilter === value ? "is-active" : ""} onClick={() => setStatusFilter(value)}>{value}</button>)}</div></div></header>
      {allocations.length === 0 ? <div className="wallet-history-empty"><EmptyState message={data.allocations?.length ? "No allocations match your filters." : "No split allocations have been recorded for this wallet yet."}/></div> : <div className="wallet-history-scroll"><table className="wallet-history-table"><thead><tr><th>Reference</th><th>Destination</th><th>Rule</th><th>Pay cycle</th><th>Date</th><th>Status</th><th className="wallet-amount">Amount</th><th/></tr></thead><tbody>{allocations.map((row) => <tr key={row.id}><td className="wallet-ref">{row.reference}</td><td><span className="wallet-history-icon"><WalletIcon size={14}/></span>{wallet.name}</td><td>{row.rule_name}</td><td>{row.pay_cycle_key || "—"}</td><td>{formatDateTime(row.created_at)}</td><td><StatusBadge status={row.status}/></td><td className="wallet-amount">{formatMoney(row.amount_minor, row.currency || wallet.currency)}</td><td><ArrowUpRight size={14}/></td></tr>)}</tbody></table></div>}
      <footer className="wallet-history-footer"><span>Showing {allocations.length} of {data.allocations?.length || 0} recent allocations</span><button type="button" onClick={() => navigate("/transactions")}>View all transactions <ChevronRight size={14}/></button></footer>
    </section>

    {editOpen ? <div className="wallet-edit-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditOpen(false); }}><form className="wallet-edit-modal" onSubmit={saveWallet}><header><div><p className="wallet-detail-eyebrow">WALLET SETTINGS</p><h2>Edit wallet</h2></div><button type="button" aria-label="Close edit wallet" onClick={() => setEditOpen(false)}>×</button></header><label htmlFor="wallet-edit-name">Wallet name</label><input id="wallet-edit-name" required maxLength={120} value={name} onChange={(event) => setName(event.target.value)}/><p>Currency: {wallet.currency}. Wallet currency can’t be changed after creation.</p><footer><button type="button" onClick={() => setEditOpen(false)}>Cancel</button><button type="submit" disabled={saving}>{saving ? "Saving…" : "Save changes"}</button></footer></form></div> : null}
  </div>;
}
