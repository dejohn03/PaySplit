import { useCallback, useEffect, useState } from "react";

import { EmptyState, ErrorBox, Field, Loading, PageHeader, StatusBadge } from "../components/common";
import { beneficiariesApi, walletsApi } from "../services/api";

export function WalletsPage() {
  const [items, setItems] = useState(null);
  const [name, setName] = useState("");
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const data = await walletsApi.list();
      setItems(data.items);
    } catch (err) {
      setError(err);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function onCreate(event) {
    event.preventDefault();
    setError(null);
    try {
      await walletsApi.create({ name });
      setName("");
      await load();
    } catch (err) {
      setError(err);
    }
  }

  async function toggle(wallet) {
    try {
      await walletsApi.update(wallet.id, { status: wallet.status === "active" ? "inactive" : "active" });
      await load();
    } catch (err) {
      setError(err);
    }
  }

  return (
    <div>
      <PageHeader title="Wallets" subtitle="Savings wallets your rules can allocate to." />
      <ErrorBox error={error} />
      <form onSubmit={onCreate} className="card mb-4 flex max-w-md items-end gap-2">
        <Field label="Wallet name">
          <input className="input" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Emergency fund" />
        </Field>
        <button className="btn-primary">Add wallet</button>
      </form>
      {!items ? <Loading /> : items.length === 0 ? <EmptyState message="No wallets yet — create your first savings wallet above." /> : (
        <ul className="space-y-3">
          {items.map((wallet) => (
            <li key={wallet.id} className="card flex items-center justify-between">
              <span>
                <span className="font-medium text-neutral-800">{wallet.name}</span>{" "}
                <span className="text-sm text-neutral-500">{wallet.currency}</span>
              </span>
              <span className="flex items-center gap-2">
                <StatusBadge status={wallet.status} />
                <button type="button" className="btn-secondary" onClick={() => toggle(wallet)}>
                  {wallet.status === "active" ? "Deactivate" : "Reactivate"}
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function BeneficiariesPage() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const [form, setForm] = useState({
    display_name: "", beneficiary_type: "person", provider: "paystack", bank_code: "", account_number: "",
  });

  const load = useCallback(async () => {
    setError(null);
    try {
      const data = await beneficiariesApi.list();
      setItems(data.items);
    } catch (err) {
      setError(err);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function onCreate(event) {
    event.preventDefault();
    setError(null);
    try {
      await beneficiariesApi.create({
        display_name: form.display_name,
        beneficiary_type: form.beneficiary_type,
        provider: form.provider,
        payout_details: { bank_code: form.bank_code, account_number: form.account_number },
      });
      setForm({ display_name: "", beneficiary_type: "person", provider: "paystack", bank_code: "", account_number: "" });
      await load();
    } catch (err) {
      setError(err);
    }
  }

  async function toggle(person) {
    setError(null);
    try {
      if (person.status === "active") {
        await beneficiariesApi.deactivate(person.id);
      } else {
        await beneficiariesApi.update(person.id, { status: "active" });
      }
      await load();
    } catch (err) {
      setError(err);
    }
  }

  return (
    <div>
      <PageHeader title="Beneficiaries" subtitle="People or businesses your rules can pay. Account details are stored encrypted and shown masked." />
      <ErrorBox error={error} />
      <form onSubmit={onCreate} className="card mb-4 grid max-w-2xl gap-3 md:grid-cols-2">
        <Field label="Name">
          <input className="input" required value={form.display_name} onChange={(e) => setForm({ ...form, display_name: e.target.value })} />
        </Field>
        <Field label="Type">
          <select className="input" value={form.beneficiary_type} onChange={(e) => setForm({ ...form, beneficiary_type: e.target.value })}>
            <option value="person">Person</option>
            <option value="business">Business</option>
          </select>
        </Field>
        <Field label="Bank code">
          <input className="input" required value={form.bank_code} onChange={(e) => setForm({ ...form, bank_code: e.target.value })} placeholder="e.g. 058" />
        </Field>
        <Field label="Account number">
          <input className="input" required value={form.account_number} onChange={(e) => setForm({ ...form, account_number: e.target.value })} inputMode="numeric" />
        </Field>
        <button className="btn-primary md:col-span-2">Add beneficiary</button>
      </form>
      {!items ? <Loading /> : items.length === 0 ? <EmptyState message="No beneficiaries yet — add your first recipient above." /> : (
        <ul className="space-y-3">
          {items.map((person) => (
            <li key={person.id} className="card flex items-center justify-between">
              <span>
                <span className="font-medium text-neutral-800">{person.display_name}</span>{" "}
                <span className="text-sm text-neutral-500">{person.masked_destination} · {person.provider}</span>
              </span>
              <span className="flex items-center gap-2">
                <StatusBadge status={person.status} />
                <button type="button" className="btn-secondary" onClick={() => toggle(person)}>
                  {person.status === "active" ? "Deactivate" : "Reactivate"}
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
