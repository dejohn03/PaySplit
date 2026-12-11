import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

const INCOME_STEPS = [
  { label: "Income", subtitle: "Salary Info", icon: "/setup-income-step.png" },
  { label: "Wallets", subtitle: "Savings Pocket", icon: "/setup-wallets-step.png" },
  { label: "Recipients", subtitle: "Beneficiary", icon: "/setup-recipients-step.png" },
  { label: "Rules", subtitle: "Split Strategy", icon: "/setup-rules-step.png" },
];
const CHECKLIST_STEPS = [
  INCOME_STEPS[0],
  { label: "Link Account", subtitle: "Payroll Source", icon: "/setup-link-account-step.png" },
  INCOME_STEPS[1], INCOME_STEPS[2], INCOME_STEPS[3],
];

export default function SetupChecklistModal({ onClose, referencePreview = false, initialStep = 0 }) {
  const [step, setStep] = useState(initialStep);
  const [employer, setEmployer] = useState("Talent Nation");
  const [salary, setSalary] = useState("₦850,000");
  const [payday, setPayday] = useState("28th");
  const [paymentMethod, setPaymentMethod] = useState("card");
  const [cardNumber, setCardNumber] = useState("");
  const [expiry, setExpiry] = useState("");
  const [cvv, setCvv] = useState("");
  const [pin, setPin] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [walletName, setWalletName] = useState("");
  const [walletCategory, setWalletCategory] = useState("Emergency");
  const [walletBudget, setWalletBudget] = useState("");
  const [noTargetAmount, setNoTargetAmount] = useState(false);
  const [walletAccent, setWalletAccent] = useState("Green");
  const [recipientBank, setRecipientBank] = useState("");
  const [recipientAccount, setRecipientAccount] = useState("");
  const [recipientCategory, setRecipientCategory] = useState("Emergency");
  const [recipientNarration, setRecipientNarration] = useState("");
  const progressSteps = step === 0 || step === 2 || step === 3 ? INCOME_STEPS : CHECKLIST_STEPS;
  const progressIndex = step === 2 ? 1 : step === 3 ? 2 : step;

  function onSubmit(event) {
    event.preventDefault();
    if (step < CHECKLIST_STEPS.length - 1) setStep((current) => current + 1);
    else onClose();
  }

  const backdropClass = `setup-checklist-backdrop${referencePreview ? " is-reference-preview" : ""}${referencePreview && step === 1 ? " is-link-account-preview" : ""}${referencePreview && step === 2 ? " is-wallets-preview" : ""}${referencePreview && step === 3 ? " is-recipients-preview" : ""}`;
  const modalClass = `setup-checklist-modal${step === 1 ? " is-payment-step" : ""}${step === 2 ? " is-wallet-step" : ""}${step === 3 ? " is-recipient-step" : ""}${referencePreview && step === 1 ? " is-dimmed-reference" : ""}`;
  return (
    <div className={backdropClass} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className={modalClass} role="dialog" aria-modal="true" aria-labelledby="setup-checklist-title">
        <header className="setup-checklist-heading">
          <h2 id="setup-checklist-title">Configure your Salary Partitions</h2>
          <p>Complete 5 steps to activate automated payroll distribution.</p>
        </header>
        <ol className={`setup-checklist-steps${progressSteps.length === 5 ? " is-five" : ""}${step === 2 ? " is-wallet-progress" : ""}${step === 3 ? " is-recipient-progress" : ""}`}>
          {progressSteps.map(({ label, subtitle, icon }, index) => <li key={label} className={index === progressIndex ? "is-current" : index < progressIndex ? "is-complete" : ""}>
            <img className="setup-checklist-icon-image" src={step === 2 ? ["/setup-wallets-income-active.png", "/setup-wallets-wallets-active.png", "/setup-wallets-recipients-idle.png", "/setup-wallets-rules-idle.png"][index] : step === 3 ? ["/setup-wallets-income-active.png", "/setup-wallets-wallets-active.png", "/setup-recipient-recipient-active.png", "/setup-recipient-rules-idle.png"][index] : icon} alt=""/>
            <b>{label}</b><small>{subtitle}</small>
          </li>)}
        </ol>
        <form className={`setup-checklist-form${step === 1 ? " is-payment-step" : ""}${step === 2 ? " is-wallet-step" : ""}${step === 3 ? " is-recipient-step" : ""}`} onSubmit={onSubmit}>
          {step === 0 ? <>
            <h3>Salary Income Source</h3>
            <label className="setup-checklist-employer">Employer<input value={employer} onChange={(event) => setEmployer(event.target.value)} /></label>
            <div className="setup-checklist-row">
              <label>Monthly Salary Amount<div className="setup-checklist-input"><span>₦</span><input value={salary.replace(/^₦\s?/, "")} onChange={(event) => setSalary(`₦${event.target.value}`)} inputMode="decimal" /></div></label>
              <label>Expected Payday Day of Month<select value={payday} onChange={(event) => setPayday(event.target.value)}>{["1st", "5th", "10th", "15th", "20th", "25th", "28th", "Last day"].map((day) => <option key={day}>{day}</option>)}</select></label>
            </div>
          </> : step === 1 ? <>
            <h3>Add a payment method</h3>
            <div className="setup-payment-options" role="radiogroup" aria-label="Payment method">
              <button type="button" role="radio" aria-checked={paymentMethod === "card"} className={`setup-payment-option${paymentMethod === "card" ? " selected" : ""}`} onClick={() => setPaymentMethod("card")}><span className="setup-payment-copy"><b>Link a debit card</b><small>Verify your card with a one time charge of ₦10. It is added to your spending balance.</small></span><i/></button>
              <button type="button" role="radio" aria-checked={paymentMethod === "bank"} className={`setup-payment-option${paymentMethod === "bank" ? " selected" : ""}`} onClick={() => setPaymentMethod("bank")}><span className="setup-payment-copy"><b>Link a bank account</b><small>Set up a direct debit so you can add money straight from your bank account.</small></span><i/></button>
            </div>
            {paymentMethod === "card" ? <div className="setup-card-fields">
              <label className="setup-card-number-label">Enter Card number<div className="setup-card-number"><span className="setup-card-brands" aria-hidden="true"><i/><i/></span><input value={cardNumber} onChange={(event) => setCardNumber(event.target.value)} inputMode="numeric" placeholder="e.g 1234 5678 9012 3456" aria-label="Card number"/></div></label>
              <div className="setup-card-details"><label>Expiry Date<input value={expiry} onChange={(event) => setExpiry(event.target.value)} placeholder="e.g 06/27" aria-label="Expiry date"/></label><label>CVV<input value={cvv} onChange={(event) => setCvv(event.target.value)} placeholder="e.g 123" inputMode="numeric" aria-label="CVV"/></label><label>Enter card PIN<div className="setup-pin-input"><input type={showPin ? "text" : "password"} value={pin} onChange={(event) => setPin(event.target.value)} placeholder="e.g 1234" inputMode="numeric" aria-label="Card PIN"/><button type="button" aria-label={showPin ? "Hide card PIN" : "Show card PIN"} onClick={() => setShowPin((v) => !v)}>{showPin ? <EyeOff/> : <Eye/>}</button></div></label></div>
            </div> : <div className="setup-bank-fields"><label>Bank<select defaultValue=""><option value="" disabled>Select your bank</option><option>Access Bank</option><option>GTBank</option><option>First Bank</option></select></label><label>Account number<input inputMode="numeric" placeholder="Enter account number"/></label></div>}
          </> : step === 2 ? <>
            <h3>Create First Wallet</h3>
            <div className="setup-wallet-fields">
              <div className="setup-wallet-row"><label>Wallet Name *<input value={walletName} onChange={(event) => setWalletName(event.target.value)} placeholder="e.g Children school fees" required /></label><label>Select Category<select value={walletCategory} onChange={(event) => setWalletCategory(event.target.value)}><option>Emergency</option><option>Education</option><option>Travel</option><option>Health</option><option>General</option></select></label></div>
              <div className="setup-wallet-row"><label>Budget Target Amount (₦)<input value={walletBudget} onChange={(event) => setWalletBudget(event.target.value)} placeholder="e.g ₦1,500,000" disabled={noTargetAmount} /></label><label>Accent Color<select value={walletAccent} onChange={(event) => setWalletAccent(event.target.value)}><option>Green</option><option>Blue</option><option>Purple</option><option>Orange</option></select><i className={`setup-wallet-color setup-wallet-color-${walletAccent.toLowerCase()}`} /></label></div>
              <label className="setup-wallet-no-target"><input type="checkbox" checked={noTargetAmount} onChange={(event) => setNoTargetAmount(event.target.checked)} />No Targeted Amount</label>
            </div>
          </> : step === 3 ? <>
            <h3>Create First Recipient/Beneficiary</h3>
            <div className="setup-recipient-card">
              <label>Bank Name *<select value={recipientBank} onChange={(event) => setRecipientBank(event.target.value)} required><option value="" disabled>e.g Access bank</option><option>Access Bank</option><option>GTBank</option><option>First Bank</option><option>Zenith Bank</option></select></label>
              <div className="setup-recipient-row"><label>Account Number (10 Digits)<input value={recipientAccount} onChange={(event) => setRecipientAccount(event.target.value.replace(/\D/g, "").slice(0, 10))} inputMode="numeric" placeholder="e.g 1234567890" required pattern="[0-9]{10}" /></label><label>Select Category<select value={recipientCategory} onChange={(event) => setRecipientCategory(event.target.value)}><option>Emergency</option><option>Family</option><option>Education</option><option>Utilities</option><option>Other</option></select></label></div>
              <div className="setup-recipient-holder" aria-live="polite"><span>Ali Dabbs</span><b>✓</b></div>
              <label>Payment Narration / Reference Note (optional)<input value={recipientNarration} onChange={(event) => setRecipientNarration(event.target.value)} placeholder="e.g., payment for rent" /></label>
            </div>
          </> : <>
            <h3>Choose a Split Strategy</h3>
            <label className="setup-checklist-employer">Rule name<input placeholder="e.g. Monthly split" /></label>
            <div className="setup-checklist-row"><label>Allocation amount<input placeholder="₦0.00" /></label><label>Frequency<select defaultValue="Monthly"><option>Monthly</option><option>Weekly</option></select></label></div>
          </>}
          <footer className="setup-checklist-footer">{step === 2 ? <button type="button" className="setup-skip" onClick={() => setStep(1)}>Go Back</button> : step === 3 ? <button type="button" className="setup-skip" onClick={() => setStep(2)}>Go Back</button> : step === 4 ? <button type="button" className="setup-skip" onClick={() => setStep(3)}>Go Back</button> : <button type="button" className="setup-skip" onClick={onClose}>Skip</button>}<button type="submit" className="setup-next">{step === 0 ? "Next" : step === 1 ? paymentMethod === "card" ? "Link Card" : "Link Bank Account" : step === 3 ? "Create Split Rule" : step === CHECKLIST_STEPS.length - 1 ? "Finish" : "Next"}</button></footer>
        </form>
      </section>
    </div>
  );
}
