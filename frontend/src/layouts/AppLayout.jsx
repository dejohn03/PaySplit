import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowLeftRight,
  BadgeCheck,
  Bell,
  CircleHelp,
  House,
  LayoutDashboard,
  LogOut,
  PieChart,
  Settings,
  Wallet,
  UsersRound,
} from "lucide-react";
import { StatusBadge } from "../components/common";
import { useAuth } from "../context/AuthContext";
import { opsApi } from "../services/api";

const NAV = [
  { to: "/dashboard", label: "Home", end: true, Icon: House },
  { to: "/transactions", label: "History", Icon: ArrowLeftRight },
  { to: "/wallets", label: "Wallets", Icon: Wallet },
  { to: "/beneficiaries", label: "Destinations", Icon: UsersRound },
  { to: "/rules", label: "Split Rules", Icon: PieChart },
];
const SECONDARY = [
  { to: "/verify-identity", label: "Complete onboarding", Icon: BadgeCheck },
  { to: "/settings", label: "Settings", Icon: Settings },
  { to: "/help", label: "Help & support", Icon: CircleHelp },
];

function Brand() {
  return (
    <div className="ps-brand">
      <img className="ps-brand-mark" src="/paysplit-mark.png" alt="" />
      <span>Paysplit</span>
    </div>
  );
}

function NavItems({ items, mobile = false }) {
  return items.map(({ to, label, end, Icon }) => (
    <NavLink
      key={to}
      to={to}
      end={end}
      className={({ isActive }) => `ps-nav-link${isActive ? " is-active" : ""}${mobile ? " ps-nav-mobile-link" : ""}`}
      aria-label={label}
    >
      <Icon aria-hidden="true" />
      <span>{label}</span>
    </NavLink>
  ));
}

export default function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const isKycRoute = location.pathname === "/verify-identity";
  const setupParams = new URLSearchParams(location.search);
  const isSetupRoute = location.pathname === "/dashboard" && (setupParams.get("setup-checklist") === "1" || setupParams.get("setup-dashboard") === "1");
  const [kycStatus, setKycStatus] = useState(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  useEffect(() => {
    let cancelled = false;
    opsApi.kycStatus().then((data) => { if (!cancelled) setKycStatus(data.status); }).catch(() => {});
    return () => { cancelled = true; };
  }, []);
  async function onLogout() {
    await logout();
    navigate("/login");
  }
  const initials = (user?.full_name || user?.email || "?").split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase();

  return (
    <div className="ps-shell">
      {!isKycRoute && !isSetupRoute && <aside className="ps-sidebar">
        <Brand />
        <div className="ps-nav-caption">YOUR MONEY</div>
        <nav className="ps-nav" aria-label="Primary"><NavItems items={NAV} /></nav>
        <div className="ps-nav-caption ps-pref-caption">PREFERENCES</div>
        <nav className="ps-nav" aria-label="Preferences"><NavItems items={SECONDARY} /></nav>
        <div className="ps-side-bottom">
          <div className="ps-help-card">
            <div className="ps-help-icon"><CircleHelp aria-hidden="true" /></div>
            <b>Need a hand?</b>
            <p>We’re here to help you feel in control of your money.</p>
            <button type="button" onClick={() => navigate("/help")}>Visit help centre <span>→</span></button>
          </div>
          <div className="ps-profile">
            <span className="ps-avatar">{initials}</span>
            <span className="ps-profile-copy"><b>{user?.full_name || "Your account"}</b><small>Personal account</small></span>
            <button className="ps-logout" type="button" onClick={onLogout} title="Sign out" aria-label="Sign out"><LogOut /></button>
          </div>
        </div>
      </aside>}

      <div className={`ps-workspace${isKycRoute ? " ps-workspace-kyc" : isSetupRoute ? " ps-workspace-setup" : ""}`}>
        {!isKycRoute && !isSetupRoute && <header className="ps-topbar">
          <button className="ps-mobile-brand" type="button" onClick={() => setMobileOpen((v) => !v)} aria-expanded={mobileOpen} aria-label="Open navigation"><img className="ps-brand-mark" src="/paysplit-mark.png" alt="" /><b>Paysplit</b></button>
          <div className="ps-breadcrumb">My account <span>/</span> <b>Personal</b></div>
          <div className="ps-topbar-actions">
            <span className="ps-current-date">{new Intl.DateTimeFormat("en-NG", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date())}</span>
            <button className="ps-notification-button" onClick={() => navigate("/settings")} type="button" aria-label="Notifications"><Bell /><i /></button>
            <button className="ps-user-button" onClick={() => navigate("/settings")} type="button" aria-label="Profile and settings"><span className="ps-avatar">{initials}</span><span>{user?.full_name || "Account"}</span></button>
          </div>
        </header>}
        {mobileOpen && !isKycRoute && !isSetupRoute ? <div className="ps-mobile-menu"><nav className="ps-nav" aria-label="Mobile menu"><NavItems items={[...NAV, ...SECONDARY]} /></nav>{kycStatus ? <div className="ps-mobile-kyc">Identity status <StatusBadge status={kycStatus} /></div> : null}</div> : null}
        <main className="ps-main"><Outlet context={{ refreshKyc: () => opsApi.kycStatus().then((d) => setKycStatus(d.status)) }} /></main>
      </div>

      {!isKycRoute && !isSetupRoute && <nav className="ps-bottom-nav" aria-label="Primary mobile navigation"><NavItems items={[NAV[0], NAV[1], NAV[3], NAV[4]]} mobile /></nav>}
    </div>
  );
}
