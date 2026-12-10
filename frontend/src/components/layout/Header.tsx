import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { NotificationBell } from '../notifications/NotificationBell';
import {
  Sparkles,
  ExternalLink,
  Github,
  LogOut,
  User as UserIcon,
  Building2,
  ChevronDown,
  ShieldAlert,
  LogIn,
  Menu,
  X,
} from 'lucide-react';

interface HeaderProps {
  onToggleMobileMenu?: () => void;
  mobileMenuOpen?: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  onToggleMobileMenu,
  mobileMenuOpen = false,
}) => {
  const { user, activeOrg, organizations, setActiveOrg, logout } = useAuth();
  const navigate = useNavigate();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [orgDropdownOpen, setOrgDropdownOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDropdownOpen(false);
        setOrgDropdownOpen(false);
      }
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
        setOrgDropdownOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-30 flex h-16 w-full items-center justify-between border-b border-[#E2E8F0] bg-white/95 px-4 sm:px-6 backdrop-blur-md"
    >
      <div className="flex items-center gap-3 sm:gap-5">
        {/* Mobile Sidebar Toggle */}
        {onToggleMobileMenu && (
          <button
            type="button"
            onClick={onToggleMobileMenu}
            className="inline-flex lg:hidden items-center justify-center rounded-lg border border-[#E2E8F0] bg-white p-2 text-[#1E293B] hover:bg-[#F8FAFC] transition-colors"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        )}

        <Link to="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#101C2C] text-[#14B8A6] shadow-xs">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <span className="text-lg font-bold tracking-tight text-[#101C2C]">
              DevFlow <span className="text-[#14B8A6]">AI</span>
            </span>
          </div>
        </Link>

        {/* Organization Selector */}
        {user && organizations.length > 0 && (
          <div className="relative">
            <button
              onClick={() => {
                setOrgDropdownOpen(!orgDropdownOpen);
                setDropdownOpen(false);
              }}
              className="flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs text-[#1E293B] hover:border-slate-300 hover:bg-slate-100/70 transition-colors"
            >
              <Building2 className="h-3.5 w-3.5 text-[#14B8A6]" />
              <span className="font-medium max-w-[110px] sm:max-w-[160px] truncate">
                {activeOrg?.name || 'Select Organization'}
              </span>
              <ChevronDown className="h-3 w-3 text-[#64748B]" />
            </button>

            {orgDropdownOpen && (
              <div className="absolute left-0 mt-2 w-60 rounded-xl border border-[#E2E8F0] bg-white p-1.5 shadow-lg z-40">
                <div className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                  Organizations
                </div>
                {organizations.map((org) => (
                  <button
                    key={org.id}
                    onClick={() => {
                      setActiveOrg(org);
                      setOrgDropdownOpen(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs text-left transition-colors ${
                      activeOrg?.id === org.id
                        ? 'bg-teal-50 text-[#0D9488] font-semibold'
                        : 'text-[#1E293B] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <span className="truncate">{org.name}</span>
                    {org.role && (
                      <span className="text-[9px] font-mono text-[#64748B] ml-2 shrink-0">
                        {org.role}
                      </span>
                    )}
                  </button>
                ))}
                <div className="mt-1 pt-1 border-t border-[#E2E8F0]">
                  <Link
                    to="/onboarding"
                    onClick={() => setOrgDropdownOpen(false)}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium text-[#0D9488] hover:bg-teal-50 transition-colors"
                  >
                    <span>+ New Organization</span>
                  </Link>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex items-center gap-3 sm:gap-4">
        <a
          href="https://github.com"
          target="_blank"
          rel="noreferrer"
          className="hidden sm:flex items-center gap-1.5 text-xs font-medium text-[#64748B] hover:text-[#101C2C] transition-colors"
        >
          <Github className="h-4 w-4" />
          <span>GitHub</span>
          <ExternalLink className="h-3 w-3 text-slate-400" />
        </a>

        <div className="h-4 w-px bg-[#E2E8F0] hidden sm:block" />

        <NotificationBell />

        {user ? (
          <div className="relative">
            <button
              onClick={() => {
                setDropdownOpen(!dropdownOpen);
                setOrgDropdownOpen(false);
              }}
              className="flex items-center gap-2 rounded-lg p-1.5 hover:bg-[#F8FAFC] text-left transition-colors"
            >
              <div className="h-8 w-8 rounded-full bg-[#101C2C] border border-[#1E324B] flex items-center justify-center text-xs font-bold text-[#14B8A6]">
                {user.name
                  .split(' ')
                  .map((n) => n[0])
                  .join('')
                  .toUpperCase() || 'U'}
              </div>
              <div className="hidden sm:block text-left text-xs pr-1">
                <p className="font-semibold text-[#1E293B] flex items-center gap-1">
                  {user.name}
                  {user.isSuperAdmin && <ShieldAlert className="h-3 w-3 text-[#14B8A6]" />}
                </p>
                <p className="text-[10px] text-[#64748B]">{user.email}</p>
              </div>
              <ChevronDown className="h-3 w-3 text-[#64748B]" />
            </button>

            {dropdownOpen && (
              <div className="absolute right-0 mt-2 w-52 rounded-xl border border-[#E2E8F0] bg-white p-1.5 shadow-lg z-40">
                <div className="px-3 py-2 border-b border-[#E2E8F0] text-xs">
                  <p className="font-semibold text-[#1E293B] truncate">{user.name}</p>
                  <p className="text-[10px] text-[#64748B] truncate">{user.email}</p>
                </div>

                <Link
                  to="/profile"
                  onClick={() => setDropdownOpen(false)}
                  className="mt-1 flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-[#1E293B] hover:bg-[#F8FAFC] transition-colors"
                >
                  <UserIcon className="h-3.5 w-3.5 text-[#14B8A6]" />
                  <span>Your Profile</span>
                </Link>

                <button
                  onClick={() => {
                    setDropdownOpen(false);
                    handleLogout();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-[#DC2626] hover:bg-red-50 transition-colors"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <Link
              to="/login"
              className="flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#1E293B] hover:bg-[#F8FAFC] transition-colors"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Sign In</span>
            </Link>
            <Link
              to="/register"
              className="rounded-lg bg-[#14B8A6] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0D9488] transition-colors"
            >
              Get Started
            </Link>
          </div>
        )}
      </div>
    </header>
  );
};
