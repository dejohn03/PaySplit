import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeftRight, Bell, Check, ChevronRight, CircleHelp, Download, LockKeyhole, ShieldCheck, Wallet } from "lucide-react";

import { EmptyState, ErrorBox, Field, Loading, StatusBadge } from "../components/common";
import { useAuth } from "../context/AuthContext";
import { authApi, opsApi } from "../services/api";
import { formatDateTime, formatMoney } from "../utils/format";

export default function SettingsPage() {
  const { user, refreshUser, logout } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ full_name: "", timezone: "Africa/Lagos", pay_day: 1, country_code: "NG" });
  const [passwordForm, setPasswordForm] = useState({ current_password: "", new_password: "", confirm_password: "" });
  const [summary, setSummary] = useState(null);
  const [sessions, setSessions] = useState(null);
  const [notifications, setNotifications] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState("");
  const [profileSaving, setProfileSaving] = useState(false);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordError, setPasswordError] = useState("");

  const load = useCallback(async () => {
    setError(null);
    try {
      const [sessionData, notificationData, dashboard] = await Promise.all([
        authApi.sessions(), opsApi.notifications(), opsApi.dashboard(),
      ]);
      setSessions(sessionData);
      setNotifications(notificationData.items || []);
      setSummary(dashboard);
    } catch (err) { setError(err); }
  }, []);

  useEffect(() => {
    if (user) setForm({
      full_name: user.full_name || "",
      timezone: user.timezone || "Africa/Lagos",
      pay_day: user.pay_day || 1,
      country_code: user.country_code || "NG",
    });
  }, [user]);
  useEffect(() => { load(); }, [load]);

  async function onSaveProfile(event) {
    event.preventDefault(); setError(null); setNotice(""); setProfileSaving(true);
    try {
      await authApi.updateMe({ ...form, pay_day: Number(form.pay_day) });
      await refreshUser(); setNotice("Profile details saved.");
    } catch (err) { setError(err); }
    finally { setProfileSaving(false); }
  }

  async function onChangePassword(event) {
    event.preventDefault(); setPasswordError(""); setNotice("");
    if (passwordForm.new_password !== passwordForm.confirm_password) { setPasswordError("The new passwords do not match."); return; }
    if (passwordForm.new_password.length < 8) { setPasswordError("Use at least 8 characters for the new password."); return; }
    setPasswordSaving(true);
    try {
      await authApi.changePassword({ current_password: passwordForm.current_password, new_password: passwordForm.new_password });
      setPasswordForm({ current_password: "", new_password: "", confirm_password: "" });
      await logout().catch(() => {});
      navigate("/login", { replace: true, state: { notice: "Password updated. Sign in again with your new password." } });
    } catch (err) { setPasswordError(err.message || "Could not change password."); }
    finally { setPasswordSaving(false); }
  }

  async function onMarkRead(id) {
    try { await opsApi.markNotificationRead(id); await load(); }
    catch (err) { setError(err); }
  }

  const initials = (user?.full_name || "P").split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase();
  const wallets = summary?.wallets || [];

  return <div className="ps-settings-page">
    <div className="ps-settings-heading"><div><div className="ps-settings-title"><h1>Profile &amp; Settings</h1><p>Keep your personal details and account security up to date.</p></div><div className="ps-settings-crumb"><Link to="/dashboard">Dashboard</Link><span>›</span><b>Profile & Settings</b></div></div><Link className="ps-settings-help-link" to="/help"><CircleHelp size={15} />Help & support</Link></div>
    <ErrorBox error={error} />
    {notice ? <p className="ps-settings-notice" role="status"><Check size={15} />{notice}</p> : null}

    <div className="ps-settings-layout">
      <aside className="ps-settings-sidebar">
        <section className="ps-settings-account-card"><div className="ps-settings-avatar">{initials}</div><div><strong>{user?.full_name || "PaySplit member"}</strong><small>{summary?.kyc_status === "approved" ? "Verified account" : "PaySplit account"}</small></div><div className="ps-settings-account-status"><span>Account ID</span><b>{user?.id ? `${String(user.id).slice(0, 8)}…` : "—"}</b></div><span className="ps-settings-verified"><ShieldCheck size={14} />{summary?.kyc_status === "approved" ? "Verification approved" : "Verification status: available in onboarding"}</span></section>
        <section className="ps-settings-side-card"><h2>My wallets <Link to="/wallets">View all <ChevronRight size={13} /></Link></h2>
          {wallets.length ? <div className="ps-settings-wallet-list">{wallets.slice(0, 4).map((wallet, index) => <Link to="/wallets" key={wallet.wallet_id} className="ps-settings-wallet"><span className={`ps-settings-wallet-icon tone-${index % 3}`}><Wallet size={14} /></span><span><b>{wallet.name}</b><small>{wallet.currency}</small></span><strong>{formatMoney(wallet.balance_minor, wallet.currency)}</strong></Link>)}</div> : <p className="ps-settings-side-empty">No wallets yet. <Link to="/wallets">Create one</Link></p>}
        </section>
        <section className="ps-settings-support-card"><span><CircleHelp size={16} /></span><b>Need help?</b><p>Find answers about your account, wallets and split rules.</p><Link to="/help">Open support <ChevronRight size={13} /></Link></section>
      </aside>

      <div className="ps-settings-content">
        <section className="ps-settings-panel"><div className="ps-settings-panel-heading"><div><h2>Personal details</h2><p>Update the account information PaySplit currently supports.</p></div></div>
          <form onSubmit={onSaveProfile} className="ps-profile-form">
            <Field label="Full name"><input className="input" required maxLength={120} autoComplete="name" value={form.full_name} onChange={(event) => setForm({ ...form, full_name: event.target.value })} /></Field>
            <Field label="Email address"><input className="input" type="email" value={user?.email || ""} readOnly aria-readonly="true" /><small className="ps-settings-field-note">Email is read-only; a verified change flow is not available.</small></Field>
            <Field label="Country code"><input className="input" maxLength={2} value={form.country_code} onChange={(event) => setForm({ ...form, country_code: event.target.value.toUpperCase() })} /></Field>
            <Field label="Phone number"><input className="input" value="Not stored" readOnly aria-readonly="true" /><small className="ps-settings-field-note">Phone editing is unavailable because this profile does not store a phone number.</small></Field>
            <Field label="Time zone"><input className="input" required maxLength={64} value={form.timezone} onChange={(event) => setForm({ ...form, timezone: event.target.value })} placeholder="Africa/Lagos" /></Field>
            <Field label="Expected salary day"><select className="input" value={form.pay_day} onChange={(event) => setForm({ ...form, pay_day: event.target.value })}>{Array.from({ length: 28 }, (_, index) => <option value={index + 1} key={index + 1}>{index + 1}{[1, 21].includes(index + 1) ? "st" : [2, 22].includes(index + 1) ? "nd" : [3, 23].includes(index + 1) ? "rd" : "th"} of each month</option>)}</select></Field>
            <div className="ps-settings-form-actions"><span>Employer and salary amount are not stored in your current profile.</span><button className="ps-settings-save" type="submit" disabled={profileSaving}>{profileSaving ? "Saving…" : "Save changes"}</button></div>
          </form>
        </section>

        <section className="ps-settings-panel"><div className="ps-settings-panel-heading"><div><h2>Security</h2><p>Use a strong password that you do not reuse elsewhere.</p></div><LockKeyhole size={17} /></div>
          {passwordError ? <p className="ps-settings-error" role="alert">{passwordError}</p> : null}
          <form onSubmit={onChangePassword} className="ps-password-form">
            <Field label="Current password"><input className="input" type="password" autoComplete="current-password" required value={passwordForm.current_password} onChange={(event) => setPasswordForm({ ...passwordForm, current_password: event.target.value })} /></Field>
            <Field label="New password"><input className="input" type="password" autoComplete="new-password" minLength={8} maxLength={128} required value={passwordForm.new_password} onChange={(event) => setPasswordForm({ ...passwordForm, new_password: event.target.value })} /></Field>
            <Field label="Confirm new password"><input className="input" type="password" autoComplete="new-password" minLength={8} maxLength={128} required value={passwordForm.confirm_password} onChange={(event) => setPasswordForm({ ...passwordForm, confirm_password: event.target.value })} /></Field>
            <div className="ps-settings-form-actions"><span>All active sessions are revoked after a successful password change.</span><button className="ps-settings-save" type="submit" disabled={passwordSaving}>{passwordSaving ? "Updating…" : "Change password"}</button></div>
          </form>
        </section>

        <section className="ps-settings-panel"><div className="ps-settings-panel-heading"><div><h2>Notifications</h2><p>Recent account updates and security notices.</p></div><Bell size={17} /></div>
          {!notifications ? <Loading message="Loading notifications…" /> : notifications.length ? <div className="ps-settings-notifications">{notifications.slice(0, 5).map((item) => <article key={item.id} className="ps-settings-notification"><span className="ps-settings-notification-icon"><Bell size={14} /></span><span><b>{item.title}</b><small>{item.body || "PaySplit account update"} · {formatDateTime(item.created_at)}</small></span>{!item.read_at ? <button type="button" onClick={() => onMarkRead(item.id)}>Mark read</button> : <StatusBadge status="success" />}</article>)}</div> : <EmptyState message="No notifications yet." />}
        </section>

        <section className="ps-settings-panel"><div className="ps-settings-panel-heading"><div><h2>Active sessions</h2><p>Review devices and revoke sessions you no longer use.</p></div><ArrowLeftRight size={17} /></div>
          {!sessions ? <Loading message="Loading sessions…" /> : sessions.length ? <div className="ps-settings-sessions">{sessions.map((session) => <div key={session.id}><span><b>{session.is_current ? "This session" : "PaySplit session"}</b><small>Started {formatDateTime(session.created_at)} · expires {formatDateTime(session.expires_at)}</small></span>{session.revoked_at ? <StatusBadge status="inactive" /> : <button type="button" onClick={async () => { try { await authApi.revokeSession(session.id); await load(); } catch (err) { setError(err); } }}>Revoke</button>}</div>)}</div> : <EmptyState message="No active sessions." />}
        </section>

        <section className="ps-settings-panel ps-settings-export"><div><h2>Your data</h2><p>Download an export of your PaySplit records.</p></div><button type="button" onClick={() => authApi.exportData().catch(setError)}><Download size={14} />Export my data</button></section>
      </div>
    </div>
  </div>;
}
