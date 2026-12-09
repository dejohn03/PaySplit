import { useCallback, useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";

import { ErrorBox, Loading, PageHeader, StatusBadge } from "../components/common";
import { opsApi } from "../services/api";

export default function KycPage() {
  const { refreshKyc } = useOutletContext() || {};
  const [status, setStatus] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setStatus(await opsApi.kycStatus());
    } catch (err) {
      setError(err);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function onStart() {
    setBusy(true);
    setError(null);
    try {
      const started = await opsApi.startKyc();
      if (started.redirect_url) {
        window.location.href = started.redirect_url;
        return;
      }
      await load();
      if (refreshKyc) refreshKyc();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  if (!status && !error) return <Loading />;

  return (
    <div>
      <PageHeader title="Verify your identity" subtitle="Complete KYC to unlock beneficiary disbursements. You can configure rules before verifying; wallet allocations work unverified." />
      <ErrorBox error={error} />
      <section className="card max-w-xl">
        <p className="text-sm text-neutral-500">Verification status</p>
        <p className="mt-2 text-lg"><StatusBadge status={status?.status} /></p>
        {status?.provider ? <p className="mt-2 text-sm text-neutral-600">Provider: {status.provider}</p> : null}
        <div className="mt-4 flex gap-2">
          <button type="button" className="btn-primary" disabled={busy} onClick={onStart}>
            {status?.status === "not_started" ? "Start verification" : "Restart verification"}
          </button>
          <button type="button" className="btn-secondary" disabled={busy} onClick={load}>Refresh status</button>
        </div>
        <p className="mt-4 text-sm text-neutral-600">
          Follow the provider-hosted identity and liveness steps. Your status updates automatically when the provider confirms.
        </p>
      </section>
    </div>
  );
}
