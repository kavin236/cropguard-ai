import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Globe,
  Menu,
  Moon,
  ShieldCheck,
  Sun,
  Wifi,
  WifiOff,
  X,
  RefreshCw,
  LogOut,
  LayoutDashboard,
  ShieldAlert,
} from 'lucide-react';
import { LANGUAGES, useI18n } from '../i18n';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useOffline } from '../contexts/OfflineContext';
import type { LanguageCode } from '../types';

export const Navbar: React.FC = () => {
  const { language, t } = useI18n();
  const { user, logout, updateLanguagePreference } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { isOnline, pendingCount, syncNow, syncing } = useOffline();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navLinks = [
    { to: '/', label: t('nav_home') },
    { to: '/diagnosis', label: t('nav_diagnosis') },
    { to: '/pest-detection', label: t('nav_pests') },
    { to: '/field-monitoring', label: t('nav_monitoring') },
    { to: '/risk-assessment', label: t('nav_risk') },
    { to: '/assistant', label: t('nav_assistant') },
    { to: '/knowledge', label: t('nav_knowledge') },
    { to: '/community', label: t('nav_community') },
  ];

  const handleLangChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
    await updateLanguagePreference(e.target.value as LanguageCode);
  };

  const handleLogout = async () => {
    await logout();
    setMobileOpen(false);
    navigate('/');
  };

  return (
    <header className="sticky top-0 z-40 border-b border-emerald-900/10 dark:border-emerald-400/10 bg-white/90 dark:bg-[#07150f]/90 backdrop-blur-lg">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
        <Link to="/" className="flex items-center gap-2.5 shrink-0">
          <img src="/logo.svg" alt="CropGuard AI" className="w-9 h-9" />
          <div className="leading-tight">
            <span className="font-bold text-lg text-emerald-950 dark:text-emerald-50 tracking-tight block">
              {t('brand_name')}
            </span>
            <span className="text-[10px] font-medium text-emerald-700 dark:text-emerald-400 uppercase tracking-wider hidden sm:block">
              {t('team_credit')}
            </span>
          </div>
        </Link>

        {/* Desktop Links */}
        <nav className="hidden xl:flex items-center gap-1">
          {navLinks.map((item) => {
            const active = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`px-2.5 py-1.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-emerald-600/10 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-emerald-50 dark:hover:bg-emerald-900/30'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-2">
          {/* Online / Offline sync indicator */}
          <div
            className={`hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${
              isOnline
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-700/50'
                : 'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-700/50'
            }`}
            title={isOnline ? t('online_status') : t('offline_status')}
          >
            {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            <span>{isOnline ? t('online_status') : t('offline_status')}</span>
            {pendingCount > 0 && (
              <button
                type="button"
                onClick={() => syncNow()}
                disabled={!isOnline || syncing}
                className="ml-1 inline-flex items-center gap-1 bg-amber-600 text-white px-2 py-0.5 rounded-full text-[11px] hover:bg-amber-700 disabled:opacity-50"
              >
                <RefreshCw className={`w-3 h-3 ${syncing ? 'animate-spin' : ''}`} />
                {pendingCount}
              </button>
            )}
          </div>

          {/* 5-Language Selector */}
          <div className="relative flex items-center">
            <Globe className="w-4 h-4 text-emerald-700 dark:text-emerald-400 absolute left-2.5 pointer-events-none" />
            <select
              aria-label="Select Language"
              value={language}
              onChange={handleLangChange}
              className="pl-8 pr-3 py-1.5 rounded-lg text-sm font-medium bg-emerald-50/80 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-700/60 text-emerald-950 dark:text-emerald-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.nativeName}
                </option>
              ))}
            </select>
          </div>

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle color theme"
            className="p-2 rounded-lg border border-slate-200 dark:border-emerald-800/60 bg-white dark:bg-emerald-950/60 text-slate-700 dark:text-emerald-200 hover:bg-slate-50 dark:hover:bg-emerald-900/40"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {/* Auth Buttons (Desktop) */}
          <div className="hidden sm:flex items-center gap-2">
            {user ? (
              <>
                <Link
                  to="/dashboard"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700 transition-colors"
                >
                  <LayoutDashboard className="w-4 h-4" />
                  <span>{t('nav_dashboard')}</span>
                </Link>
                {user.role === 'admin' && (
                  <Link
                    to="/admin"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-semibold bg-amber-600 text-white hover:bg-amber-700 transition-colors"
                  >
                    <ShieldAlert className="w-4 h-4" />
                    <span>{t('nav_admin')}</span>
                  </Link>
                )}
                <button
                  type="button"
                  onClick={handleLogout}
                  title={t('nav_logout')}
                  className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-3 py-1.5 rounded-lg text-sm font-semibold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-50 dark:hover:bg-emerald-900/30"
                >
                  {t('nav_login')}
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{t('nav_register')}</span>
                </Link>
              </>
            )}
          </div>

          {/* Mobile Menu Button */}
          <button
            type="button"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label="Toggle Menu"
            className="xl:hidden p-2 rounded-lg border border-slate-200 dark:border-emerald-800/60 text-slate-700 dark:text-slate-200"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="xl:hidden border-t border-emerald-900/10 dark:border-emerald-400/10 bg-white dark:bg-[#07150f] px-4 py-4 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            {navLinks.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={`px-3 py-2.5 rounded-lg text-sm font-medium ${
                  location.pathname === item.to
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-50 dark:bg-emerald-950/60 text-slate-800 dark:text-slate-200'
                }`}
              >
                {item.label}
              </Link>
            ))}
          </div>
          <div className="pt-2 border-t border-slate-200 dark:border-emerald-800/40 flex flex-wrap gap-2">
            {user ? (
              <>
                <Link
                  to="/dashboard"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 text-center px-3 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold"
                >
                  {t('nav_dashboard')}
                </Link>
                {user.role === 'admin' && (
                  <Link
                    to="/admin"
                    onClick={() => setMobileOpen(false)}
                    className="flex-1 text-center px-3 py-2.5 rounded-lg bg-amber-600 text-white text-sm font-semibold"
                  >
                    {t('nav_admin')}
                  </Link>
                )}
                <button
                  type="button"
                  onClick={handleLogout}
                  className="px-4 py-2.5 rounded-lg border border-red-300 text-red-600 text-sm font-semibold"
                >
                  {t('nav_logout')}
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 text-center px-3 py-2.5 rounded-lg border border-emerald-600 text-emerald-700 dark:text-emerald-300 text-sm font-semibold"
                >
                  {t('nav_login')}
                </Link>
                <Link
                  to="/register"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 text-center px-3 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold"
                >
                  {t('nav_register')}
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
