import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Bell, ChevronRight, Download, RotateCw, Search, X } from "lucide-react";
import BrandLogo from "../components/BrandLogo";
import { ErrorBox, Loading, StatusBadge } from "../components/common";
import { useAuth } from "../context/AuthContext";
import { beneficiariesApi, rulesApi } from "../services/api";
import { formatDateTime, formatMoney } from "../utils/format";

const PAGE_SIZE = 10;

function ruleValue(rule) {
  if (!rule) return "—";
  return rule.allocation_type === "percentage"
    ? `${(Number(rule.percentage_basis_points || 0) / 100).toLocaleString("en-NG", { maximumFractionDigits: 2 })}%`
    : formatMoney(rule.fixed_amount_minor || 0);
}

function csvCell(value) {
  return `"${String(value ?? "").replaceAll('"', '""')}"`;
}

function downloadCsv(rows, currency) {
  const columns = ["Reference", "Split rule", "Status", "Amount", "Currency", "Pay cycle", "Date"];
  const lines = [columns, ...rows.map((row) => [
    row.reference, row.rule_name, row.status, (Number(row.amount_minor || 0) / 100).toFixed(2),
    row.currency || currency, row.pay_cycle_key || "", formatDateTime(row.created_at),
  ])].map((line) => line.map(csvCell).join(","));
  const blob = new Blob([`\uFEFF${lines.join("\r\n")}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "beneficiary-transfer-history.csv";
  anchor.click();
  URL.revokeObjectURL(url);
}

export default function BeneficiaryDetailPage() {
  const { beneficiaryId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [summary, setSummary] = useState(null);
  const [rules, setRules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [rulesLoading, setRulesLoading] = useState(true);
  const [error, setError] = useState(null);
  const [rulesError, setRulesError] = useState(null);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [page, setPage] = useState(0);
  const [selectedRows, setSelectedRows] = useState({});
  const [openTransfer, setOpenTransfer] = useState(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setPage(0);
      setDebouncedSearch(search.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => { setPage(0); }, [statusFilter]);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await beneficiariesApi.summary(beneficiaryId, {
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE,
        status: statusFilter === "All" ? "" : statusFilter.toLowerCase(),
        search: debouncedSearch,
      });
      setSummary(result);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [beneficiaryId, page, statusFilter, debouncedSearch]);

  useEffect(() => { void loadSummary(); }, [loadSummary]);

  useEffect(() => {
    let active = true;
    setRulesLoading(true);
    setRulesError(null);
    rulesApi.list().then((response) => {
      if (active) setRules((response.items || []).filter((rule) => rule.destination_type === "beneficiary" && rule.destination_id === beneficiaryId));
    }).catch((err) => {
      if (active) {
        setRules([]);
        setRulesError(err);
      }
    }).finally(() => { if (active) setRulesLoading(false); });
    return () => { active = false; };
  }, [beneficiaryId]);

  useEffect(() => {
    if (!openTransfer) return undefined;
    const onKeyDown = (event) => { if (event.key === "Escape") setOpenTransfer(null); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [openTransfer]);

  const beneficiary = summary?.beneficiary;
  const allocations = summary?.allocations || [];
  const activeRules = rules.filter((rule) => rule.is_active);
  const displayedRules = activeRules.length ? activeRules : rules;
  const selectedCount = Object.keys(selectedRows).length;
  const currency = allocations[0]?.currency || "NGN";
  const allocationsTotal = Number(summary?.allocations_total || 0);
  const pageCount = Math.max(1, Math.ceil(allocationsTotal / PAGE_SIZE));
  const pageStart = allocationsTotal ? page * PAGE_SIZE + 1 : 0;
  const pageEnd = Math.min(page * PAGE_SIZE + allocations.length, allocationsTotal);
  const allCurrentSelected = allocations.length > 0 && allocations.every((row) => Boolean(selectedRows[row.id]));

  function toggleRow(row, checked) {
    setSelectedRows((current) => {
      const next = { ...current };
      if (checked) next[row.id] = row;
      else delete next[row.id];
      return next;
    });
  }

  function toggleCurrentPage(checked) {
    setSelectedRows((current) => {
      const next = { ...current };
      allocations.forEach((row) => {
        if (checked) next[row.id] = row;
        else delete next[row.id];
      });
      return next;
    });
  }

  function exportSelected() {
    downloadCsv(Object.values(selectedRows), currency);
  }

  if (loading && !summary) return <div className="beneficiary-detail-page"><Loading message="Loading beneficiary details…"/></div>;
  if (!beneficiary) return <div className="beneficiary-detail-page"><ErrorBox error={error}/><button className="beneficiary-retry-button" type="button" onClick={() => void loadSummary()}><RotateCw size={14}/> Try again</button><Link className="beneficiary-back-link" to="/destinations"><ArrowLeft size={16}/> Back to Destinations</Link></div>;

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
            {rulesLoading ? <Loading message="Loading linked rules…"/> : rulesError ? <p className="beneficiary-inline-error" role="status">Linked rules couldn’t be loaded. The beneficiary and transfer history are still available.</p> : displayedRules.length ? <div className="beneficiary-linked-list">{displayedRules.map((rule) => <article className="beneficiary-linked-rule" key={rule.id}><span className="beneficiary-rule-name">{rule.name}</span><span className="beneficiary-rule-label">Allocation method &amp; value</span><strong>{ruleValue(rule)}</strong><span className="beneficiary-rule-updated">Last modified: {formatDateTime(rule.updated_at || rule.created_at)}</span></article>)}</div> : <div className="beneficiary-no-rule"><span>No split rule is linked to this recipient.</span><Link to="/rules">Create a rule <ChevronRight size={13}/></Link></div>}
            <Link className="beneficiary-reconfigure-button" to={`/rules?destinationId=${encodeURIComponent(beneficiaryId)}`}>Manage this beneficiary’s rules</Link>
          </section>

          <section className="beneficiary-account-card">
            <div className="beneficiary-account-number"><span>Account Number</span><strong>{beneficiary.masked_destination || "Protected"}</strong></div>
            <dl><div><dt>Account Name</dt><dd>{beneficiary.display_name}</dd></div><div><dt>Bank Name</dt><dd>{beneficiary.bank_name || "Not provided"}</dd></div><div><dt>Category</dt><dd>{beneficiary.category || (beneficiary.beneficiary_type === "business" ? "Business" : "Personal")}</dd></div><div><dt>Narration</dt><dd>{beneficiary.narration || "No note added"}</dd></div></dl>
            <p className="beneficiary-privacy-note">Account numbers are masked to protect your payout details.</p>
          </section>
        </aside>

        <section className="beneficiary-history-card">
          <header className="beneficiary-history-header"><h2>Transfer History</h2><div className="beneficiary-history-tools"><label className="beneficiary-history-search"><Search size={14}/><input aria-label="Search transfer history" placeholder="Search reference, rule or pay cycle" value={search} onChange={(event) => setSearch(event.target.value)}/></label><div className="beneficiary-history-filters" role="group" aria-label="Filter transfer status">{["All", "Success", "Pending", "Failed", "Reversed"].map((status) => <button key={status} type="button" aria-pressed={statusFilter === status} className={statusFilter === status ? "is-active" : ""} onClick={() => setStatusFilter(status)}>{status}</button>)}</div></div></header>
          {selectedCount ? <div className="beneficiary-selection-bar"><span>{selectedCount} selected</span><button type="button" onClick={exportSelected}><Download size={13}/>Export selected CSV</button><button type="button" onClick={() => setSelectedRows({})}>Clear selection</button></div> : null}
          {loading ? <Loading message="Updating transfer history…"/> : allocations.length ? <div className="beneficiary-history-scroll"><table className="beneficiary-history-table"><thead><tr><th className="beneficiary-check-cell"><input type="checkbox" aria-label="Select transfers on this page" checked={allCurrentSelected} onChange={(event) => toggleCurrentPage(event.target.checked)}/></th><th>Reference</th><th>Destination</th><th>Category</th><th>Date</th><th>Status</th><th className="beneficiary-amount-cell">Amount</th><th>Details</th></tr></thead><tbody>{allocations.map((row) => <tr key={row.id}><td className="beneficiary-check-cell"><input type="checkbox" aria-label={`Select transfer ${row.reference}`} checked={Boolean(selectedRows[row.id])} onChange={(event) => toggleRow(row, event.target.checked)}/></td><td className="beneficiary-reference">{row.reference}</td><td><span className="beneficiary-transfer-icon">↗</span>Transfer to {beneficiary.display_name}</td><td><span className="beneficiary-history-category">{beneficiary.category || (beneficiary.beneficiary_type === "business" ? "Business" : "Personal")}</span></td><td>{formatDateTime(row.created_at)}</td><td><StatusBadge status={row.status}/></td><td className="beneficiary-amount-cell">−{formatMoney(row.amount_minor, row.currency || currency)}</td><td><button type="button" className="beneficiary-history-detail-button" aria-label={`View transfer ${row.reference}`} title="View transfer details" onClick={() => setOpenTransfer(row)}><ChevronRight size={15}/></button></td></tr>)}</tbody></table></div> : <div className="beneficiary-history-empty">{debouncedSearch || statusFilter !== "All" ? "No transfers match this search or status." : "No transfers have been recorded for this beneficiary yet."}</div>}
          <footer className="beneficiary-history-footer"><span>Showing {pageStart}–{pageEnd} of {allocationsTotal} transfer entries</span><div className="beneficiary-pagination"><button type="button" disabled={page === 0 || loading} onClick={() => setPage((current) => Math.max(0, current - 1))}>Previous</button><span>Page {page + 1} of {pageCount}</span><button type="button" disabled={page + 1 >= pageCount || loading} onClick={() => setPage((current) => current + 1)}>Next</button></div><Link to="/transactions">View all transactions <ChevronRight size={13}/></Link></footer>
        </section>
      </div>
    </section>

    {openTransfer ? <div className="beneficiary-transfer-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpenTransfer(null); }}><section className="beneficiary-transfer-modal" role="dialog" aria-modal="true" aria-labelledby="beneficiary-transfer-title"><header><div><p>TRANSFER RECORD</p><h2 id="beneficiary-transfer-title">{openTransfer.reference}</h2></div><button type="button" aria-label="Close transfer details" onClick={() => setOpenTransfer(null)}><X size={17}/></button></header><dl><div><dt>Recipient</dt><dd>{beneficiary.display_name}</dd></div><div><dt>Amount</dt><dd>{formatMoney(openTransfer.amount_minor, openTransfer.currency || currency)}</dd></div><div><dt>Status</dt><dd><StatusBadge status={openTransfer.status}/></dd></div><div><dt>Split rule</dt><dd>{openTransfer.rule_name || "Split allocation"}</dd></div><div><dt>Pay cycle</dt><dd>{openTransfer.pay_cycle_key || "—"}</dd></div><div><dt>Recorded</dt><dd>{formatDateTime(openTransfer.created_at)}</dd></div></dl><p className="beneficiary-privacy-note">This record shows a split allocation; it does not reveal the full payout account number.</p><button type="button" className="beneficiary-modal-done" onClick={() => setOpenTransfer(null)}>Done</button></section></div> : null}
  </div>;
}
