import { useCallback, useEffect, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { Bell, Search, Check, ChevronDown, ChevronLeft, ChevronRight, FileText, UserRound } from "lucide-react";
import { ErrorBox } from "../components/common";
import { opsApi } from "../services/api";
import { useAuth } from "../context/AuthContext";

const STEPS = ["Profile Basics", "Identity Verification", "Biometrics Liveness"];

export default function KycPage() {
  const { refreshKyc } = useOutletContext() || {};
  const { user } = useAuth();
  const [status, setStatus] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const [country, setCountry] = useState("Nigeria");
  const [dialCode, setDialCode] = useState("+234");
  const [phone, setPhone] = useState("803 456 7890");

  const load = useCallback(async () => {
    setError(null);
    try { setStatus(await opsApi.kycStatus()); } catch { /* Keep the onboarding form visible if the status service is offline. */ }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function onContinue() {
    if (step < STEPS.length - 1) { setStep((current) => current + 1); return; }
    setBusy(true); setError(null);
    try {
      const started = await opsApi.startKyc();
      if (started.redirect_url) { window.location.href = started.redirect_url; return; }
      await load();
      if (refreshKyc) refreshKyc();
    } catch (err) { setError(err); } finally { setBusy(false); }
  }

  const initials = (user?.full_name || user?.email || "P").split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase();
  return (
    <div className="kyc-page">
      <header className="kyc-nav">
        <Link className="kyc-brand" to="/dashboard"><span className="kyc-brand-mark"><span /></span><b>Paysplit</b></Link>
        <nav aria-label="Main navigation"><Link className="selected" to="/dashboard">Dashboard</Link><Link to="/transactions">Transactions</Link><Link to="/wallets">My Wallet</Link><Link to="/rules">Split Rules</Link></nav>
        <div className="kyc-nav-tools"><button aria-label="Notifications"><Bell size={15}/></button><button aria-label="Search"><Search size={15}/></button><button className="kyc-user-chip"><span>{initials}</span>{user?.full_name?.split(" ")[0] || "Paul"}</button></div>
      </header>
      <main className="kyc-content">
        <div className="kyc-page-heading"><h1>Complete KYC</h1><div className="kyc-crumb"><Link to="/dashboard">Dashboard</Link><span>/</span><b>Onboarding</b></div></div>
        <ErrorBox error={error} />
        <section className="kyc-panel">
          <aside className="kyc-progress">
            <div className="kyc-document"><FileText size={42} strokeWidth={1.3}/><UserRound size={24} strokeWidth={1.7}/></div>
            <ol>{STEPS.map((label, index) => <li key={label} className={index === step ? "active" : index < step ? "done" : ""}><span className="kyc-step-icon">{index < step ? <Check size={11}/> : index === 0 ? <Check size={10}/> : <Check size={10}/>}</span><span>{label}</span></li>)}</ol>
            <p>We’ll use this number for verification and<br className="kyc-desktop-break"/> messages about your account.</p>
          </aside>
          <section className="kyc-form-side">
            <div className="kyc-form-toolbar"><button type="button" disabled={step === 0} onClick={() => setStep((s) => Math.max(0, s - 1))}><ChevronLeft size={13}/>Previous</button><button type="button" onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}>Skip step<ChevronRight size={13}/></button></div>
            <div className="kyc-form-card">
              <div className="kyc-form-content"><h2>{STEPS[step]}</h2><p className="kyc-description">{step === 0 ? "Select your operating region and default currency for salary processing." : step === 1 ? "We’ll securely verify your identity using an approved document." : "Complete a quick liveness check to confirm it’s really you."}</p>
                {step === 0 ? <div className="kyc-fields"><label>Country<div className="kyc-select-wrap"><select value={country} onChange={(event) => { setCountry(event.target.value); setDialCode(event.target.value === "Nigeria" ? "+234" : event.target.value === "Ghana" ? "+233" : "+1"); }}><option>Nigeria</option><option>Ghana</option><option>United States</option><option>United Kingdom</option></select><ChevronDown size={14}/></div></label><label>Mobile Phone Number<div className="kyc-phone"><select aria-label="Country calling code" value={dialCode} onChange={(event) => setDialCode(event.target.value)}><option>+234</option><option>+233</option><option>+1</option><option>+44</option></select><input value={phone} onChange={(event) => setPhone(event.target.value)} inputMode="tel" aria-label="Mobile phone number" placeholder="803 456 7890"/></div></label></div> : <div className="kyc-next-step"><span><FileText size={20}/></span><div><b>{step === 1 ? "Get your identity document ready" : "Camera and lighting check"}</b><p>{step === 1 ? "You’ll be guided through a secure identity verification." : "Make sure your face is visible and your space is well lit."}</p></div></div>}
              </div>
              <div className="kyc-form-footer"><button type="button" className="kyc-continue" onClick={onContinue} disabled={busy}>{busy ? "Please wait…" : "Continue"}</button></div>
            </div>
          </section>
        </section>
      </main>
    </div>
  );
}
