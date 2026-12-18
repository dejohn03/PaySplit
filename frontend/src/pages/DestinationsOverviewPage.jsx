import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Bell, Eye, Pencil, Plus, Search, Trash2, Wallet, X } from "lucide-react";
import BrandLogo from "../components/BrandLogo";
import { useAuth } from "../context/AuthContext";
import { ErrorBox, Loading, StatusBadge } from "../components/common";
import { beneficiariesApi, paymentsApi, walletsApi } from "../services/api";
import { formatDateTime } from "../utils/format";
import useHePaidAccountLookup, { accountLookupKey } from "../hooks/useHePaidAccountLookup";

const TYPES = ["Wallet", "Beneficiary"];
const FILTERS = ["All", "Active", "Paused"];

function prettyProvider(value) {
  if (!value) return "—";
  return String(value).replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function DestinationsOverviewPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState("Beneficiary");
  const [wallets, setWallets] = useState(null);
  const [beneficiaries, setBeneficiaries] = useState(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All");
  const [error, setError] = useState(null);
  const [modal, setModal] = useState(null);
  const [saving, setSaving] = useState(false);
  const [banks, setBanks] = useState([]);
  const [banksLoading, setBanksLoading] = useState(false);
  const [banksError, setBanksError] = useState(null);
  const [form, setForm] = useState({ name: "", beneficiary_type: "person", category: "", narration: "", bank_name: "", bank_code: "", account_number: "" });
  const [selected, setSelected] = useState({});
  const { lookup: accountLookup, reset: resetAccountLookup, resolve: resolveAccount } = useHePaidAccountLookup();
  const currentAccountKey = accountLookupKey(form.bank_code, form.account_number);
  const verifiedAccount = accountLookup.key === currentAccountKey ? accountLookup.result : null;
  const accountLookupError = accountLookup.key === currentAccountKey ? accountLookup.error : "";
  const accountLookupLoading = accountLookup.key === currentAccountKey && accountLookup.loading;

  const load = useCallback(async () => {
    setError(null);
    try {
      const [walletData, beneficiaryData] = await Promise.all([walletsApi.list(), beneficiariesApi.list()]);
      setWallets(walletData.items || []);
      setBeneficiaries(beneficiaryData.items || []);
    } catch (err) {
      setError(err);
    }
  }, []);

  const loadBanks = useCallback(async () => {
    setBanksLoading(true);
    setBanksError(null);
    try {
      const response = await paymentsApi.banks();
      setBanks(response.items || []);
    } catch (err) {
      setBanks([]);
      setBanksError(err?.message || "Bank directory could not be loaded.");
    } finally {
      setBanksLoading(false);
    }
  }, []);

  useEffect(() => { load(); void loadBanks(); }, [load, loadBanks]);
  useEffect(() => {
    if (modal?.type !== "create" || modal.kind !== "Beneficiary" || !form.bank_code || form.account_number.length !== 10 || accountLookup.key === currentAccountKey) return undefined;
    const timer = window.setTimeout(() => { void resolveAccount({ bank_code: form.bank_code.trim(), account_number: form.account_number.trim() }); }, 350);
    return () => window.clearTimeout(timer);
  }, [modal?.type, modal?.kind, form.bank_code, form.account_number, accountLookup.key, currentAccountKey, resolveAccount]);
  useEffect(() => {
    if (!modal) return undefined;
    const onKeyDown = (event) => { if (event.key === "Escape") setModal(null); };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [modal]);

  const list = tab === "Wallet" ? wallets : beneficiaries;
  function bankNameFor(item) {
    return item.bank_name || banks.find((bank) => bank.code === item.bank_code)?.name || prettyProvider(item.provider);
  }
  const rows = useMemo(() => (list || []).filter((item) => {
    const status = item.status === "active" ? "Active" : "Paused";
    const statusMatches = filter === "All" || filter === status;
    const haystack = tab === "Wallet"
      ? `${item.name || ""} ${item.currency || ""} ${item.status || ""}`
      : `${item.display_name || ""} ${bankNameFor(item)} ${item.masked_destination || ""} ${item.beneficiary_type || ""} ${item.status || ""}`;
    return statusMatches && haystack.toLowerCase().includes(query.trim().toLowerCase());
  }), [list, filter, query, tab, banks]);
  const allVisibleSelected = rows.length > 0 && rows.every((item) => selected[item.id]);

  function startCreate() {
    resetAccountLookup();
    setForm({ name: "", beneficiary_type: "person", category: "", narration: "", bank_name: "", bank_code: "", account_number: "" });
    setModal({ type: "create", kind: tab });
    if (tab === "Beneficiary") void loadBanks();
  }

  async function submitForm(event) {
    event.preventDefault();
    if (modal?.type === "create" && modal.kind === "Beneficiary" && !verifiedAccount) return;
    setSaving(true);
    setError(null);
    try {
      if (modal?.type === "create" && modal.kind === "Beneficiary") {
        await beneficiariesApi.create({
          display_name: form.name.trim(),
          beneficiary_type: form.beneficiary_type,
          provider: "hepaid",
          payout_details: { bank_name: (verifiedAccount.bank_name || form.bank_name).trim(), bank_code: form.bank_code.trim(), account_number: form.account_number.trim(), account_name: verifiedAccount.account_name, category: form.category, narration: form.narration.trim() },
        });
      } else if (modal?.type === "create") {
        await walletsApi.create({ name: form.name.trim(), currency: "NGN" });
      } else if (modal?.kind === "Beneficiary") {
        await beneficiariesApi.update(modal.item.id, { display_name: form.name.trim(), beneficiary_type: form.beneficiary_type });
      } else {
        await walletsApi.update(modal.item.id, { name: form.name.trim() });
      }
      setModal(null);
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  }

  function startEdit(item) {
    resetAccountLookup();
    setForm({ name: item.display_name || item.name || "", beneficiary_type: item.beneficiary_type || "person", bank_name: bankNameFor(item) || "", bank_code: item.bank_code || "", account_number: "" });
    setModal({ type: "edit", kind: tab, item });
  }

  async function toggleStatus(item) {
    setError(null);
    try {
      const isWallet = tab === "Wallet";
      if (item.status === "active") {
        if (isWallet) await walletsApi.update(item.id, { status: "inactive" });
        else await beneficiariesApi.deactivate(item.id);
      } else if (isWallet) {
        await walletsApi.update(item.id, { status: "active" });
      } else {
        await beneficiariesApi.update(item.id, { status: "active" });
      }
      setFilter("Active");
      await load();
    } catch (err) {
      setError(err);
    }
  }

  function toggleAll() {
    const next = !allVisibleSelected;
    setSelected((current) => ({ ...current, ...Object.fromEntries(rows.map((item) => [item.id, next])) }));
  }

  const isLoading = wallets === null || beneficiaries === null;

  return (
    <div className="destinations-page destinations-reference-page">
      <header className="rules-reference-nav">
        <Link to="/dashboard" className="rules-reference-brand" aria-label="PaySplit dashboard"><BrandLogo size="compact" tone="dark"/><span>PaySplit</span></Link>
        <nav aria-label="Main navigation"><Link to="/dashboard">Dashboard</Link><Link to="/transactions">Transactions</Link><Link className="active" to="/destinations">Destination</Link><Link to="/rules">Split Rules</Link></nav>
        <div className="rules-reference-tools"><button type="button" aria-label="Search destinations" onClick={() => document.querySelector(".destinations-search input")?.focus()}><Search size={15}/></button><button type="button" aria-label="Notifications" onClick={() => navigate("/settings")}><Bell size={15}/></button><Link to="/settings" className="rules-reference-user"><span>{(user?.full_name || user?.email || "A").slice(0,1).toUpperCase()}</span>{(user?.full_name || "Account").split(" ")[0]}</Link></div>
      </header>
      <header className="destinations-heading">
        <div>
          <h1>Destinations</h1>
          <nav className="destinations-breadcrumb" aria-label="Breadcrumb"><Link to="/dashboard">Dashboard</Link><span>/</span><b>Destinations</b></nav>
        </div>
      </header>

      <ErrorBox error={error} />
      <section className="destinations-reference-panel">
        <div className="destinations-toolbar" aria-label="Destination types">
          <div className="destinations-tabs" role="tablist" aria-label="Destination type">
            {TYPES.map((item) => <button key={item} type="button" role="tab" aria-selected={tab === item} className={tab === item ? "is-active" : ""} onClick={() => { setTab(item); setFilter("All"); setSelected({}); }}>{item}</button>)}
          </div>
          <button type="button" className="destinations-create" onClick={startCreate}><Plus size={15}/>{tab === "Wallet" ? "Create wallet" : "Add beneficiary"}</button>
        </div>

        <section className="destinations-activity" aria-label={`${tab} list`}>
          <div className="destinations-activity-head">
            <h2>All {tab}</h2>
            <div className="destinations-activity-tools">
              <label className="destinations-search"><Search size={15}/><input aria-label={`Search ${tab.toLowerCase()}s`} placeholder="Search" value={query} onChange={(event) => setQuery(event.target.value)}/></label>
              <div className="destinations-status-filters" role="group" aria-label="Filter by status">
                {FILTERS.map((item) => <button type="button" key={item} className={filter === item ? "is-active" : ""} aria-pressed={filter === item} onClick={() => setFilter(item)}>{item}</button>)}
              </div>
            </div>
          </div>

          {isLoading ? <Loading message="Loading your destinations…"/> : rows.length === 0 ? (
            <div className="destinations-reference-empty">{query || filter !== "All" ? "No destinations match these filters." : tab === "Wallet" ? "No wallets yet. Create one to start saving through your split rules." : "No beneficiaries yet. Add a beneficiary to include them in your split rules."}</div>
          ) : (
            <div className="destinations-table-scroll">
              <table className="destinations-table destinations-reference-table">
                <thead><tr>
                  <th className="dest-select-cell"><input type="checkbox" aria-label="Select all visible destinations" checked={allVisibleSelected} onChange={toggleAll}/></th>
                  <th>{tab === "Wallet" ? "Wallet name" : "Recipient / Entity"}</th>
                  <th>{tab === "Wallet" ? "Currency" : "Bank Name"}</th>
                  <th>{tab === "Wallet" ? "Status" : "Account number"}</th>
                  <th>Category</th><th>Next split</th><th className="dest-action-cell">Action</th>
                </tr></thead>
                <tbody>{rows.map((item) => {
                  const name = tab === "Wallet" ? item.name : item.display_name;
                  const provider = tab === "Wallet" ? (item.currency || "NGN") : bankNameFor(item);
                  return <tr key={item.id}>
                    <td className="dest-select-cell"><input type="checkbox" aria-label={`Select ${name}`} checked={Boolean(selected[item.id])} onChange={(event) => setSelected((current) => ({ ...current, [item.id]: event.target.checked }))}/></td>
                    <td className="destination-name-cell">{tab === "Wallet" ? <><span className="destination-row-icon"><Wallet size={14}/></span>{name}</> : name}</td>
                    <td>{provider}</td>
                    <td>{tab === "Wallet" ? <StatusBadge status={item.status}/> : <span className="masked-account">{item.masked_destination || "Protected"}</span>}</td>
                    <td><span className="destination-category">{tab === "Wallet" ? "Wallet" : (item.category || prettyProvider(item.beneficiary_type))}</span></td>
                    <td className="destination-next-split">—</td>
                    <td className="dest-action-cell"><div className="destination-row-actions">
                      {tab === "Wallet" ? <Link to={`/wallets/${item.id}`} title="View wallet" aria-label={`View ${name}`}><Eye size={15}/></Link> : <Link className="destination-view-link" to={`/beneficiaries/${item.id}`} title="View beneficiary details" aria-label={`View details for ${name}`}><Eye size={14}/><span>Details</span></Link>}
                      <button type="button" title="Edit name and category" aria-label={`Edit ${name}`} onClick={() => startEdit(item)}><Pencil size={14}/></button>
                      <button type="button" className={item.status === "active" ? "is-danger" : "is-reactivate"} title={item.status === "active" ? "Pause destination" : "Reactivate destination"} aria-label={item.status === "active" ? `Pause ${name}` : `Reactivate ${name}`} onClick={() => toggleStatus(item)}>{item.status === "active" ? <Trash2 size={14}/> : <Plus size={14}/>}</button>
                    </div></td>
                  </tr>;
                })}</tbody>
              </table>
            </div>
          )}
          <footer className="destinations-activity-footer"><span>Showing {rows.length} of {list?.length || 0} {tab.toLowerCase()} {list?.length === 1 ? "entry" : "entries"}</span></footer>
        </section>
      </section>

      {modal ? <div className="destinations-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setModal(null); }}>
        {modal.type === "view" ? <section className="destinations-modal destinations-detail-modal" role="dialog" aria-modal="true" aria-labelledby="destination-detail-title">
          <div className="destinations-modal-head"><div><p className="destinations-eyebrow">DESTINATION DETAILS</p><h2 id="destination-detail-title">{modal.item.display_name}</h2></div><button type="button" aria-label="Close" onClick={() => setModal(null)}><X size={18}/></button></div>
          <dl className="destination-detail-list"><div><dt>Type</dt><dd>{prettyProvider(modal.item.beneficiary_type)}</dd></div><div><dt>Bank name</dt><dd>{bankNameFor(modal.item)}</dd></div><div><dt>Account number</dt><dd>{modal.item.masked_destination || "Protected"}</dd></div><div><dt>Category</dt><dd>{modal.item.category || prettyProvider(modal.item.beneficiary_type)}</dd></div><div><dt>Narration</dt><dd>{modal.item.narration || "No note added"}</dd></div><div><dt>Status</dt><dd><StatusBadge status={modal.item.status}/></dd></div><div><dt>Added</dt><dd>{formatDateTime(modal.item.created_at)}</dd></div></dl>
          <p className="destination-security-note">Payout details stay protected. Only the masked account reference is shown here.</p>
          <div className="destinations-modal-actions"><button type="button" className="destinations-create" onClick={() => setModal(null)}>Done</button></div>
        </section> : <form className="destinations-modal destinations-modal-form" onSubmit={submitForm}>
          <div className="destinations-modal-head"><div><p className="destinations-eyebrow">{modal.type === "create" ? "NEW DESTINATION" : "UPDATE DESTINATION"}</p><h2>{modal.type === "create" ? (modal.kind === "Wallet" ? "Create a wallet" : "Add beneficiary") : "Edit destination"}</h2></div><button type="button" aria-label="Close" onClick={() => setModal(null)}><X size={18}/></button></div>
          <div className="destinations-modal-content">
          <label htmlFor="destination-name">{modal.kind === "Wallet" ? "Wallet name" : "Recipient name"}</label><input id="destination-name" autoFocus required maxLength={120} value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} placeholder={modal.kind === "Wallet" ? "e.g. Emergency fund" : "e.g. Alex Johnson"}/>
          {modal.kind === "Beneficiary" ? <>
            <label htmlFor="destination-recipient-type">Recipient type</label><select id="destination-recipient-type" value={form.beneficiary_type} onChange={(event) => setForm((current) => ({ ...current, beneficiary_type: event.target.value }))}><option value="person">Person</option><option value="business">Business</option></select>
            {modal.type === "create" ? <>
              <label htmlFor="destination-category">Category</label><select id="destination-category" required value={form.category} onChange={(event) => setForm((current) => ({ ...current, category: event.target.value }))}><option value="">Choose a category</option><option>Emergency</option><option>Food &amp; Drinks</option><option>Family Support</option><option>Housing</option><option>Education</option><option>Other</option></select>
              <label htmlFor="destination-narration">Payment narration / reference note (optional)</label><textarea id="destination-narration" maxLength={300} value={form.narration} onChange={(event) => setForm((current) => ({ ...current, narration: event.target.value }))} placeholder="Add a note for this recipient"/>
              <label htmlFor="destination-bank-name">Bank Name</label>
              {banksLoading ? <select id="destination-bank-name" disabled><option>Loading banks…</option></select> : banks.length ? <select id="destination-bank-name" required value={form.bank_code} onChange={(event) => { resetAccountLookup(); const bank = banks.find((item) => item.code === event.target.value); setForm((current) => ({ ...current, bank_code: event.target.value, bank_name: bank?.name || "" })); }}><option value="">Choose a bank</option>{banks.map((bank) => <option key={`${bank.code}-${bank.name}`} value={bank.code}>{bank.name}</option>)}</select> : <>
                <input id="destination-bank-name" required value={form.bank_name} onChange={(event) => { resetAccountLookup(); setForm((current) => ({ ...current, bank_name: event.target.value })); }} placeholder="e.g. Zenith Bank PLC"/>
                <label htmlFor="destination-bank-code">Bank code</label><input id="destination-bank-code" required value={form.bank_code} onChange={(event) => { resetAccountLookup(); setForm((current) => ({ ...current, bank_code: event.target.value })); }} placeholder="Bank code"/>
                {banksError ? <small className="destination-bank-error">Bank directory unavailable: {banksError} Enter the bank name and code manually.</small> : null}
              </>}
              <label htmlFor="destination-account-number">Account number (10 digits)</label><input id="destination-account-number" required minLength={10} maxLength={10} pattern="[0-9]{10}" inputMode="numeric" autoComplete="off" value={form.account_number} onChange={(event) => { resetAccountLookup(); setForm((current) => ({ ...current, account_number: event.target.value.replace(/\D/g, "").slice(0, 10) })); }} placeholder="Enter account number"/>
              <button type="button" className="destination-verify-button" disabled={!form.bank_code || form.account_number.length !== 10 || accountLookupLoading} onClick={() => resolveAccount({ bank_code: form.bank_code.trim(), account_number: form.account_number.trim() })}>{accountLookupLoading ? "Verifying account…" : verifiedAccount ? "Verify again" : "Verify account"}</button>
              {accountLookupError ? <p className="destination-lookup-message is-error" role="alert">{accountLookupError}</p> : null}
              {accountLookupLoading ? <p className="destination-lookup-hint" role="status">Looking up the account name…</p> : null}
              {verifiedAccount ? <div className="destination-lookup-message is-success" role="status"><strong>Account verified</strong><span>Account holder: {verifiedAccount.account_name}</span><span>Bank: {verifiedAccount.bank_name || form.bank_name || banks.find((bank) => bank.code === form.bank_code)?.name || form.bank_code}</span></div> : !accountLookupLoading ? <small className="destination-lookup-hint">Enter a bank and 10-digit account number; the account name will be looked up automatically.</small> : null}
            </> : <p>Bank and payout details remain encrypted and are not editable from this screen.</p>}
          </> : modal.type === "create" ? <p>Your wallet will be available to select when setting up split rules.</p> : null}
          </div>
          <div className="destinations-modal-actions"><button type="button" className="destinations-cancel" onClick={() => setModal(null)}>Cancel</button><button className="destinations-create" type="submit" disabled={saving || (modal.type === "create" && modal.kind === "Beneficiary" && (banksLoading || !verifiedAccount))}>{saving ? "Saving…" : modal.type === "create" ? (modal.kind === "Wallet" ? "Create wallet" : "Add beneficiary") : "Save changes"}</button></div>
        </form>}
      </div> : null}
    </div>
  );
}
