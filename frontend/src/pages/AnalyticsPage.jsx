import { useEffect, useMemo, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, BarChart3, CircleDollarSign, Wallet, Workflow } from "lucide-react";

import { EmptyState, ErrorBox, Loading, PageHeader, StatusBadge } from "../components/common";
import { opsApi, rulesApi } from "../services/api";
import { formatDateTime, formatMoney } from "../utils/format";

function monthKeys() {
  const now = new Date();
  return Array.from({ length: 6 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - (5 - index), 1);
    return { key: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`, label: new Intl.DateTimeFormat("en-NG", { month: "short" }).format(date) };
  });
}

function Metric({ icon: Icon, label, value, note }) {
  return <article className="analytics-metric"><span className="analytics-metric-icon"><Icon size={17} /></span><div><small>{label}</small><strong>{value}</strong><span>{note}</span></div></article>;
}

export default function AnalyticsPage() {
  const [summary, setSummary] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [rules, setRules] = useState([]);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([opsApi.dashboard(), opsApi.transactionList({ limit: 100 }), rulesApi.list()])
      .then(([dashboard, ledger, ruleData]) => {
        if (!active) return;
        setSummary(dashboard);
        setTransactions(ledger.items || []);
        setRules(ruleData.items || []);
      })
      .catch((err) => { if (active) setError(err); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const months = useMemo(() => {
    const buckets = monthKeys().map((month) => ({ ...month, count: 0, volume: 0 }));
    const byKey = new Map(buckets.map((bucket) => [bucket.key, bucket]));
    transactions.forEach((transaction) => {
      const date = new Date(transaction.created_at);
      if (Number.isNaN(date.getTime())) return;
      const bucket = byKey.get(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`);
      if (!bucket) return;
      bucket.count += 1;
      bucket.volume += Number(transaction.amount_minor || 0);
    });
    return buckets;
  }, [transactions]);

  const totalWallets = (summary?.wallets || []).reduce((sum, wallet) => sum + Number(wallet.balance_minor || 0), 0);
  const successful = transactions.filter((transaction) => transaction.status === "success").length;
  const maxCount = Math.max(1, ...months.map((month) => month.count));

  if (loading) return <Loading message="Loading your analytics…" />;

  return <div className="ps-analytics-page">
    <PageHeader title="Analytics" subtitle="A live overview of your recorded PaySplit activity and balances." />
    <ErrorBox error={error} />
    {!error ? <>
      <section className="analytics-metrics-grid" aria-label="Account analytics">
        <Metric icon={CircleDollarSign} label="Available balance" value={formatMoney(summary?.available_balance_minor || 0, summary?.currency || "NGN")} note="Current available account balance" />
        <Metric icon={Wallet} label="Wallet balances" value={formatMoney(totalWallets, summary?.currency || "NGN")} note={`${summary?.wallets?.length || 0} wallet${summary?.wallets?.length === 1 ? "" : "s"}`} />
        <Metric icon={Workflow} label="Active split rules" value={rules.filter((rule) => rule.is_active).length.toLocaleString()} note={`${rules.length.toLocaleString()} total rules`} />
        <Metric icon={BarChart3} label="Successful activity" value={successful.toLocaleString()} note={`Of ${transactions.length.toLocaleString()} latest records`} />
      </section>

      <section className="ps-section-card analytics-chart-card">
        <div className="ps-card-heading"><div><h2>Activity over the last six months</h2><p>Counts reflect up to 100 of your latest transaction records.</p></div><span className="analytics-caption">Live account data</span></div>
        {transactions.length ? <div className="analytics-chart" role="img" aria-label="Transaction counts by month">
          {months.map((month) => <div className="analytics-bar-column" key={month.key}><b>{month.count}</b><div className="analytics-bar-track"><i style={{ height: `${Math.max(4, month.count / maxCount * 100)}%` }} /></div><span>{month.label}</span></div>)}
        </div> : <EmptyState message="No recorded transactions yet. Once activity appears, the monthly view will populate here." />}
        <p className="analytics-disclaimer">This page reports recorded balances and transaction activity. It does not estimate investment returns or accounting profit.</p>
      </section>

      <section className="ps-section-card analytics-recent-card">
        <div className="ps-card-heading"><div><h2>Recent activity</h2><p>The latest entries returned by your account ledger.</p></div></div>
        {transactions.length ? <div className="analytics-recent-list">{transactions.slice(0, 8).map((transaction) => {
          const incoming = /income|salary|deposit/i.test(`${transaction.type} ${transaction.description}`);
          return <div className="analytics-activity-row" key={transaction.id}><span className={`analytics-activity-icon ${incoming ? "is-in" : "is-out"}`}>{incoming ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}</span><span className="analytics-activity-copy"><b>{transaction.description || transaction.type}</b><small>{formatDateTime(transaction.created_at)}</small></span><strong>{formatMoney(transaction.amount_minor, transaction.currency)}</strong><StatusBadge status={transaction.status} /></div>;
        })}</div> : <EmptyState message="No activity yet." />}
      </section>
    </> : null}
  </div>;
}
