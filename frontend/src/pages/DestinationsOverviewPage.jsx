import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDownLeft, ArrowUpRight, Plus, Search, Wallet } from "lucide-react";
import { EmptyState, ErrorBox, Loading, StatusBadge } from "../components/common";
import { beneficiariesApi, opsApi, walletsApi } from "../services/api";
import { formatDateTime, formatMoney } from "../utils/format";

const TABS = ["Wallets", "Beneficiaries"];

export default function DestinationsOverviewPage() {
  const [tab, setTab] = useState("Wallets");
  const [wallets, setWallets] = useState(null);
  const [beneficiaries, setBeneficiaries] = useState(null);
  const [activity, setActivity] = useState(null);
  const [search, setSearch] = useState("");
  const [flow, setFlow] = useState("All activity");
  const [createOpen, setCreateOpen] = useState(false);
  const [walletName, setWalletName] = useState("");
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [walletData, beneficiaryData, transactionData] = await Promise.all([
        walletsApi.list(), beneficiariesApi.list(), opsApi.transactionList({ limit: 100 }),
      ]);
      setWallets(walletData.items || []);
      setBeneficiaries(beneficiaryData.items || []);
      setActivity(transactionData.items || []);
    } catch (err) {
      setError(err);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const selectedDestinations = tab === "Wallets" ? wallets : beneficiaries;
  const filteredActivity = useMemo(() => (activity || []).filter((row) => {
    const directionMatch = flow === "All activity" || (flow === "Money in" ? Number(row.amount_minor) >= 0 : Number(row.amount_minor) < 0);
    const searchMatch = `${row.description || ""} ${row.type || ""} ${row.id || ""}`.toLowerCase().includes(search.toLowerCase());
    return directionMatch && searchMatch;
  }), [activity, flow, search]);

  async function createWallet(event) {
    event.preventDefault();
    if (!walletName.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await walletsApi.create({ name: walletName.trim(), currency: "NGN" });
      setWalletName("");
      setCreateOpen(false);
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  }

  const ready = wallets !== null && beneficiaries !== null && activity !== null;

  return (
    <div className="destinations-page">
      <div className="destinations-heading">
        <div>
          <p className="destinations-eyebrow">YOUR MONEY</p>
          <h1>Destinations</h1>
          <p className="destinations-subtitle">Manage the wallets and people connected to your split rules.</p>
        </div>
        <div className="destinations-breadcrumb"><Link to="/dashboard">Dashboard</Link><span>/</span><b>Destinations</b></div>
      </div>

      <ErrorBox error={error} />
      <section className="destinations-toolbar" aria-label="Destination types">
        <div className="destinations-tabs" role="tablist" aria-label="Destination type">
          {TABS.map((item) => <button key={item} type="button" role="tab" aria-selected={tab === item} className={tab === item ? "is-active" : ""} onClick={() => setTab(item)}>{item}</button>)}
        </div>
        {tab === "Wallets" ? <button type="button" className="destinations-create" onClick={() => setCreateOpen(true)}><Plus size={16}/>Create wallet</button> : <Link className="destinations-create" to="/beneficiaries"><Plus size={16}/>Add beneficiary</Link>}
      </section>

      {!ready ? <Loading message="Loading your destinations…" /> : (
        <>
          <section className="destinations-cards" aria-label={tab}>
            {(selectedDestinations || []).slice(0, 6).map((item, index) => {
              const isWallet = tab === "Wallets";
              const title = isWallet ? item.name : item.display_name;
              return <article className={`destinations-card tone-${index % 3}`} key={item.id}>
                <div className="destinations-card-top">
                  <span className="destinations-card-icon">{isWallet ? <Wallet size={18}/> : <ArrowUpRight size={18}/>}</span>
                  <span className="destinations-card-kind">{isWallet ? "Wallet" : (item.beneficiary_type || "Beneficiary")}</span>
                  <StatusBadge status={item.status}/>
                </div>
                <h2>{title}</h2>
                <p className="destinations-card-detail">{isWallet ? `${item.currency || "NGN"} wallet` : `${item.provider || "External account"} · ${item.masked_destination || "Account protected"}`}</p>
                <div className="destinations-card-footer"><span>Added {formatDateTime(item.created_at)}</span><Link to={isWallet ? `/wallets/${item.id}` : "/beneficiaries"}>Manage <span aria-hidden="true">→</span></Link></div>
              </article>;
            })}
            {selectedDestinations.length === 0 ? <div className="destinations-empty"><EmptyState message={tab === "Wallets" ? "No wallets yet. Create a wallet to start saving through your split rules." : "No beneficiaries yet. Add a beneficiary to include them in your split rules."}/></div> : null}
          </section>

          <section className="destinations-activity">
            <div className="destinations-activity-head">
              <div><h2>{tab === "Wallets" ? "All wallet activity" : "All destination activity"}</h2><p>Recent transactions recorded on your account.</p></div>
              <div className="destinations-activity-tools">
                <label className="destinations-search"><Search size={16}/><input aria-label="Search activity" placeholder="Search activity" value={search} onChange={(event) => setSearch(event.target.value)}/></label>
                <select aria-label="Filter transaction direction" value={flow} onChange={(event) => setFlow(event.target.value)}><option>All activity</option><option>Money in</option><option>Money out</option></select>
              </div>
            </div>
            {filteredActivity.length === 0 ? <div className="destinations-activity-empty"><EmptyState message="No matching activity yet."/></div> : <div className="destinations-table-scroll"><table className="destinations-table"><thead><tr><th>Reference</th><th>Activity</th><th>Type</th><th>Date</th><th>Status</th><th className="amount-cell">Amount</th></tr></thead><tbody>
              {filteredActivity.slice(0, 20).map((row) => <tr key={row.id}><td className="destination-reference">{String(row.id).slice(0, 8).toUpperCase()}</td><td><span className={`destination-activity-icon ${Number(row.amount_minor) >= 0 ? "money-in" : "money-out"}`}>{Number(row.amount_minor) >= 0 ? <ArrowDownLeft size={15}/> : <ArrowUpRight size={15}/>}</span>{row.description || "Account transaction"}</td><td><span className="destination-type-pill">{row.type || "Transaction"}</span></td><td>{formatDateTime(row.created_at)}</td><td><StatusBadge status={row.status}/></td><td className={`amount-cell ${Number(row.amount_minor) >= 0 ? "money-in-text" : "money-out-text"}`}>{formatMoney(row.amount_minor, row.currency || "NGN")}</td></tr>)}
            </tbody></table></div>}
            <footer className="destinations-activity-footer">Showing {Math.min(filteredActivity.length, 20)} of {filteredActivity.length} matching transactions<Link to="/transactions">View all transactions <span aria-hidden="true">→</span></Link></footer>
          </section>
        </>
      )}

      {createOpen ? <div className="destinations-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setCreateOpen(false); }}><form className="destinations-modal" onSubmit={createWallet}>
        <div className="destinations-modal-head"><div><p className="destinations-eyebrow">NEW DESTINATION</p><h2>Create a wallet</h2></div><button type="button" aria-label="Close" onClick={() => setCreateOpen(false)}>×</button></div>
        <label htmlFor="destination-wallet-name">Wallet name</label><input id="destination-wallet-name" autoFocus required maxLength={120} value={walletName} onChange={(event) => setWalletName(event.target.value)} placeholder="e.g. Emergency fund"/>
        <p>Your wallet will be available to select when setting up split rules.</p>
        <div className="destinations-modal-actions"><button type="button" className="destinations-cancel" onClick={() => setCreateOpen(false)}>Cancel</button><button className="destinations-create" type="submit" disabled={saving}>{saving ? "Creating…" : "Create wallet"}</button></div>
      </form></div> : null}
    </div>
  );
}
