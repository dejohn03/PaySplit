import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowDownUp, Bell, ChevronRight, Pencil, Plus, Search, SlidersHorizontal, ToggleLeft, ToggleRight, X } from "lucide-react";
import BrandLogo from "../components/BrandLogo";
import { useAuth } from "../context/AuthContext";

import { EmptyState, ErrorBox, Loading, StatusBadge } from "../components/common";
import { beneficiariesApi, opsApi, rulesApi, walletsApi } from "../services/api";
import { formatDate, formatMoney, toMinor } from "../utils/format";

const emptyForm = { name: "", destination_type: "wallet", destination_id: "", allocation_type: "percentage", amount: "", priority: 1 };
const BAR_COLORS = ["#2d95f4", "#0b315f", "#368bca", "#05264f", "#18a65a", "#8663dc", "#f4a642"];

function displayRuleValue(rule) {
  return rule.allocation_type === "percentage"
    ? `${(Number(rule.percentage_basis_points || 0) / 100).toLocaleString("en-NG", { maximumFractionDigits: 2 })}%`
    : formatMoney(rule.fixed_amount_minor || 0);
}

export default function RulesPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const destinationId = searchParams.get("destinationId");
  const [rules, setRules] = useState([]);
  const [wallets, setWallets] = useState([]);
  const [beneficiaries, setBeneficiaries] = useState([]);
  const [summary, setSummary] = useState(null);
  const [preview, setPreview] = useState(null);
  const [previewIncome, setPreviewIncome] = useState("");
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const [ruleResponse, walletResponse, beneficiaryResponse, dashboard] = await Promise.all([
        rulesApi.list(), walletsApi.list(), beneficiariesApi.list(), opsApi.dashboard(),
      ]);
      const items = ruleResponse.items || [];
      setRules(items);
      setWallets(walletResponse.items || []);
      setBeneficiaries(beneficiaryResponse.items || []);
      setSummary(dashboard);
      if (dashboard.salary?.amount_minor) {
        setPreviewIncome((Number(dashboard.salary.amount_minor) / 100).toFixed(2));
        try { setPreview(await rulesApi.preview({ income_amount_minor: dashboard.salary.amount_minor })); }
        catch { setPreview(null); }
      } else {
        setPreview(null);
        setPreviewIncome("");
      }
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const destinations = form.destination_type === "wallet" ? wallets : beneficiaries;
  const destinationName = (rule) => {
    const list = rule.destination_type === "wallet" ? wallets : beneficiaries;
    const match = list.find((item) => item.id === rule.destination_id);
    return match?.name || match?.display_name || "Destination unavailable";
  };
  const allocatedByRule = useMemo(() => new Map((preview?.allocations || []).map((item) => [item.rule_id, item.amount_minor])), [preview]);
  const shownRules = useMemo(() => rules.filter((rule) => {
    const stateMatch = filter === "All" || (filter === "Active" ? rule.is_active : !rule.is_active);
    const destinationMatch = !destinationId || (rule.destination_type === "beneficiary" && rule.destination_id === destinationId);
    const textMatch = `${rule.name} ${destinationName(rule)}`.toLowerCase().includes(search.toLowerCase());
    return stateMatch && destinationMatch && textMatch;
  }), [rules, filter, search, wallets, beneficiaries, destinationId]);
  const activeCount = rules.filter((rule) => rule.is_active).length;
  const pieItems = (preview?.allocations || []).filter((item) => item.amount_minor > 0);
  const pieTotal = pieItems.reduce((total, item) => total + Number(item.amount_minor || 0), 0);
  const incomeMinor = preview?.income_amount_minor || summary?.salary?.amount_minor || 0;
  const remainingMinor = preview?.remaining_minor ?? Math.max(0, Number(incomeMinor) - pieTotal);

  function openCreate() { setEditing(null); setForm({ ...emptyForm, destination_id: "" }); setModalOpen(true); }
  function openEdit(rule) {
    setEditing(rule);
    setForm({ name: rule.name, destination_type: rule.destination_type, destination_id: rule.destination_id, allocation_type: rule.allocation_type, amount: rule.allocation_type === "percentage" ? String(Number(rule.percentage_basis_points || 0) / 100) : String(Number(rule.fixed_amount_minor || 0) / 100), priority: rule.priority });
    setModalOpen(true);
  }

  async function saveRule(event) {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const payload = { name: form.name.trim(), destination_type: form.destination_type, destination_id: form.destination_id || destinations[0]?.id, allocation_type: form.allocation_type, priority: Number(form.priority) };
      if (!payload.destination_id) throw new Error("Create a wallet or beneficiary before adding a rule.");
      if (form.allocation_type === "percentage") payload.percentage_basis_points = Math.round(Number(form.amount) * 100);
      else payload.fixed_amount_minor = toMinor(form.amount);
      if (editing) await rulesApi.update(editing.id, payload);
      else await rulesApi.create(payload);
      setModalOpen(false);
      await load();
    } catch (err) { setError(err); }
    finally { setSaving(false); }
  }

  async function toggle(rule) {
    setError(null);
    try { await rulesApi.update(rule.id, { is_active: !rule.is_active }); await load(); }
    catch (err) { setError(err); }
  }

  async function runPreview(event) {
    event.preventDefault();
    setError(null);
    try { setPreview(await rulesApi.preview({ income_amount_minor: toMinor(previewIncome) })); setPreviewModalOpen(false); }
    catch (err) { setError(err); }
  }

  if (busy && !summary) return <div className="rules-overview"><Loading message="Loading split rules…"/></div>;

  return <div className="rules-overview">
    <header className="rules-reference-nav">
      <Link to="/dashboard" className="rules-reference-brand" aria-label="PaySplit dashboard"><BrandLogo size="compact" tone="dark"/><span>PaySplit</span></Link>
      <nav aria-label="Main navigation"><Link to="/dashboard">Dashboard</Link><Link to="/transactions">Transactions</Link><Link to="/destinations">Destination</Link><Link className="active" to="/rules">Split Rules</Link></nav>
      <div className="rules-reference-tools"><button type="button" aria-label="Search rules" onClick={() => document.querySelector(".rules-search input")?.focus()}><Search size={15}/></button><button type="button" aria-label="Notifications" onClick={() => navigate("/settings")}><Bell size={15}/></button><Link to="/settings" className="rules-reference-user"><span>{(user?.full_name || user?.email || "A").slice(0,1).toUpperCase()}</span>{(user?.full_name || "Account").split(" ")[0]}</Link></div>
    </header>
    <div className="rules-page-heading"><div><p className="rules-eyebrow">YOUR MONEY</p><h1>Split Rules</h1><div className="rules-breadcrumb"><Link to="/dashboard">Dashboard</Link><span>/</span><b>Split Rules</b></div></div><button type="button" className="rules-add-button" onClick={openCreate}><Plus size={16}/>Add New Rule</button></div>
    {destinationId ? <p className="rules-destination-filter-note">Showing rules linked to this beneficiary. <Link to="/rules">Clear filter</Link></p> : null}
    <ErrorBox error={error}/>

    <section className="rules-summary-card">
      <div className="rules-summary-top"><div><span className="rules-mini-label">{summary?.salary ? "LATEST RECORDED INCOME" : "SALARY ALLOCATION PREVIEW"}</span><strong>{summary?.salary ? formatMoney(summary.salary.amount_minor, summary.currency) : "No income event yet"}</strong><small>{summary?.salary ? `Recorded ${formatDate(String(summary.salary.received_at || "").slice(0,10))}` : "Your rule distribution appears here after a salary event is recorded."}</small></div><div className="rules-summary-aside"><span>Allocated by active rules</span><b>{formatMoney(preview?.total_allocated_minor ?? summary?.total_allocated_minor ?? 0, summary?.currency)}</b></div><div className="rules-summary-aside rules-remaining"><span>Remaining after split</span><b>{formatMoney(remainingMinor, summary?.currency)}</b></div></div>
      {pieTotal > 0 ? <><div className="rules-allocation-bar" aria-label="Income allocation breakdown">{pieItems.map((item, index) => <span key={item.rule_id} title={`${item.label}: ${formatMoney(item.amount_minor, summary?.currency)}`} style={{ width: `${(Number(item.amount_minor) / Number(incomeMinor || pieTotal)) * 100}%`, background: BAR_COLORS[index % BAR_COLORS.length] }}/>)}</div><div className="rules-allocation-legend">{pieItems.map((item, index) => <span key={item.rule_id}><i style={{ background: BAR_COLORS[index % BAR_COLORS.length] }}/>{item.label}</span>)}{remainingMinor > 0 ? <span><i className="rules-remaining-swatch"/>Remaining</span> : null}</div></> : <div className="rules-no-allocation"><span>No allocation preview available.</span><button type="button" onClick={() => setPreviewModalOpen(true)}>Preview an income amount <ChevronRight size={14}/></button></div>}
      <footer className="rules-summary-footer"><span>{activeCount} active {activeCount === 1 ? "rule" : "rules"} · Rules run in priority order</span><button type="button" onClick={() => setPreviewModalOpen(true)}><SlidersHorizontal size={13}/> Preview another income</button></footer>
    </section>

    <section className="rules-table-card">
      <header className="rules-table-heading"><div><h2>All Salary Rules</h2><p>Rules are applied in priority order on each eligible income event.</p></div><div className="rules-table-tools"><label className="rules-search"><Search size={15}/><input aria-label="Search split rules" placeholder="Search rules" value={search} onChange={(event) => setSearch(event.target.value)}/></label><div className="rules-filter-tabs" role="group" aria-label="Filter rules">{["All", "Active", "Paused"].map((value) => <button key={value} type="button" className={filter === value || (filter === "Paused" && value === "Paused") ? (filter === value ? "active" : "") : ""} onClick={() => setFilter(value === "Paused" ? "Paused" : value)}>{value}</button>)}</div></div></header>
      {!rules.length ? <div className="rules-table-empty"><EmptyState message="No split rules yet. Add a rule to automatically allocate future income."/><button type="button" className="rules-add-button" onClick={openCreate}><Plus size={15}/>Add your first rule</button></div> : shownRules.length === 0 ? <div className="rules-table-empty"><EmptyState message="No rules match your search or filter."/></div> : <div className="rules-table-scroll"><table className="rules-table"><thead><tr><th>Rule name</th><th>Destination</th><th>Allocation method</th><th>Set on</th><th>Most recent amount</th><th>Status</th><th>Actions</th></tr></thead><tbody>{shownRules.map((rule) => <tr key={rule.id}><td><strong className="rules-name">{rule.name}</strong><small className="rules-priority">Priority {rule.priority}</small></td><td><span className={`rules-destination-icon ${rule.destination_type}`} aria-hidden="true">{rule.destination_type === "wallet" ? "W" : "↗"}</span>{destinationName(rule)}<small className="rules-destination-type">{rule.destination_type}</small></td><td><span className="rules-method-pill">{rule.allocation_type === "percentage" ? "Percentage" : "Fixed"}</span>{displayRuleValue(rule)}</td><td>{formatDate(String(rule.created_at || "").slice(0,10))}</td><td className="rules-table-amount">{allocatedByRule.has(rule.id) ? formatMoney(allocatedByRule.get(rule.id), summary?.currency) : "—"}</td><td><StatusBadge status={rule.is_active ? "active" : "inactive"}/></td><td><div className="rules-row-actions"><button type="button" aria-label={`Edit ${rule.name}`} title="Edit rule" onClick={() => openEdit(rule)}><Pencil size={14}/></button><button type="button" aria-label={rule.is_active ? `Pause ${rule.name}` : `Activate ${rule.name}`} title={rule.is_active ? "Pause rule" : "Activate rule"} onClick={() => toggle(rule)}>{rule.is_active ? <ToggleRight size={17}/> : <ToggleLeft size={17}/>}</button></div></td></tr>)}</tbody></table></div>}
      {rules.length > 0 ? <footer className="rules-table-footer">Showing {shownRules.length} of {rules.length} rules<Link to="/transactions">View transactions <ChevronRight size={14}/></Link></footer> : null}
    </section>

    {modalOpen ? <div className="rules-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setModalOpen(false); }}><form className="rules-modal rules-create-modal" onSubmit={saveRule}>
      <header className="rules-create-modal-header"><div><h2>{editing ? "Edit Split Rule" : "Create Split Rule"}</h2><p>Configure an automatic allocation for your salary.</p></div><button type="button" aria-label="Close" onClick={() => setModalOpen(false)}><X size={17}/></button></header>
      <div className="rules-create-grid"><label className="rules-create-name">Rule Name <i>*</i><input required maxLength={120} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="e.g. Monthly savings"/></label><label>Priority <i>*</i><select required value={form.priority} onChange={(event) => setForm({ ...form, priority: event.target.value })}>{Array.from(new Set([0,1,2,3,4,5,6,7,8,9,10,Number(form.priority)])).sort((a,b)=>a-b).map((value)=><option key={value} value={value}>{value} {value === 0 ? "· First" : ""}</option>)}</select><small>Lower priority numbers run first</small></label></div>
      <fieldset className="rules-destination-select"><legend>Destination Type <i>*</i></legend><div className="rules-destination-options"><button type="button" className={form.destination_type === "wallet" ? "selected" : ""} onClick={() => setForm({ ...form, destination_type: "wallet", destination_id: "" })}><span className="rules-destination-option-icon wallet">W</span><span><b>Wallet</b><small>Save toward a goal</small></span><i className="rules-radio-dot"/></button><button type="button" className={form.destination_type === "beneficiary" ? "selected" : ""} onClick={() => setForm({ ...form, destination_type: "beneficiary", destination_id: "" })}><span className="rules-destination-option-icon beneficiary">↗</span><span><b>Beneficiary</b><small>Send to a recipient</small></span><i className="rules-radio-dot"/></button></div></fieldset>
      <label className="rules-select-destination">Select {form.destination_type === "wallet" ? "Wallet" : "Beneficiary"} <i>*</i><select required value={form.destination_id} onChange={(event) => setForm({ ...form, destination_id: event.target.value })}><option value="">Choose a destination</option>{destinations.map((item) => <option key={item.id} value={item.id}>{item.name || item.display_name}</option>)}</select></label>
      <fieldset className="rules-allocation-select"><legend>Allocation Method &amp; Value <i>*</i></legend><div className="rules-method-options"><button type="button" className={form.allocation_type === "fixed" ? "selected" : ""} onClick={() => setForm({ ...form, allocation_type: "fixed" })}>Fixed Amount</button><button type="button" className={form.allocation_type === "percentage" ? "selected" : ""} onClick={() => setForm({ ...form, allocation_type: "percentage" })}>Percentage (%)</button></div><div className="rules-value-input-wrap">{form.allocation_type === "fixed" ? <span>₦</span> : null}<input type="number" min="0.01" step="0.01" required value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} placeholder={form.allocation_type === "fixed" ? "0.00" : "e.g. 10"}/>{form.allocation_type === "percentage" ? <span>%</span> : null}</div></fieldset>
      <p className="rules-create-note">Percentage allocations are calculated on gross income and rounded down.</p>
      <footer className="rules-create-footer"><button className="rules-add-button" type="submit" disabled={saving}>{saving ? "Saving…" : editing ? "Save Changes" : "Activate Split Rule"}</button></footer>
    </form></div> : null}

    {previewModalOpen ? <div className="rules-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setPreviewModalOpen(false); }}><form className="rules-modal rules-preview-modal" onSubmit={runPreview}><header><div><p className="rules-eyebrow">WHAT IF?</p><h2>Preview a split</h2></div><button type="button" aria-label="Close" onClick={() => setPreviewModalOpen(false)}><X size={18}/></button></header><label className="rules-preview-field">Income amount (₦)<input type="number" min="0.01" step="0.01" required value={previewIncome} onChange={(event) => setPreviewIncome(event.target.value)} placeholder="Enter an income amount"/></label><p className="rules-modal-note">This preview is not a payment. It shows how your current active rules would allocate the amount.</p><footer><button type="button" className="rules-modal-cancel" onClick={() => setPreviewModalOpen(false)}>Cancel</button><button className="rules-add-button" type="submit"><ArrowDownUp size={14}/>Preview</button></footer></form></div> : null}
  </div>;
}
