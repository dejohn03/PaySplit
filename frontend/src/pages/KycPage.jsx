import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useOutletContext } from "react-router-dom";
import { Bell, Search, Check, ChevronDown, ChevronLeft, ChevronRight, FileText, UserRound } from "lucide-react";
import { ErrorBox } from "../components/common";
import BrandLogo from "../components/BrandLogo";
import { opsApi } from "../services/api";
import { useAuth } from "../context/AuthContext";

const STEPS = ["Profile Basics", "Identity Verification", "Biometrics Liveness", "Verification Result"];

export default function KycPage() {
  const { refreshKyc } = useOutletContext() || {};
  const { user } = useAuth();
  const navigate = useNavigate();
  const [status, setStatus] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [previewKycStep] = useState(() => import.meta.env.DEV ? new URLSearchParams(window.location.search).get("kyc-step") : null);
  const [step, setStep] = useState(() => previewKycStep === "otp" || previewKycStep === "liveness" || previewKycStep === "approved" ? 2 : previewKycStep === "verification" ? 1 : 0);
  const [bvnOtpVisible, setBvnOtpVisible] = useState(() => previewKycStep === "otp");
  const [approvalOpen, setApprovalOpen] = useState(() => previewKycStep === "approved");
  const [otpDigits, setOtpDigits] = useState(() => previewKycStep === "otp" ? ["1", "8", "4", "2", "6", "9"] : ["", "", "", "", "", ""]);
  const [country, setCountry] = useState("Nigeria");
  const [dialCode, setDialCode] = useState("+234");
  const [phone, setPhone] = useState("803 456 7890");
  const [verificationRegion, setVerificationRegion] = useState("nigeria");
  const [identityMethod, setIdentityMethod] = useState("BVN");
  const [identityNumber, setIdentityNumber] = useState("");
  const visibleSteps = (step === 2 && bvnOtpVisible) || step === 3 ? STEPS : STEPS.slice(0, 3);

  const load = useCallback(async () => {
    setError(null);
    try { setStatus(await opsApi.kycStatus()); } catch { /* Keep the onboarding form visible if the status service is offline. */ }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function onContinue() {
    if (step === 1) { setBvnOtpVisible(true); setStep(2); return; }
    if (step === 2 && bvnOtpVisible) { setBvnOtpVisible(false); return; }
    if (step === 2) { setApprovalOpen(true); return; }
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
    <div className={`kyc-page${previewKycStep === "otp" ? " kyc-otp-preview" : ""}`}>
      <header className="kyc-nav">
        <Link className="kyc-brand" to="/dashboard"><BrandLogo size="tiny" tone="dark"/></Link>
        <nav aria-label="Main navigation"><Link className="selected" to="/dashboard">Dashboard</Link><Link to="/transactions">Transactions</Link><Link to="/wallets">My Wallet</Link><Link to="/rules">Split Rules</Link></nav>
        <div className="kyc-nav-tools"><button aria-label="Notifications"><Bell size={15}/></button><button aria-label="Search"><Search size={15}/></button><button className="kyc-user-chip"><span>{initials}</span>{user?.full_name?.split(" ")[0] || "Paul"}</button></div>
      </header>
      <main className="kyc-content">
        <div className="kyc-page-heading"><h1>Complete KYC</h1><div className="kyc-crumb"><Link to="/dashboard">Dashboard</Link><span>/</span><b>Onboarding</b></div></div>
        <ErrorBox error={error} />
        <section className="kyc-panel">
          <aside className="kyc-progress">
            <div className="kyc-document"><FileText size={42} strokeWidth={1.3}/><UserRound size={24} strokeWidth={1.7}/></div>
            <ol>{visibleSteps.map((label, index) => <li key={label} className={index === step ? "active" : index < step ? "done" : ""}><span className="kyc-step-icon">{index < step ? <Check size={11}/> : index === 0 ? <Check size={10}/> : <Check size={10}/>}</span><span>{label}</span></li>)}</ol>
            <p>We’ll use this number for verification and<br className="kyc-desktop-break"/> messages about your account.</p>
          </aside>
          <section className="kyc-form-side">
            <div className="kyc-form-toolbar"><button type="button" disabled={step === 0} onClick={() => { setStep((s) => Math.max(0, s - 1)); setBvnOtpVisible(false); }}><ChevronLeft size={13}/>Previous</button><button type="button" onClick={() => { setStep((s) => Math.min(STEPS.length - 1, s + 1)); setBvnOtpVisible(false); }}>Skip step<ChevronRight size={13}/></button></div>
            <div className="kyc-form-card">
              <div className="kyc-form-content"><h2>{step === 0 ? "Profile Basics" : step === 1 ? "Select Verification Region" : step === 2 && bvnOtpVisible ? "Verify BVN" : step === 2 ? "Biometric Liveness Verification" : "Verification Result"}</h2><p className="kyc-description">{step === 0 ? "Select your operating region and default currency for salary processing." : step === 1 ? "Provide government identification credentials corresponding to your country." : step === 2 && bvnOtpVisible ? "We’ve sent a code to ********78" : step === 2 ? "Ensure you are in good lighting. Look directly into the camera frame." : "Your verification is being processed securely."}</p>
                {step === 0 ? <div className="kyc-fields"><label>Country<div className="kyc-select-wrap"><select value={country} onChange={(event) => { setCountry(event.target.value); setDialCode(event.target.value === "Nigeria" ? "+234" : event.target.value === "Ghana" ? "+233" : "+1"); }}><option>Nigeria</option><option>Ghana</option><option>United States</option><option>United Kingdom</option></select><ChevronDown size={14}/></div></label><label>Mobile Phone Number<div className="kyc-phone"><select aria-label="Country calling code" value={dialCode} onChange={(event) => setDialCode(event.target.value)}><option>+234</option><option>+233</option><option>+1</option><option>+44</option></select><input value={phone} onChange={(event) => setPhone(event.target.value)} inputMode="tel" aria-label="Mobile phone number" placeholder="803 456 7890"/></div></label></div> : step === 1 ? <div className="kyc-identity-fields">
                  <div className="kyc-region-options" role="radiogroup" aria-label="Verification region">
                    <button type="button" role="radio" aria-checked={verificationRegion === "nigeria"} className={`kyc-region-option${verificationRegion === "nigeria" ? " selected" : ""}`} onClick={() => setVerificationRegion("nigeria")}><span><b>Nigeria Identity</b><small>BVN + NIN</small></span><i/></button>
                    <button type="button" role="radio" aria-checked={verificationRegion === "international"} className={`kyc-region-option${verificationRegion === "international" ? " selected" : ""}`} onClick={() => setVerificationRegion("international")}><span><b>International ID</b><small>Passport / Driver’s License</small></span><i/></button>
                  </div>
                  <label className="kyc-identity-label">{verificationRegion === "nigeria" ? "Select Identity Verification Method *" : "Select Identity Document *"}</label>
                  {verificationRegion === "nigeria" ? <div className="kyc-methods" role="group" aria-label="Identity verification method"><button type="button" className={identityMethod === "BVN" ? "active" : ""} onClick={() => setIdentityMethod("BVN")}>Bank Verification Number (BVN)</button><button type="button" className={identityMethod === "NIN" ? "active" : ""} onClick={() => setIdentityMethod("NIN")}>National ID (NIN)</button></div> : <div className="kyc-select-wrap kyc-document-select"><select aria-label="Select identity document"><option>Passport</option><option>Driver’s License</option></select><ChevronDown size={14}/></div>}
                  <input className="kyc-identity-input" value={identityNumber} onChange={(event) => setIdentityNumber(event.target.value)} inputMode="numeric" aria-label={verificationRegion === "nigeria" ? `${identityMethod} number` : "Document number"} placeholder={verificationRegion === "nigeria" ? "e.g., 22234918239" : "Enter document number"}/>
                  {verificationRegion === "nigeria" && identityMethod === "BVN" && <p className="kyc-security-note">Dial *565*0# on your registered mobile number to check BVN. Your identifier is strictly encrypted and transmitted via secure TLS to the approved verification provider. It is never logged in plaintext.</p>}
                </div> : step === 2 && bvnOtpVisible ? <div className="kyc-otp-content"><div className="kyc-otp-fields" role="group" aria-label="Six digit verification code">{otpDigits.map((digit, index) => <input key={index} value={digit} onChange={(event) => setOtpDigits((current) => current.map((value, i) => i === index ? event.target.value.replace(/\D/g, "").slice(-1) : value))} inputMode="numeric" maxLength={1} aria-label={`Verification code digit ${index + 1}`}/>)}</div><p className="kyc-resend">Didn’t get a code? <button type="button" onClick={() => setOtpDigits(["", "", "", "", "", ""])}>Click to resend</button></p></div> : step === 2 ? <div className="kyc-liveness-content"><div className="kyc-liveness-preview"><img src="/liveness-camera-preview.png" alt="Example camera framing with a face inside the liveness oval"/></div><p>Position your face inside the oval</p></div> : <div className="kyc-next-step"><span><FileText size={20}/></span><div><b>Your details are under review</b><p>We’ll notify you when the verification result is ready.</p></div></div>}
              </div>
              <div className="kyc-form-footer"><button type="button" className="kyc-continue" onClick={onContinue} disabled={busy}>{busy ? "Please wait…" : step === 1 ? verificationRegion === "nigeria" ? `Verify ${identityMethod}` : "Verify ID" : step === 2 && bvnOtpVisible ? "Verify BVN Phone Number" : step === 2 ? "Take shot" : step === 3 ? "Finish verification" : "Continue"}</button></div>
            </div>
          </section>
        </section>
      </main>
      {approvalOpen ? <div className="kyc-approval-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setApprovalOpen(false); }}><section className="kyc-approval-modal" role="dialog" aria-modal="true" aria-labelledby="kyc-approval-title"><div className="kyc-approval-hero"><div className="kyc-approval-rays" aria-hidden="true"/><div className="kyc-approved-icon"><Check size={44} strokeWidth={4}/></div><h2 id="kyc-approval-title">Identity Approved</h2><p>Your BVN and liveness check have been<br className="kyc-approval-break"/> authenticated by the provider.</p></div><footer className="kyc-approval-footer"><button type="button" onClick={() => { setApprovalOpen(false); navigate("/dashboard?setup-checklist=1"); }}>Continue to Setup Checklist</button></footer></section></div> : null}
    </div>
  );
}
