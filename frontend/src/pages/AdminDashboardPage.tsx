import React, { useEffect, useState } from 'react';
import {
  Activity,
  Cpu,
  Globe,
  Megaphone,
  ShieldAlert,
  UserCheck,
  Users,
} from 'lucide-react';
import { useI18n } from '../i18n';
import { apiRequest } from '../services/api';

interface AdminOverview {
  stats: {
    total_users: number;
    farmers_count: number;
    total_fields: number;
    total_diagnoses: number;
    total_pests: number;
    pending_expert_reviews: number;
    flagged_community_posts: number;
  };
  model_status: {
    tensorflow_installed: boolean;
    disease_model_loaded: boolean;
    pest_model_loaded: boolean;
    active_mode: string;
    model_version: string;
    confidence_threshold: number;
    supported_disease_classes: string[];
    supported_pest_classes: string[];
    validation_accuracy: number | null;
    note: string;
  };
  inference_telemetry: {
    total_runs: number;
    avg_latency_ms: number;
    error_count: number;
  };
}

interface AdminUser {
  id: number;
  full_name: string;
  email: string;
  role: string;
  is_active: boolean;
  preferred_language: string;
  state: string;
  district: string;
}

interface ExpertQueueItem {
  id: number;
  crop_type: string;
  predicted_label: string;
  confidence_score: number;
  certainty_status: string;
  expert_review_status: string;
  expert_notes: string;
}

interface TranslationItem {
  id: number;
  translation_key: string;
  en: string;
  ta: string;
  ml: string;
  te: string;
  hi: string;
}

export const AdminDashboardPage: React.FC = () => {
  const { t, formatNumber } = useI18n();
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [reviews, setReviews] = useState<ExpertQueueItem[]>([]);
  const [catalogs, setCatalogs] = useState<{
    crops: Array<{ id: number; crop_key: string; is_active: boolean }>;
    diseases: Array<{ id: number; disease_key: string; category: string; is_active: boolean }>;
    articles: Array<{ id: number; slug: string; category: string; is_published: boolean }>;
  } | null>(null);
  const [translations, setTranslations] = useState<TranslationItem[]>([]);
  const [flagged, setFlagged] = useState<Array<{ id: number; title: string; content: string }>>([]);

  const [expertDrafts, setExpertDrafts] = useState<Record<number, string>>({});
  const [trKey, setTrKey] = useState('');
  const [trVals, setTrVals] = useState({ en: '', ta: '', ml: '', te: '', hi: '' });
  const [advTitle, setAdvTitle] = useState('');
  const [advMsg, setAdvMsg] = useState('');
  const [bannerMsg, setBannerMsg] = useState('');

  const loadAdminData = async () => {
    const [ov, us, rv, ct, tr, fl] = await Promise.all([
      apiRequest<AdminOverview>('/admin/overview'),
      apiRequest<AdminUser[]>('/admin/users'),
      apiRequest<ExpertQueueItem[]>('/admin/expert-reviews'),
      apiRequest<{
        crops: Array<{ id: number; crop_key: string; is_active: boolean }>;
        diseases: Array<{ id: number; disease_key: string; category: string; is_active: boolean }>;
        articles: Array<{ id: number; slug: string; category: string; is_published: boolean }>;
      }>('/admin/catalog-summary'),
      apiRequest<TranslationItem[]>('/admin/translations'),
      apiRequest<Array<{ id: number; title: string; content: string }>>('/admin/community/flagged'),
    ]);
    setOverview(ov);
    setUsers(us);
    setReviews(rv);
    setCatalogs(ct);
    setTranslations(tr);
    setFlagged(fl);
  };

  useEffect(() => {
    loadAdminData().catch(() => {});
  }, []);

  const handleResolveExpert = async (id: number) => {
    const notes = (expertDrafts[id] || '').trim();
    if (!notes) return;
    await apiRequest(`/admin/expert-reviews/${id}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ expert_notes: notes }),
    });
    setBannerMsg(`Resolved expert consultation #${id}.`);
    loadAdminData();
  };

  const handleSaveTranslation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trKey.trim()) return;
    await apiRequest('/admin/translations', {
      method: 'POST',
      body: JSON.stringify({ translation_key: trKey.trim(), ...trVals }),
    });
    setTrKey('');
    setTrVals({ en: '', ta: '', ml: '', te: '', hi: '' });
    loadAdminData();
  };

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!advTitle.trim() || !advMsg.trim()) return;
    const res = await apiRequest<{ recipients: number }>('/admin/advisories/broadcast', {
      method: 'POST',
      body: JSON.stringify({ title: advTitle, message: advMsg }),
    });
    setAdvTitle('');
    setAdvMsg('');
    setBannerMsg(`Broadcast sent to ${res.recipients} active farmer account(s).`);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="space-y-1">
        <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
          <ShieldAlert className="w-4 h-4" />
          <span>RBAC Protected Admin Panel</span>
        </div>
        <h1 className="text-3xl font-bold text-slate-900 dark:text-white">{t('admin_title')}</h1>
        <p className="text-sm text-slate-600 dark:text-slate-300">{t('admin_subtitle')}</p>
      </div>

      {bannerMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 text-sm text-emerald-900 dark:text-emerald-100">
          {bannerMsg}
        </div>
      )}

      {/* Overview Stats */}
      {overview && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {[
            { k: 'Users', v: overview.stats.total_users },
            { k: 'Farmers', v: overview.stats.farmers_count },
            { k: 'Fields', v: overview.stats.total_fields },
            { k: 'Diagnoses', v: overview.stats.total_diagnoses },
            { k: 'Pests', v: overview.stats.total_pests },
            { k: 'Expert Queue', v: overview.stats.pending_expert_reviews },
            { k: 'Flagged Posts', v: overview.stats.flagged_community_posts },
          ].map((s, idx) => (
            <div key={idx} className="glass-panel rounded-xl p-4">
              <div className="text-xs text-slate-500">{s.k}</div>
              <div className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-300">{formatNumber(s.v)}</div>
            </div>
          ))}
        </div>
      )}

      {/* AI Model Telemetry */}
      {overview && (
        <div className="glass-panel rounded-2xl p-6 space-y-4">
          <h2 className="font-bold text-lg flex items-center gap-2">
            <Cpu className="w-5 h-5 text-emerald-600" />
            <span>{t('admin_telemetry')}</span>
          </h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-emerald-950/50">
              <div className="text-xs text-slate-500">Active Inference Mode</div>
              <div className="font-bold">{overview.model_status.active_mode}</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-emerald-950/50">
              <div className="text-xs text-slate-500">Model Architecture</div>
              <div className="font-bold text-xs">{overview.model_status.model_version}</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-emerald-950/50">
              <div className="text-xs text-slate-500">Validation Accuracy</div>
              <div className="font-bold">
                {overview.model_status.validation_accuracy != null
                  ? `${(overview.model_status.validation_accuracy * 100).toFixed(1)}%`
                  : 'N/A (No Weights Loaded)'}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-emerald-950/50">
              <div className="text-xs text-slate-500">Runs / Avg Latency / Errors</div>
              <div className="font-bold">
                {overview.inference_telemetry.total_runs} / {overview.inference_telemetry.avg_latency_ms} ms / {overview.inference_telemetry.error_count}
              </div>
            </div>
          </div>
          <p className="text-xs text-slate-500">{overview.model_status.note}</p>
        </div>
      )}

      {/* Expert Consultation Queue & Advisory Broadcast */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 glass-panel rounded-2xl p-6 space-y-4">
          <h2 className="font-bold text-lg flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-emerald-600" />
            <span>{t('admin_expert_queue')}</span>
          </h2>
          {reviews.length === 0 ? (
            <p className="text-sm text-slate-500">{t('no_data')}</p>
          ) : (
            reviews.map((r) => (
              <div key={r.id} className="p-4 rounded-xl bg-slate-50 dark:bg-emerald-950/50 border border-slate-200 dark:border-emerald-800/40 space-y-2 text-sm">
                <div className="flex justify-between">
                  <strong>#{r.id} • {r.crop_type} — {r.predicted_label}</strong>
                  <span className="text-xs font-bold uppercase px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                    {r.expert_review_status}
                  </span>
                </div>
                {r.expert_review_status === 'pending' ? (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Enter agronomy review guidance..."
                      value={expertDrafts[r.id] || ''}
                      onChange={(e) => setExpertDrafts((p) => ({ ...p, [r.id]: e.target.value }))}
                      className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => handleResolveExpert(r.id)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                    >
                      Resolve
                    </button>
                  </div>
                ) : (
                  <p className="text-xs text-emerald-700 dark:text-emerald-300">Note: {r.expert_notes}</p>
                )}
              </div>
            ))
          )}
        </div>

        <form onSubmit={handleBroadcast} className="lg:col-span-5 glass-panel rounded-2xl p-6 space-y-3">
          <h2 className="font-bold text-lg flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-emerald-600" />
            <span>{t('admin_broadcast')}</span>
          </h2>
          <input type="text" required placeholder="Advisory Title" value={advTitle} onChange={(e) => setAdvTitle(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm" />
          <textarea rows={3} required placeholder="Advisory Message for All Farmers..." value={advMsg} onChange={(e) => setAdvMsg(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm" />
          <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold">
            Send Advisory
          </button>
        </form>
      </div>

      {/* Users Table */}
      <div className="glass-panel rounded-2xl p-6 space-y-4">
        <h2 className="font-bold text-lg flex items-center gap-2">
          <Users className="w-5 h-5 text-emerald-600" />
          <span>{t('admin_users')}</span>
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-slate-200 dark:border-emerald-800/40 text-xs uppercase text-slate-500">
                <th className="py-2 pr-3">Name</th>
                <th className="py-2 pr-3">Email</th>
                <th className="py-2 pr-3">Role</th>
                <th className="py-2 pr-3">Lang</th>
                <th className="py-2 pr-3">Region</th>
                <th className="py-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-b border-slate-100 dark:border-emerald-900/30">
                  <td className="py-2.5 pr-3 font-medium">{u.full_name}</td>
                  <td className="py-2.5 pr-3 text-xs">{u.email}</td>
                  <td className="py-2.5 pr-3 uppercase text-xs font-bold">{u.role}</td>
                  <td className="py-2.5 pr-3 uppercase text-xs">{u.preferred_language}</td>
                  <td className="py-2.5 pr-3 text-xs">{u.district}, {u.state}</td>
                  <td className="py-2.5">
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/admin/users/${u.id}/toggle-active`, { method: 'PATCH' });
                        loadAdminData();
                      }}
                      className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                        u.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {u.is_active ? 'Active' : 'Disabled'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Catalog Toggles + Moderation + Translation Overrides */}
      <div className="grid lg:grid-cols-2 gap-6">
        {catalogs && (
          <div className="glass-panel rounded-2xl p-6 space-y-4">
            <h2 className="font-bold text-lg flex items-center gap-2">
              <Activity className="w-5 h-5 text-emerald-600" />
              <span>{t('admin_catalogs')}</span>
            </h2>
            <div className="flex flex-wrap gap-2">
              {catalogs.crops.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={async () => {
                    await apiRequest(`/admin/crops/${c.id}/toggle`, { method: 'PATCH' });
                    loadAdminData();
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                    c.is_active ? 'bg-emerald-50 border-emerald-400 text-emerald-900' : 'opacity-50 border-slate-300'
                  }`}
                >
                  {c.crop_key}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              {catalogs.diseases.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={async () => {
                    await apiRequest(`/admin/diseases/${d.id}/toggle`, { method: 'PATCH' });
                    loadAdminData();
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs border ${
                    d.is_active ? 'bg-teal-50 border-teal-400 text-teal-900' : 'opacity-50 border-slate-300'
                  }`}
                >
                  {d.disease_key}
                </button>
              ))}
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-emerald-800/40 space-y-2">
              <h3 className="font-semibold text-sm">{t('admin_moderation')}</h3>
              {flagged.length === 0 ? (
                <p className="text-xs text-slate-500">No flagged community posts.</p>
              ) : (
                flagged.map((f) => (
                  <div key={f.id} className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-xs flex justify-between items-center gap-2">
                    <div>
                      <strong>{f.title}</strong>
                      <p className="opacity-80">{f.content.slice(0, 90)}</p>
                    </div>
                    <div className="flex gap-1">
                      <button type="button" onClick={async () => { await apiRequest(`/admin/community/${f.id}/moderate?approve=true`, { method: 'POST' }); loadAdminData(); }} className="px-2 py-1 bg-emerald-600 text-white rounded">Approve</button>
                      <button type="button" onClick={async () => { await apiRequest(`/admin/community/${f.id}/moderate?approve=false`, { method: 'POST' }); loadAdminData(); }} className="px-2 py-1 bg-rose-600 text-white rounded">Hide</button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        <form onSubmit={handleSaveTranslation} className="glass-panel rounded-2xl p-6 space-y-3">
          <h2 className="font-bold text-lg flex items-center gap-2">
            <Globe className="w-5 h-5 text-emerald-600" />
            <span>{t('admin_translations')}</span>
          </h2>
          <input type="text" required placeholder="Translation Key (e.g., hero_title)" value={trKey} onChange={(e) => setTrKey(e.target.value)} className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-xs" />
          <div className="grid grid-cols-2 gap-2">
            <input type="text" placeholder="English (en)" value={trVals.en} onChange={(e) => setTrVals((p) => ({ ...p, en: e.target.value }))} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-xs" />
            <input type="text" placeholder="Tamil (ta)" value={trVals.ta} onChange={(e) => setTrVals((p) => ({ ...p, ta: e.target.value }))} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-xs" />
            <input type="text" placeholder="Malayalam (ml)" value={trVals.ml} onChange={(e) => setTrVals((p) => ({ ...p, ml: e.target.value }))} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-xs" />
            <input type="text" placeholder="Telugu (te)" value={trVals.te} onChange={(e) => setTrVals((p) => ({ ...p, te: e.target.value }))} className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-xs" />
            <input type="text" placeholder="Hindi (hi)" value={trVals.hi} onChange={(e) => setTrVals((p) => ({ ...p, hi: e.target.value }))} className="col-span-2 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-xs" />
          </div>
          <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold">
            Save Override
          </button>
          {translations.length > 0 && (
            <div className="text-xs space-y-1 pt-2">
              {translations.map((tr) => (
                <div key={tr.id} className="p-2 rounded bg-slate-50 dark:bg-emerald-950/50">
                  <strong>{tr.translation_key}:</strong> {tr.en || tr.ta}
                </div>
              ))}
            </div>
          )}
        </form>
      </div>
    </div>
  );
};
