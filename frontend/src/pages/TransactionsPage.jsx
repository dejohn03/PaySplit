import { useCallback, useEffect, useState } from "react";

import { EmptyState, ErrorBox, Field, Loading, PageHeader, StatusBadge } from "../components/common";
import { opsApi } from "../services/api";
import { formatDateTime, formatMoney } from "../utils/format";

const PAGE_SIZE = 20;

export default function TransactionsPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    const params = new URLSearchParams();
    params.set("offset", String(offset));
    if (status) params.set("status", status);
    if (search) params.set("search", search);
    try {
      setData(await opsApi.transactions(`&${params.toString()}`));
    } catch (err) {
      setError(err);
    }
  }, [status, search, offset]);

  useEffect(() => {
    setOffset(0);
  }, [status, search]);

  useEffect(() => {
    load();
  }, [load, offset]);

  async function onSelect(id) {
    setError(null);
    try {
      setSelected(await opsApi.transaction(id));
    } catch (err) {
      setError(err);
    }
  }

  return (
    <div>
      <PageHeader
        title="Transactions"
        subtitle="Every split allocation and money movement, with status."
        action={
          <span className="flex gap-2">
            <button type="button" className="btn-secondary" onClick={() => opsApi.statement("csv").catch(setError)}>Statement CSV</button>
            <button type="button" className="btn-secondary" onClick={() => opsApi.statement("pdf").catch(setError)}>Statement PDF</button>
          </span>
        }
      />
      <ErrorBox error={error} />
      <div className="mb-4 grid max-w-2xl gap-3 md:grid-cols-2">
        <Field label="Status">
          <select className="input" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Any</option>
            <option value="success">Successful</option>
            <option value="pending">Pending</option>
            <option value="failed">Failed</option>
            <option value="retrying">Retrying</option>
          </select>
        </Field>
        <Field label="Search description">
          <input className="input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="e.g. Mother" />
        </Field>
      </div>

      {!data ? <Loading /> : data.items.length === 0 ? <EmptyState message="No transactions match. Run a split from the dashboard to see activity here." /> : (
        <>
          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-neutral-200 text-left text-neutral-500">
                  <th className="py-2 pr-4">Date</th>
                  <th className="py-2 pr-4">Description</th>
                  <th className="py-2 pr-4 text-right">Amount</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((t) => (
                  <tr key={t.id} className="cursor-pointer border-b border-neutral-100 hover:bg-neutral-50" onClick={() => onSelect(t.id)}>
                    <td className="whitespace-nowrap py-2 pr-4">{formatDateTime(t.created_at)}</td>
                    <td className="py-2 pr-4">{t.description || t.type}</td>
                    <td className="py-2 pr-4 text-right tabular-nums">{formatMoney(t.amount_minor, t.currency)}</td>
                    <td className="py-2"><StatusBadge status={t.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex items-center justify-between text-sm text-neutral-600">
            <button type="button" className="btn-secondary" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}>Previous</button>
            <span>{data.total} transactions</span>
            <button type="button" className="btn-secondary" disabled={offset + PAGE_SIZE >= data.total} onClick={() => setOffset(offset + PAGE_SIZE)}>Next</button>
          </div>
        </>
      )}

      {selected ? (
        <section className="card mt-4">
          <h2 className="font-medium text-neutral-800">Transaction detail</h2>
          <dl className="mt-3 grid gap-1 text-sm md:grid-cols-2">
            <div><dt className="text-neutral-500">Description</dt><dd>{selected.description || selected.type}</dd></div>
            <div><dt className="text-neutral-500">Amount</dt><dd>{formatMoney(selected.amount_minor, selected.currency)}</dd></div>
            <div><dt className="text-neutral-500">Status</dt><dd><StatusBadge status={selected.status} /></dd></div>
            <div><dt className="text-neutral-500">Date</dt><dd>{formatDateTime(selected.created_at)}</dd></div>
          </dl>
          <div className="mt-3 flex gap-2">
            <button type="button" className="btn-secondary" onClick={() => opsApi.receipt(selected.id, "csv").catch(setError)}>Receipt CSV</button>
            <button type="button" className="btn-secondary" onClick={() => opsApi.receipt(selected.id, "pdf").catch(setError)}>Receipt PDF</button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
