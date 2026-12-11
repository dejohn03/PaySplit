import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Check, Eye, EyeOff, Star, X } from "lucide-react";
import { ErrorBox } from "../components/common";
import { useAuth } from "../context/AuthContext";

function BrandMark() {
  return <img className="landing-brand-mark" src="/paysplit-mark.png" alt="" />;
}

function AppleIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.7 12.8c0-2.1 1.7-3.1 1.8-3.2-1-1.5-2.6-1.7-3.2-1.7-1.4-.2-2.7.8-3.4.8-.7 0-1.8-.8-2.9-.8-1.5 0-2.9.9-3.7 2.2-1.6 2.8-.4 6.9 1.1 9.1.7 1.1 1.5 2.3 2.6 2.2 1-.1 1.4-.7 2.7-.7 1.2 0 1.6.7 2.7.7 1.1 0 1.8-1 2.5-2.2.8-1.2 1.1-2.4 1.1-2.5-.1 0-2.3-.9-2.3-3.9ZM14.5 6.4c.6-.7 1-1.6.9-2.5-.8 0-1.8.5-2.4 1.2-.5.6-1 1.5-.9 2.4.9.1 1.8-.4 2.4-1.1Z"/></svg>;
}
function PlayIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4.6 3.6c-.4.3-.6.8-.6 1.5v13.8c0 .7.2 1.2.6 1.5l7.5-8.4L4.6 3.6Z"/><path fill="#33a9f4" d="m14 13.8-2.1-1.8 2.1-1.8 4.6 2.6c1.1.6 1.1 1.5 0 2.1L14 17.5l-2.1-1.8 2.1-1.9Z"/><path fill="#f2c94c" d="M4.6 3.6 14 10.2l-2.1 1.8-7.9-8.4Z"/><path fill="#eb5757" d="m4.6 20.4 7.3-8.4 2.1 1.8-9.4 6.6Z"/></svg>;
}

export default function LandingPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [downloadMessage, setDownloadMessage] = useState("");
  const initialPreview = new URLSearchParams(window.location.search).get("preview");
  const [modalMode, setModalMode] = useState(["register", "verify", "welcome"].includes(initialPreview) ? initialPreview : "login");
  const [loginOpen, setLoginOpen] = useState(["login", "register", "verify", "welcome"].includes(initialPreview));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [registerFirstName, setRegisterFirstName] = useState("");
  const [registerLastName, setRegisterLastName] = useState("");
  const [registerContact, setRegisterContact] = useState("");
  const [registerError, setRegisterError] = useState(null);
  const [verificationEmail] = useState(() => new URLSearchParams(window.location.search).get("email") || "olivia@untitledui.com");
  const [verificationCode, setVerificationCode] = useState(() => initialPreview === "verify" ? ["1", "8", "4", "2", "6", "9"] : ["", "", "", "", "", ""]);
  const [verificationNotice, setVerificationNotice] = useState("");
  const [remember, setRemember] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loginError, setLoginError] = useState(null);

  useEffect(() => {
    if (!loginOpen) return undefined;
    const onKeyDown = (event) => { if (event.key === "Escape") setLoginOpen(false); };
    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKeyDown); document.body.style.overflow = previousOverflow; };
  }, [loginOpen]);

  function showDownloadMessage() {
    setDownloadMessage("The PaySplit mobile app is coming soon.");
    window.setTimeout(() => setDownloadMessage(""), 2600);
  }
  async function onLogin(event) {
    event.preventDefault();
    setBusy(true);
    setLoginError(null);
    try {
      await login(email, password);
      setLoginOpen(false);
      navigate("/dashboard");
    } catch (err) {
      setLoginError(err);
    } finally {
      setBusy(false);
    }
  }
  function closeLogin() {
    setLoginOpen(false);
    setLoginError(null);
    setRegisterError(null);
  }
  function openAuthModal(mode) {
    setModalMode(mode);
    setLoginError(null);
    setRegisterError(null);
    setLoginOpen(true);
  }
  function onRegisterDetails(event) {
    event.preventDefault();
    const contact = registerContact.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) {
      setRegisterError("Please enter an email address to continue.");
      return;
    }
    const fullName = `${registerFirstName.trim()} ${registerLastName.trim()}`.trim();
    closeLogin();
    navigate(`/register?full_name=${encodeURIComponent(fullName)}&email=${encodeURIComponent(contact)}`);
  }
  function updateVerificationDigit(index, value) {
    const digit = value.replace(/\D/g, "").slice(-1);
    setVerificationCode((current) => current.map((item, itemIndex) => itemIndex === index ? digit : item));
  }
  function onVerifyEmail(event) {
    event.preventDefault();
    if (verificationCode.join("").length === 6) {
      setVerificationNotice("");
      setModalMode("welcome");
    } else {
      setVerificationNotice("Enter the 6-digit code to continue.");
    }
  }
  function continueFromWelcome(path) {
    closeLogin();
    navigate(path);
  }

  return (
    <main className="landing-page">
      <div className="landing-reference-stage" role="img" aria-label="PaySplit. We automate salary partitions that ignite financial clarity. Download our mobile app or get started."><img src="/landing-reference.png" alt="" /></div>
      <div className="landing-reference-hotspots">
        <Link className="landing-hit landing-hit-brand" to="/" aria-label="PaySplit home" />
        <a className="landing-hit landing-hit-about" href="#about" aria-label="About PaySplit" />
        <a className="landing-hit landing-hit-blog" href="#blog" aria-label="Blog" />
        <a className="landing-hit landing-hit-contact" href="#contact" aria-label="Contact" />
        <button className="landing-hit landing-hit-login" type="button" onClick={() => openAuthModal("login")} aria-label="Login" />
        <button className="landing-hit landing-hit-start" type="button" onClick={() => openAuthModal("register")} aria-label="Get Started" />
        <button className="landing-hit landing-hit-appstore" type="button" onClick={showDownloadMessage} aria-label="Download on the App Store" />
        <button className="landing-hit landing-hit-googleplay" type="button" onClick={showDownloadMessage} aria-label="Download on Google Play" />
        <div className={`landing-reference-toast${downloadMessage ? " is-visible" : ""}`} role="status">{downloadMessage}</div>
      </div>
      <header className="landing-nav">
        <Link to="/" className="landing-brand" aria-label="PaySplit home"><BrandMark /><span>Paysplit</span></Link>
        <nav className="landing-links" aria-label="Main navigation">
          <a href="#about">About PaySplit</a>
          <a href="#blog">Blog</a>
          <a href="#contact">Contact</a>
        </nav>
        <div className="landing-nav-actions"><button type="button" className="landing-login" onClick={() => openAuthModal("login")}>Login <ArrowRight /></button><button type="button" className="landing-get-started" onClick={() => openAuthModal("register")}>Get Started <ArrowRight /></button></div>
      </header>
      <section className="landing-hero" id="about">
        <div className="landing-copy">
          <h1>We automate<br />salary partitions<br />that ignite<br />financial clarity.</h1>
          <div className="landing-store-links" id="download-app">
            <button type="button" className="store-badge" onClick={showDownloadMessage}><AppleIcon /><span><small>Download on the</small><b>App Store</b></span></button>
            <button type="button" className="store-badge" onClick={showDownloadMessage}><PlayIcon /><span><small>Download on the</small><b>Google play</b></span></button>
          </div>
        </div>
        <img className="landing-laptop" src="/laptop-hero.png" alt="PaySplit salary allocation dashboard shown on a laptop" />
        <div className={`landing-download-toast${downloadMessage ? " is-visible" : ""}`} role="status">{downloadMessage}</div>
      </section>
      {loginOpen ? (
        <div className="login-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) closeLogin(); }}>
          <div className={`login-modal-caption${modalMode === "welcome" ? " is-welcome" : ""}`} aria-hidden="true">Modal</div>
          <section className={`login-modal${modalMode !== "login" ? ` is-${modalMode}` : ""}`} role="dialog" aria-modal="true" aria-labelledby="login-title">
            {modalMode !== "welcome" ? <button className="login-modal-close" type="button" aria-label="Close dialog" onClick={closeLogin}><X /></button> : null}
            {modalMode === "welcome" ? (
              <>
                <div className="welcome-hero">
                  <div className="welcome-rays" aria-hidden="true" />
                  <div className="welcome-check"><Check aria-hidden="true" /></div>
                  <h2 id="login-title">Welcome to PaySplit, Paul</h2>
                  <p>Your account and security credentials are confirmed. Let’s personalise your<br className="welcome-desktop-break" /> profile and set up your salary partitions in under 3 minutes.</p>
                </div>
                <div className="welcome-steps">
                  <article className="welcome-step-card"><span className="welcome-step-chip"><Star /> Step 1</span><b>Profile &amp; Identity Verification</b><small>Biometric liveness</small></article>
                  <article className="welcome-step-card"><span className="welcome-step-chip"><Star /> Step 2</span><b>Setup Checklist</b><small>Income, vaults &amp; rules</small></article>
                </div>
                <footer className="welcome-actions"><button type="button" onClick={() => continueFromWelcome("/dashboard")}>Go to Dashboard</button><button type="button" className="welcome-primary" onClick={() => continueFromWelcome("/verify-identity")}>Continue to KYC</button></footer>
              </>
            ) : (
              <>
                <div className="login-modal-brand" aria-hidden="true"><img src="/paysplit-mark.png" alt="" /></div>
                <h2 id="login-title">{modalMode === "register" ? "Create an account" : modalMode === "verify" ? "Please check your email" : "Welcome back!"}</h2>
                <p className="login-modal-subtitle">{modalMode === "register" ? "Enter your email to create account" : modalMode === "verify" ? `We've sent a code to ${verificationEmail}` : "Please enter your details, to log in to your account"}</p>
                {modalMode === "verify" ? (
                  <form className="verify-content" onSubmit={onVerifyEmail}>
                    <div className="verify-code-row" aria-label="Six-digit verification code">
                      {verificationCode.map((digit, index) => <input key={index} aria-label={`Verification digit ${index + 1}`} type="text" inputMode="numeric" autoComplete={index === 0 ? "one-time-code" : "off"} maxLength={1} value={digit} onChange={(event) => updateVerificationDigit(index, event.target.value)} />)}
                    </div>
                    <p className="verify-resend">Didn’t get a code? <button type="button" onClick={() => setVerificationNotice("This email-code preview is not connected to a mail service.")}>Click to resend.</button></p>
                    {verificationNotice ? <p className="verify-notice" role="status">{verificationNotice}</p> : null}
                    <button className="login-confirm verify-submit" type="submit">Verify email</button>
                  </form>
                ) : (
                  <form onSubmit={modalMode === "register" ? onRegisterDetails : onLogin} className={`login-modal-form${modalMode === "register" ? " register-form" : ""}`}>
                    <ErrorBox error={modalMode === "register" ? registerError : loginError} />
                    {modalMode === "register" ? (
                      <>
                        <div className="register-name-row">
                          <label className="login-field"><span>First Name</span><input type="text" autoComplete="given-name" placeholder="Enter first name" value={registerFirstName} onChange={(event) => setRegisterFirstName(event.target.value)} required /></label>
                          <label className="login-field"><span>Last Name</span><input type="text" autoComplete="family-name" placeholder="Enter last name" value={registerLastName} onChange={(event) => setRegisterLastName(event.target.value)} required /></label>
                        </div>
                        <label className="login-field register-contact-field"><span>Email or phone number</span><input type="text" autoComplete="email" inputMode="email" placeholder="Enter your email/phone number" value={registerContact} onChange={(event) => setRegisterContact(event.target.value)} required /></label>
                      </>
                    ) : (
                      <>
                        <label className="login-field"><span>Email</span><input type="email" autoComplete="email" placeholder="Enter your email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
                        <label className="login-field"><span>Password</span><span className="login-password-wrap"><input type={showPassword ? "text" : "password"} autoComplete="current-password" placeholder="••••••" value={password} onChange={(event) => setPassword(event.target.value)} required /><button type="button" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword((value) => !value)}>{showPassword ? <EyeOff /> : <Eye />}</button></span></label>
                        <div className="login-modal-options"><label><input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} /><span>Remember for 30 days</span></label><Link to="/forgot-password" onClick={closeLogin}>Forgot password?</Link></div>
                      </>
                    )}
                    <div className="login-modal-divider" />
                    <button className="login-confirm" type="submit" disabled={busy}>{modalMode === "register" ? "Confirm" : busy ? "Signing in…" : "Confirm"}</button>
                  </form>
                )}
                {modalMode !== "verify" ? <p className="login-modal-footer">{modalMode === "register" ? <>Already have an account? <button type="button" className="login-modal-switch" onClick={() => openAuthModal("login")}>Sign in</button></> : <>Don’t have an account? <button type="button" className="login-modal-switch" onClick={() => openAuthModal("register")}>Create One</button></>}</p> : null}
              </>
            )}
          </section>
        </div>
      ) : null}
    </main>
  );
}
