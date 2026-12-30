import React, { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { KeyRound, LogIn, ShieldCheck, UserPlus } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { LANGUAGES, useI18n } from '../i18n';
import { apiRequest, ApiError } from '../services/api';
import type { LanguageCode } from '../types';

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from || '/dashboard';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError(t('err_required_fields'));
      return;
    }
    setSubmitting(true);
    try {
      const loggedUser = await login(email.trim(), password);
      navigate(loggedUser.role === 'admin' && from === '/dashboard' ? '/admin' : from, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Login failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-14">
      <div className="glass-panel rounded-2xl p-8 space-y-6">
        <div className="text-center space-y-1.5">
          <div className="w-12 h-12 rounded-xl bg-emerald-600 text-white flex items-center justify-center mx-auto">
            <LogIn className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t('login_title')}</h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">{t('login_subtitle')}</p>
        </div>

        {/* Demo Quick-Fill Credentials */}
        <div className="p-3 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/50 space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
            Expo / Evaluation Demo Accounts
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setEmail('farmer@cropguard.ai');
                setPassword('Farmer@2026');
              }}
              className="flex-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-emerald-900 text-xs font-semibold text-emerald-800 dark:text-emerald-100 border border-emerald-200 dark:border-emerald-700"
            >
              {t('demo_farmer_fill')}
            </button>
            <button
              type="button"
              onClick={() => {
                setEmail('admin@cropguard.ai');
                setPassword('Admin@2026');
              }}
              className="flex-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-emerald-900 text-xs font-semibold text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-700"
            >
              {t('demo_admin_fill')}
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-300 text-rose-800 dark:text-rose-200 text-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">{t('email_label')}</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950/60"
            />
          </div>
          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="text-sm font-medium">{t('password_label')}</label>
              <Link to="/forgot-password" className="text-xs text-emerald-700 dark:text-emerald-300 hover:underline">
                {t('forgot_password')}
              </Link>
            </div>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950/60"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-xl bg-emerald-600 text-white font-bold hover:bg-emerald-700 disabled:opacity-50"
          >
            {submitting ? t('loading') : t('nav_login')}
          </button>
        </form>

        <p className="text-center text-sm text-slate-600 dark:text-slate-300">
          {t('no_account')}{' '}
          <Link to="/register" className="font-semibold text-emerald-700 dark:text-emerald-300 hover:underline">
            {t('nav_register')}
          </Link>
        </p>
      </div>
    </div>
  );
};

export const RegisterPage: React.FC = () => {
  const { register } = useAuth();
  const { language, t } = useI18n();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [stateName, setStateName] = useState('Tamil Nadu');
  const [district, setDistrict] = useState('Coimbatore');
  const [village, setVillage] = useState('');
  const [prefLang, setPrefLang] = useState<LanguageCode>(language);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!fullName.trim() || !email.trim() || !password) {
      setError(t('err_required_fields'));
      return;
    }
    if (password.length < 8) {
      setError(t('err_password_len'));
      return;
    }
    setSubmitting(true);
    try {
      await register({
        full_name: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        password,
        preferred_language: prefLang,
        state: stateName.trim(),
        district: district.trim(),
        village: village.trim(),
      });
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto px-4 py-12">
      <div className="glass-panel rounded-2xl p-8 space-y-6">
        <div className="text-center space-y-1.5">
          <div className="w-12 h-12 rounded-xl bg-emerald-600 text-white flex items-center justify-center mx-auto">
            <UserPlus className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t('register_title')}</h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">{t('register_subtitle')}</p>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-300 text-rose-800 dark:text-rose-200 text-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">{t('full_name_label')}</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950/60"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">{t('phone_label')}</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950/60"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">{t('email_label')}</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950/60"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">{t('password_label')}</label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950/60"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">{t('preferred_lang_label')}</label>
              <select
                value={prefLang}
                onChange={(e) => setPrefLang(e.target.value as LanguageCode)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950/60"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.nativeName} ({l.label})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1">{t('state_label')}</label>
              <input
                type="text"
                value={stateName}
                onChange={(e) => setStateName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950/60 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">{t('district_label')}</label>
              <input
                type="text"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950/60 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">{t('village_label')}</label>
              <input
                type="text"
                value={village}
                onChange={(e) => setVillage(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950/60 text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-xl bg-emerald-600 text-white font-bold hover:bg-emerald-700 disabled:opacity-50"
          >
            {submitting ? t('loading') : t('nav_register')}
          </button>
        </form>

        <p className="text-center text-sm text-slate-600 dark:text-slate-300">
          {t('have_account')}{' '}
          <Link to="/login" className="font-semibold text-emerald-700 dark:text-emerald-300 hover:underline">
            {t('nav_login')}
          </Link>
        </p>
      </div>
    </div>
  );
};

export const ForgotPasswordPage: React.FC = () => {
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState('');
  const [devToken, setDevToken] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiRequest<{ message: string; dev_reset_token?: string }>('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
    setMsg(res.message);
    if (res.dev_reset_token) setDevToken(res.dev_reset_token);
  };

  return (
    <div className="max-w-md mx-auto px-4 py-14">
      <div className="glass-panel rounded-2xl p-8 space-y-5">
        <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-bold text-xl">
          <KeyRound className="w-5 h-5" />
          <h1>{t('forgot_password')}</h1>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="email"
            required
            placeholder={t('email_label')}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950/60"
          />
          <button type="submit" className="w-full py-2.5 rounded-xl bg-emerald-600 text-white font-semibold">
            {t('submit')}
          </button>
        </form>
        {msg && <p className="text-sm text-emerald-800 dark:text-emerald-200">{msg}</p>}
        {devToken && (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-xs space-y-2 border border-amber-300">
            <p className="font-semibold">Development Reset Preview (SMTP not configured):</p>
            <Link
              to={`/reset-password?token=${encodeURIComponent(devToken)}`}
              className="inline-flex items-center gap-1 font-bold text-emerald-700 underline"
            >
              <ShieldCheck className="w-4 h-4" />
              Open Reset Password Form
            </Link>
          </div>
        )}
      </div>
    </div>
  );
};

export const ResetPasswordPage: React.FC = () => {
  const { t } = useI18n();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [token, setToken] = useState(params.get('token') || '');
  const [newPassword, setNewPassword] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [err, setErr] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    try {
      await apiRequest('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, new_password: newPassword }),
      });
      setStatusMsg('Password updated! Redirecting to login...');
      setTimeout(() => navigate('/login'), 1200);
    } catch (error) {
      setErr(error instanceof ApiError ? error.message : 'Failed to reset password.');
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-14">
      <div className="glass-panel rounded-2xl p-8 space-y-5">
        <h1 className="text-xl font-bold">{t('reset_password_title')}</h1>
        {err && <p className="text-sm text-rose-600">{err}</p>}
        {statusMsg && <p className="text-sm text-emerald-600">{statusMsg}</p>}
        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="text"
            required
            placeholder="Reset Token"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950/60"
          />
          <input
            type="password"
            required
            minLength={8}
            placeholder={t('password_label')}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950/60"
          />
          <button type="submit" className="w-full py-2.5 rounded-xl bg-emerald-600 text-white font-semibold">
            {t('save')}
          </button>
        </form>
      </div>
    </div>
  );
};
