import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Bell, ChevronRight, Search } from "lucide-react";
import BrandLogo from "../components/BrandLogo";
import { ErrorBox, Loading, StatusBadge } from "../components/common";
import { useAuth } from "../context/AuthContext";
import { beneficiariesApi, rulesApi } from "../services/api";
import { formatDateTime, formatMoney } from "../utils/format";

function ruleValue(rule) {
  if (!rule) return "—";
  return rule.allocation_type === "percentage"
    ? `${(Number(rule.percentage_basis_points || 0) / 100).toLocaleString("en-NG", { maximumFractionDigits: 2 })}%`
    : formatMoney(rule.fixed_amount_minor || 0);
}

export default function BeneficiaryDetailPage() {
  const { beneficiaryId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [summary, setSummary] = useState(null);
  const [rules, setRules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [beneficiarySummary, ruleResponse] = await Promise.all([
        beneficiariesApi.summary(beneficiaryId), rulesApi.list(),
      ]);
      setSummary(beneficiarySummary);
      setRules((ruleResponse.items || []).filter((rule) => rule.destination_type === "beneficiary" && rule.destination_id === beneficiaryId));
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [beneficiaryId]);

  useEffect(() => { load(); }, [load]);

  const beneficiary = summary?.beneficiary;
  const activeRules = rules.filter((rule) => rule.is_active);
  const displayedRules = activeRules.length ? activeRules : rules;
  const allocations = useMemo(() => (summary?.allocations || []).filter((row) => {
    const matchesStatus = statusFilter === "All" || row.status === statusFilter.toLowerCase();
    const matchesSearch = `${row.reference} ${row.rule_name} ${row.pay_cycle_key || ""} ${beneficiary?.display_name || ""}`.toLowerCase().includes(search.toLowerCase());
    return matchesStatus && matchesSearch;
  }), [summary, search, statusFilter, beneficiary]);

  const currency = summary?.allocations?.[0]?.currency || "NGN";

  if (loading) return <div className="beneficiary-detail-page"><Loading message="Loading beneficiary details…"/></div>;
  if (!beneficiary) return <div className="beneficiary-detail-page"><ErrorBox error={error}/><Link className="beneficiary-back-link" to="/destinations"><ArrowLeft size={16}/> Back to Destinations</Link></div>;

  return <div className="beneficiary-detail-page">
    <header className="rules-reference-nav">
      <Link to="/dashboard" className="rules-reference-brand" aria-label="PaySplit dashboard"><BrandLogo size="compact" tone="dark"/><span>PaySplit</span></Link>
      <nav aria-label="Main navigation"><Link to="/dashboard">Dashboard</Link><Link to="/transactions">Transactions</Link><Link className="active" to="/destinations">Destination</Link><Link to="/rules">Split Rules</Link></nav>
      <div className="rules-reference-tools"><button type="button" aria-label="Search transfer history" onClick={() => document.querySelector(".beneficiary-history-search input")?.focus()}><Search size={15}/></button><button type="button" aria-label="Notifications" onClick={() => navigate("/settings")}><Bell size={15}/></button><Link to="/settings" className="rules-reference-user"><span>{(user?.full_name || user?.email || "A").slice(0,1).toUpperCase()}</span>{(user?.full_name || "Account").split(" ")[0]}</Link></div>
    </header>

    <div className="beneficiary-detail-heading">
      <div><h1>Destinations</h1><nav aria-label="Breadcrumb"><Link to="/dashboard">Dashboard</Link><span>/</span><Link to="/destinations">Destinations</Link><span>/</span><b>{beneficiary.display_name}</b></nav></div>
    </div>
    <ErrorBox error={error}/>

    <section className="beneficiary-detail-shell">
      <header className="beneficiary-detail-titlebar"><Link className="beneficiary-back-link" to="/destinations"><ArrowLeft size={15}/><span>{beneficiary.display_name}</span></Link><StatusBadge status={beneficiary.status}/></header>
      <div className="beneficiary-detail-grid">
        <aside className="beneficiary-info-column">
          <section className="beneficiary-total-card"><div className="beneficiary-card-title">Total allocated <ChevronRight size={14}/></div><strong>{formatMoney(summary.total_allocated_minor || 0, currency)}</strong><small>Cumulative successful salary splits</small></section>

          <section className="beneficiary-linked-card"><h2>Linked Rule{displayedRules.length === 1 ? "" : "s"}</h2>
            {displayedRules.length ? <div className="beneficiary-linked-list">{displayedRules.map((rule) => <article className="beneficiary-linked-rule" key={rule.id}><span className="beneficiary-rule-name">{rule.name}</span><span className="beneficiary-rule-label">Allocation method &amp; value</span><strong>{ruleValue(rule)}</strong><span className="beneficiary-rule-updated">Last modified: {formatDateTime(rule.updated_at || rule.created_at)}</span></article>)}</div> : <div className="beneficiary-no-rule"><span>No split rule is linked to this recipient.</span><Link to="/rules">Create a rule <ChevronRight size={13}/></Link></div>}
            <Link className="beneficiary-reconfigure-button" to="/rules">Reconfigure Rule</Link>
          </section>

          <section className="beneficiary-account-card">
            <div className="beneficiary-account-number"><span>Account Number</span><strong>{beneficiary.masked_destination || "Protected"}</strong></div>
            <dl><div><dt>Account Name</dt><dd>{beneficiary.display_name}</dd></div><div><dt>Bank Name</dt><dd>{beneficiary.bank_name || "Not provided"}</dd></div><div><dt>Category</dt><dd>{beneficiary.category || (beneficiary.beneficiary_type === "business" ? "Business" : "Personal")}</dd></div><div><dt>Narration</dt><dd>{beneficiary.narration || "No note added"}</dd></div></dl>
            <p className="beneficiary-privacy-note">Account numbers are masked to protect your payout details.</p>
          </section>
        </aside>

        <section className="beneficiary-history-card">
          <header className="beneficiary-history-header"><h2>Transfer History</h2><div className="beneficiary-history-tools"><label className="beneficiary-history-search"><Search size={14}/><input aria-label="Search transfer history" placeholder="Search" value={search} onChange={(event) => setSearch(event.target.value)}/></label><div className="beneficiary-history-filters" role="group" aria-label="Filter transfer status">{["All", "Success", "Pending", "Failed"].map((status) => <button key={status} type="button" className={statusFilter === status ? "is-active" : ""} onClick={() => setStatusFilter(status)}>{status}</button>)}</div></div></header>
          {allocations.length ? <div className="beneficiary-history-scroll"><table className="beneficiary-history-table"><thead><tr><th className="beneficiary-check-cell"><input type="checkbox" aria-label="Select all transfers"/></th><th>Reference</th><th>Destination</th><th>Category</th><th>Date</th><th>Status</th><th className="beneficiary-amount-cell">Amount</th><th/></tr></thead><tbody>{allocations.map((row) => <tr key={row.id}><td className="beneficiary-check-cell"><input type="checkbox" aria-label={`Select transfer ${row.reference}`}/></td><td className="beneficiary-reference">{row.reference}</td><td><span className="beneficiary-transfer-icon">↗</span>Transfer to {beneficiary.display_name}</td><td><span className="beneficiary-history-category">{row.rule_name}</span></td><td>{formatDateTime(row.created_at)}</td><td><StatusBadge status={row.status}/></td><td className="beneficiary-amount-cell">−{formatMoney(row.amount_minor, row.currency || currency)}</td><td><ChevronRight size={13}/></td></tr>)}</tbody></table></div> : <div className="beneficiary-history-empty">{summary.allocations?.length ? "No transfers match this search or status." : "No transfers have been recorded for this beneficiary yet."}</div>}
          <footer className="beneficiary-history-footer"><span>Showing {allocations.length} of {summary.allocations?.length || 0} transfer entries</span><Link to="/transactions">View all transactions <ChevronRight size={13}/></Link></footer>
        </section>
      </div>
    </section>
  </div>;
}
