import { useEffect, useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";

import {
  ArrowLeftRight,
  BadgeCheck,
  LayoutDashboard,
  LifeBuoy,
  PieChart,
  Settings,
  Sparkles,
  Users,
  Wallet,
} from "lucide-react";

import { StatusBadge } from "../components/common";
import { useAuth } from "../context/AuthContext";
import { opsApi } from "../services/api";

const NAV = [
  { to: "/", label: "Dashboard", end: true, Icon: LayoutDashboard },
  { to: "/rules", label: "Allocations", Icon: PieChart },
  { to: "/wallets", label: "Wallets", Icon: Wallet },
  { to: "/beneficiaries", label: "Beneficiaries", Icon: Users },
  { to: "/transactions", label: "Transactions", Icon: ArrowLeftRight },
  { to: "/verify-identity", label: "Verify Identity", Icon: BadgeCheck },
  { to: "/settings", label: "Settings", Icon: Settings },
  { to: "/help", label: "Help & Support", Icon: LifeBuoy },
];

export default function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [kycStatus, setKycStatus] = useState(null);

  useEffect(() => {
    let cancelled = false;
    opsApi
      .kycStatus()
      .then((data) => {
        if (!cancelled) setKycStatus(data.status);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  async function onLogout() {
    await logout();
    navigate("/login");
  }

  const initials = (user?.full_name || user?.email || "?")
    .split(/\s+/)
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div className="flex min-h-screen">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-72 shrink-0 flex-col bg-gradient-to-b from-ink to-inkdeep text-white md:flex">
        <div className="flex items-center gap-3 px-6 pb-2 pt-7">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent text-lg font-bold shadow-lift">
            ₦
          </span>
          <span>
            <span className="block text-lg font-bold tracking-tight">PaySplit</span>
            <span className="block text-xs text-white/60">Salary splitter</span>
          </span>
        </div>

        <nav className="mt-8 flex flex-col gap-1 px-3" aria-label="Primary">
          {NAV.map(({ to, label, end, Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) => `nav-link ${isActive ? "nav-link-active" : ""}`}
            >
              <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="mt-auto p-4">
          <div className="relative mb-3 overflow-hidden rounded-2xl bg-gradient-to-br from-accent to-accentdark p-4 shadow-lift">
            <div aria-hidden="true" className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full bg-white/15 blur-xl" />
            <p className="relative flex items-center gap-2 text-sm font-bold text-white">
              <Sparkles className="h-4 w-4" aria-hidden="true" /> Take Control of Your Salary
            </p>
            <p className="relative mt-1 text-xs text-white/80">Plan. Allocate. Achieve.</p>
            <NavLink
              to="/rules"
              className="relative mt-3 inline-block rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-accentdark shadow-sm transition hover:bg-emerald-50"
            >
              Get Started
            </NavLink>
          </div>
          <div className="rounded-2xl bg-white/10 p-4 backdrop-blur">
            <p className="text-xs uppercase tracking-wider text-white/50">Verification</p>
            <p className="mt-2">{kycStatus ? <StatusBadge status={kycStatus} /> : <span className="text-sm text-white/60">Loading…</span>}</p>
            <p className="mt-2 text-xs leading-relaxed text-white/60">
              Disbursements unlock once your identity is verified.
            </p>
          </div>
          <div className="mt-4 flex items-center gap-3 px-1">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-xs font-bold">
              {initials}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{user?.full_name || "Account"}</span>
              <span className="block truncate text-xs text-white/50">{user?.email}</span>
            </span>
            <button type="button" onClick={onLogout} className="rounded-lg px-2 py-1 text-xs font-medium text-white/70 hover:bg-white/10 hover:text-white">
              Sign out
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile top bar */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="bg-ink text-white md:hidden">
          <div className="flex items-center justify-between px-4 py-3">
            <span className="text-base font-bold">PaySplit</span>
            <button type="button" onClick={onLogout} className="text-sm text-white/70">Sign out</button>
          </div>
          <nav className="flex gap-1 overflow-x-auto px-3 pb-3" aria-label="Primary mobile">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium ${isActive ? "bg-white/15 text-white" : "text-white/65"}`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
          <Outlet context={{ refreshKyc: () => opsApi.kycStatus().then((d) => setKycStatus(d.status)) }} />
        </main>
      </div>
    </div>
  );
}
