import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Activity,
  Bell,
  Bot,
  Bug,
  CalendarClock,
  CheckCircle2,
  CloudSun,
  Download,
  FileText,
  GitCompare,
  LayoutDashboard,
  Leaf,
  Plus,
  Settings,
  ShieldAlert,
  Sprout,
  Trash2,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../contexts/AuthContext';
import { useOffline } from '../contexts/OfflineContext';
import { LANGUAGES, useI18n } from '../i18n';
import { apiRequest, downloadAuthenticatedBlob } from '../services/api';
import type {
  DiagnosisRecord,
  FarmItem,
  LanguageCode,
  NotificationItem,
  PestRecord,
  ReminderItem,
  RiskAssessmentItem,
  WeatherObservation,
} from '../types';

type TabId =
  | 'overview'
  | 'farms'
  | 'history'
  | 'pests'
  | 'reports'
  | 'notifications'
  | 'profile';

interface ImpactPayload {
  recorded_metrics: {
    total_fields: number;
    monitored_acres: number;
    total_scans: number;
    healthy_observations: number;
    disease_detections: number;
    pest_detections: number;
    high_risk_assessments: number;
    scans_by_crop: Array<{ crop: string; count: number }>;
  };
  estimated_impact: {
    estimated_crop_loss_prevented_inr: number;
    estimated_pesticide_cost_saved_inr: number;
    estimated_unnecessary_sprays_avoided: number;
    assumptions: string[];
  };
  illustrative_pilot_targets: {
    crop_loss_savings_target_pct: number;
    farmer_income_growth_target_pct: number;
    pesticide_expenditure_reduction_target_pct: number;
    note: string;
  };
}

export const FarmerDashboardPage: React.FC = () => {
  const { user, refreshUser, updateLanguagePreference } = useAuth();
  const { isOnline, pendingCount, syncNow, syncing } = useOffline();
  const { language, t, formatDate, formatNumber } = useI18n();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = (searchParams.get('tab') as TabId) || 'overview';
  const [tab, setTab] = useState<TabId>(initialTab);

  const [farms, setFarms] = useState<FarmItem[]>([]);
  const [history, setHistory] = useState<DiagnosisRecord[]>([]);
  const [pests, setPests] = useState<PestRecord[]>([]);
  const [observations, setObservations] = useState<WeatherObservation[]>([]);
  const [risks, setRisks] = useState<RiskAssessmentItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [reminders, setReminders] = useState<ReminderItem[]>([]);
  const [impact, setImpact] = useState<ImpactPayload | null>(null);

  // Filters & Comparison
  const [histQuery, setHistQuery] = useState('');
  const [histCrop, setHistCrop] = useState('');
  const [histDateFrom, setHistDateFrom] = useState('');
  const [compareIds, setCompareIds] = useState<number[]>([]);
  const [compareData, setCompareData] = useState<DiagnosisRecord[]>([]);

  // Farm / Field creation
  const [farmName, setFarmName] = useState('');
  const [farmLoc, setFarmLoc] = useState('Coimbatore, Tamil Nadu');
  const [farmAcres, setFarmAcres] = useState('2.5');
  const [farmSoil, setFarmSoil] = useState('Red Loam');

  const [targetFarmId, setTargetFarmId] = useState('');
  const [fldName, setFldName] = useState('');
  const [fldCrop, setFldCrop] = useState('tomato');
  const [fldDate, setFldDate] = useState('2026-11-20');
  const [fldAcres, setFldAcres] = useState('1.0');

  // Reminder form
  const [remTitle, setRemTitle] = useState('');
  const [remDate, setRemDate] = useState('2027-01-05');

  // Profile form
  const [profName, setProfName] = useState(user?.full_name || '');
  const [profState, setProfState] = useState(user?.profile?.state || '');
  const [profDistrict, setProfDistrict] = useState(user?.profile?.district || '');
  const [profEmailNotif, setProfEmailNotif] = useState(user?.profile?.notification_email_enabled ?? true);
  const [profInappNotif, setProfInappNotif] = useState(user?.profile?.notification_inapp_enabled ?? true);
  const [profMsg, setProfMsg] = useState('');

  const loadAll = async () => {
    try {
      const [fm, hx, ps, ob, rk, nt, rm, im] = await Promise.all([
        apiRequest<FarmItem[]>('/farms'),
        apiRequest<DiagnosisRecord[]>('/diagnosis/history'),
        apiRequest<PestRecord[]>('/pests/history'),
        apiRequest<WeatherObservation[]>('/monitoring/observations'),
        apiRequest<{ latest_per_field: RiskAssessmentItem[] }>('/risk/overview'),
        apiRequest<{ unread_count: number; items: NotificationItem[] }>('/notifications'),
        apiRequest<ReminderItem[]>('/notifications/reminders'),
        apiRequest<ImpactPayload>('/impact/summary'),
      ]);
      setFarms(fm);
      if (fm.length > 0 && !targetFarmId) setTargetFarmId(String(fm[0].id));
      setHistory(hx);
      setPests(ps);
      setObservations(ob);
      setRisks(rk.latest_per_field || []);
      setNotifications(nt.items || []);
      setUnreadCount(nt.unread_count || 0);
      setReminders(rm);
      setImpact(im);
    } catch {
      // ignore partial offline failures
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    const paramTab = searchParams.get('tab') as TabId | null;
    if (paramTab) setTab(paramTab);
  }, [searchParams]);

  const switchTab = (next: TabId) => {
    setTab(next);
    setSearchParams({ tab: next });
  };

  const handleCreateFarm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!farmName.trim()) return;
    await apiRequest('/farms', {
      method: 'POST',
      body: JSON.stringify({
        name: farmName,
        location_name: farmLoc,
        total_area_acres: Number(farmAcres),
        soil_type: farmSoil,
      }),
    });
    setFarmName('');
    loadAll();
  };

  const handleCreateField = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetFarmId || !fldName.trim()) return;
    await apiRequest('/farms/fields', {
      method: 'POST',
      body: JSON.stringify({
        farm_id: Number(targetFarmId),
        name: fldName,
        crop_type: fldCrop,
        cultivation_date: fldDate,
        area_acres: Number(fldAcres),
      }),
    });
    setFldName('');
    loadAll();
  };

  const handleDeleteFarm = async (id: number) => {
    await apiRequest(`/farms/${id}`, { method: 'DELETE' });
    loadAll();
  };

  const handleDeleteField = async (id: number) => {
    await apiRequest(`/farms/fields/${id}`, { method: 'DELETE' });
    loadAll();
  };

  const handleCompare = async () => {
    if (compareIds.length < 2) return;
    const rows = await apiRequest<DiagnosisRecord[]>(`/diagnosis/compare?ids=${compareIds.join(',')}`);
    setCompareData(rows);
  };

  const handleCreateReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!remTitle.trim()) return;
    await apiRequest('/notifications/reminders', {
      method: 'POST',
      body: JSON.stringify({ title: remTitle, scheduled_for: remDate }),
    });
    setRemTitle('');
    loadAll();
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/auth/me', {
      method: 'PATCH',
      body: JSON.stringify({
        full_name: profName,
        state: profState,
        district: profDistrict,
        notification_email_enabled: profEmailNotif,
        notification_inapp_enabled: profInappNotif,
      }),
    });
    await refreshUser();
    setProfMsg('Profile settings saved.');
  };

  const filteredHistory = history.filter((h) => {
    const q = histQuery.trim().toLowerCase();
    const dt = (h.created_at || '').slice(0, 10);
    return (
      (!histCrop || h.crop_type === histCrop) &&
      (!histDateFrom || dt >= histDateFrom) &&
      (!q || h.predicted_label.toLowerCase().includes(q) || h.crop_type.toLowerCase().includes(q))
    );
  });

  const rec = impact?.recorded_metrics;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 grid lg:grid-cols-12 gap-6">
      {/* Sidebar Navigation (Sections A–J) */}
      <aside className="lg:col-span-3 space-y-4">
        <div className="glass-panel rounded-2xl p-4 space-y-1">
          <div className="px-3 py-2 border-b border-slate-200 dark:border-emerald-800/40 mb-2">
            <div className="font-bold text-slate-900 dark:text-white truncate">{user?.full_name}</div>
            <div className="text-xs text-slate-500 truncate">{user?.email}</div>
          </div>

          {[
            { id: 'overview', label: t('dash_overview'), icon: LayoutDashboard },
            { id: 'farms', label: t('dash_farms'), icon: Sprout },
            { id: 'history', label: t('dash_history'), icon: FileText },
            { id: 'pests', label: t('dash_pests'), icon: Bug },
            { id: 'reports', label: t('dash_reports'), icon: Activity },
            { id: 'notifications', label: `${t('dash_notifications')} (${unreadCount})`, icon: Bell },
            { id: 'profile', label: t('dash_profile'), icon: Settings },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => switchTab(item.id as TabId)}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                tab === item.id
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-emerald-50 dark:hover:bg-emerald-900/30'
              }`}
            >
              <item.icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          ))}

          <div className="pt-3 mt-3 border-t border-slate-200 dark:border-emerald-800/40 space-y-1">
            <Link to="/diagnosis" className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-900/30">
              <Leaf className="w-4 h-4" />
              <span>{t('dash_diagnosis')}</span>
            </Link>
            <Link to="/field-monitoring" className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-900/30">
              <CloudSun className="w-4 h-4" />
              <span>{t('dash_monitoring')}</span>
            </Link>
            <Link to="/risk-assessment" className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-900/30">
              <ShieldAlert className="w-4 h-4" />
              <span>{t('dash_risk')}</span>
            </Link>
            <Link to="/assistant" className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-900/30">
              <Bot className="w-4 h-4" />
              <span>{t('dash_assistant')}</span>
            </Link>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="lg:col-span-9 space-y-6">
        {tab === 'overview' && (
          <div className="space-y-6 animate-fade-up">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {[
                { label: 'Registered Fields', val: rec?.total_fields ?? 0 },
                { label: 'Total Crop Scans', val: rec?.total_scans ?? 0 },
                { label: 'Healthy Scans', val: rec?.healthy_observations ?? 0 },
                { label: 'Disease Detections', val: rec?.disease_detections ?? 0 },
                { label: 'High-Risk Fields', val: rec?.high_risk_assessments ?? 0 },
              ].map((k, idx) => (
                <div key={idx} className="glass-panel rounded-2xl p-4">
                  <div className="text-xs text-slate-500 dark:text-slate-400">{k.label}</div>
                  <div className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-300 mt-1">
                    {formatNumber(k.val)}
                  </div>
                </div>
              ))}
            </div>

            <div className="grid md:grid-cols-2 gap-6">
              <div className="glass-panel rounded-2xl p-5 space-y-3">
                <div className="flex justify-between items-center">
                  <h2 className="font-bold">Recent Diagnosis Reports</h2>
                  <button type="button" onClick={() => switchTab('history')} className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    View All
                  </button>
                </div>
                {history.length === 0 ? (
                  <p className="text-sm text-slate-500">{t('no_data')}</p>
                ) : (
                  history.slice(0, 4).map((d) => (
                    <div key={d.id} className="p-3 rounded-xl bg-slate-50 dark:bg-emerald-950/50 flex justify-between items-center gap-2 text-sm">
                      <div>
                        <div className="font-semibold">{d.predicted_label}</div>
                        <div className="text-xs text-slate-500">{d.crop_type} • {formatDate(d.created_at)}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => downloadAuthenticatedBlob(`/diagnosis/${d.id}/report?language=${language}`, `CropGuard_Report_${d.id}_${language}.pdf`)}
                        className="p-2 rounded-lg bg-emerald-600 text-white"
                        title={t('download_pdf')}
                      >
                        <Download className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>

              <div className="glass-panel rounded-2xl p-5 space-y-3">
                <div className="flex justify-between items-center">
                  <h2 className="font-bold">Recent Notifications & Risk Summary</h2>
                  <button type="button" onClick={() => switchTab('notifications')} className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    Open Inbox
                  </button>
                </div>
                {notifications.slice(0, 4).map((n) => (
                  <div key={n.id} className="p-3 rounded-xl bg-slate-50 dark:bg-emerald-950/50 text-xs space-y-0.5">
                    <div className="font-bold text-slate-800 dark:text-slate-100">{n.title_text}</div>
                    <div className="text-slate-600 dark:text-slate-300">{n.message_text}</div>
                  </div>
                ))}
                {risks.slice(0, 2).map((r) => (
                  <div key={r.id} className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 text-xs flex justify-between">
                    <span><strong>{r.field_name}:</strong> Estimated {r.risk_level}</span>
                    <span>{r.risk_score}/100</span>
                  </div>
                ))}
                {observations.length > 0 && (
                  <div className="text-xs text-slate-500 pt-1">
                    Latest Field Log: {observations[0].temperature_c}°C, {observations[0].humidity_pct}% RH ({observations[0].source})
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {tab === 'farms' && (
          <div className="space-y-6 animate-fade-up">
            <div className="grid md:grid-cols-2 gap-6">
              <form onSubmit={handleCreateFarm} className="glass-panel rounded-2xl p-5 space-y-3">
                <h2 className="font-bold flex items-center gap-2"><Plus className="w-4 h-4" />{t('add_farm')}</h2>
                <input type="text" required placeholder="Farm Name" value={farmName} onChange={(e) => setFarmName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm" />
                <input type="text" required placeholder="Location (District, State)" value={farmLoc} onChange={(e) => setFarmLoc(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm" />
                <div className="grid grid-cols-2 gap-2">
                  <input type="number" step="0.1" placeholder="Area (acres)" value={farmAcres} onChange={(e) => setFarmAcres(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm" />
                  <input type="text" placeholder="Soil Type" value={farmSoil} onChange={(e) => setFarmSoil(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm" />
                </div>
                <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold">{t('save')}</button>
              </form>

              <form onSubmit={handleCreateField} className="glass-panel rounded-2xl p-5 space-y-3">
                <h2 className="font-bold flex items-center gap-2"><Plus className="w-4 h-4" />{t('add_field')}</h2>
                <select value={targetFarmId} onChange={(e) => setTargetFarmId(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm">
                  {farms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input type="text" required placeholder="Field Name" value={fldName} onChange={(e) => setFldName(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm" />
                  <select value={fldCrop} onChange={(e) => setFldCrop(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm">
                    <option value="tomato">Tomato</option>
                    <option value="rice">Rice</option>
                    <option value="chili">Chili</option>
                    <option value="potato">Potato</option>
                    <option value="maize">Maize</option>
                    <option value="cotton">Cotton</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input type="date" value={fldDate} onChange={(e) => setFldDate(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm" />
                  <input type="number" step="0.1" placeholder="Area (acres)" value={fldAcres} onChange={(e) => setFldAcres(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm" />
                </div>
                <button type="submit" disabled={!targetFarmId} className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold disabled:opacity-50">{t('save')}</button>
              </form>
            </div>

            {farms.map((farm) => (
              <div key={farm.id} className="glass-panel rounded-2xl p-5 space-y-3">
                <div className="flex justify-between items-start">
                  <div>
                    <h3 className="font-bold text-lg">{farm.name}</h3>
                    <p className="text-xs text-slate-500">{farm.location_name} • {farm.total_area_acres} acres • {farm.soil_type}</p>
                  </div>
                  <button type="button" onClick={() => handleDeleteFarm(farm.id)} className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  {farm.fields.map((fld) => (
                    <div key={fld.id} className="p-3.5 rounded-xl bg-slate-50 dark:bg-emerald-950/50 border border-slate-200 dark:border-emerald-800/40 flex justify-between items-start">
                      <div className="text-xs space-y-1">
                        <div className="font-bold text-sm">{fld.name}</div>
                        <div>Crop: <span className="uppercase font-semibold">{fld.crop_type}</span> • {fld.growth_stage}</div>
                        <div>Area: {fld.area_acres} ac • Cultivated: {fld.cultivation_date}</div>
                      </div>
                      <button type="button" onClick={() => handleDeleteField(fld.id)} className="text-rose-500 p-1">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'history' && (
          <div className="space-y-5 animate-fade-up">
            <div className="glass-panel rounded-2xl p-4 flex flex-wrap gap-3 items-center justify-between">
              <div className="flex flex-wrap gap-2 flex-1">
                <input type="text" placeholder={t('search_placeholder')} value={histQuery} onChange={(e) => setHistQuery(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm" />
                <select value={histCrop} onChange={(e) => setHistCrop(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm">
                  <option value="">All Crops</option>
                  <option value="tomato">Tomato</option>
                  <option value="rice">Rice</option>
                  <option value="chili">Chili</option>
                  <option value="potato">Potato</option>
                </select>
                <input type="date" value={histDateFrom} onChange={(e) => setHistDateFrom(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm" />
              </div>
              <button
                type="button"
                disabled={compareIds.length < 2}
                onClick={handleCompare}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 dark:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-40"
              >
                <GitCompare className="w-4 h-4" />
                <span>{t('compare_selected')} ({compareIds.length})</span>
              </button>
            </div>

            {compareData.length >= 2 && (
              <div className="glass-panel rounded-2xl p-5 space-y-3 border-2 border-emerald-500/40">
                <div className="flex justify-between items-center">
                  <h3 className="font-bold">Crop Observation Comparison</h3>
                  <button type="button" onClick={() => setCompareData([])} className="text-xs text-slate-500">{t('clear')}</button>
                </div>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {compareData.map((c) => (
                    <div key={c.id} className="p-3 rounded-xl bg-slate-50 dark:bg-emerald-950/60 space-y-2 text-xs">
                      {c.images[0] && <img src={c.images[0].url} alt="" className="w-full h-32 object-cover rounded-lg" />}
                      <div className="font-bold text-sm">{c.predicted_label}</div>
                      <div>{formatDate(c.created_at)}</div>
                      <div>Confidence: {formatNumber(c.confidence_score * 100, { maximumFractionDigits: 1 })}%</div>
                      <div>Severity: {c.severity_level}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-3">
              {filteredHistory.map((d) => {
                const checked = compareIds.includes(d.id);
                return (
                  <div key={d.id} className="glass-panel rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setCompareIds((prev) =>
                            prev.includes(d.id) ? prev.filter((x) => x !== d.id) : [...prev, d.id].slice(0, 3)
                          )
                        }
                      />
                      {d.images[0] && (
                        <img src={d.images[0].url} alt="" className="w-16 h-16 rounded-xl object-cover border" />
                      )}
                      <div>
                        <div className="font-bold text-slate-900 dark:text-white">{d.predicted_label}</div>
                        <div className="text-xs text-slate-500">
                          {d.crop_type} • {formatNumber(d.confidence_score * 100, { maximumFractionDigits: 1 })}% • {d.severity_level} • {formatDate(d.created_at)}
                        </div>
                        <div className="text-[11px] text-amber-700 dark:text-amber-300">
                          {d.is_demo_output ? t('demo_mode_badge') : t('trained_mode_badge')}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => downloadAuthenticatedBlob(`/diagnosis/${d.id}/report?language=${language}`, `CropGuard_Report_${d.id}_${language}.pdf`)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
                    >
                      <Download className="w-4 h-4" />
                      <span>PDF ({language.toUpperCase()})</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'pests' && (
          <div className="space-y-4 animate-fade-up">
            <div className="flex justify-between items-center">
              <h2 className="font-bold text-xl">Pest Detection History</h2>
              <Link to="/pest-detection" className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold">
                New Pest Scan
              </Link>
            </div>
            {pests.length === 0 ? (
              <p className="text-sm text-slate-500">{t('no_data')}</p>
            ) : (
              pests.map((p) => (
                <div key={p.id} className="glass-panel rounded-2xl p-4 flex items-center gap-4">
                  <img src={p.image_url} alt={p.pest_name} className="w-16 h-16 rounded-xl object-cover" />
                  <div>
                    <div className="font-bold">{p.pest_name}</div>
                    <div className="text-xs text-slate-500">{p.crop_type} • {formatDate(p.created_at)}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'reports' && impact && (
          <div className="space-y-6 animate-fade-up">
            <div className="glass-panel rounded-2xl p-6 space-y-4">
              <h2 className="text-xl font-bold">{t('impact_section_title')}</h2>
              <div className="grid sm:grid-cols-3 gap-4">
                <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/60">
                  <div className="text-xs text-slate-500">Est. Crop Loss Prevented (Formula)</div>
                  <div className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-300">
                    ₹{formatNumber(impact.estimated_impact.estimated_crop_loss_prevented_inr)}
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/60">
                  <div className="text-xs text-slate-500">Est. Pesticide Saved (Formula)</div>
                  <div className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-300">
                    ₹{formatNumber(impact.estimated_impact.estimated_pesticide_cost_saved_inr)}
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/60">
                  <div className="text-xs text-slate-500">Monitored Area</div>
                  <div className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-300">
                    {impact.recorded_metrics.monitored_acres} acres
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-emerald-950/40 text-xs space-y-1">
                <strong>Calculation Assumptions (Estimates Only):</strong>
                <ul className="list-disc pl-4">
                  {impact.estimated_impact.assumptions.map((a, i) => <li key={i}>{a}</li>)}
                </ul>
              </div>

              {impact.recorded_metrics.scans_by_crop.length > 0 && (
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={impact.recorded_metrics.scans_by_crop}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="crop" />
                      <YAxis allowDecimals={false} />
                      <Tooltip />
                      <Bar dataKey="count" name="Recorded Scans" fill="#059669" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}

              <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 text-xs text-amber-900 dark:text-amber-200">
                <strong>Illustrative Pilot Targets:</strong> +{impact.illustrative_pilot_targets.crop_loss_savings_target_pct}% crop-loss savings, +{impact.illustrative_pilot_targets.farmer_income_growth_target_pct}% income lift, -{impact.illustrative_pilot_targets.pesticide_expenditure_reduction_target_pct}% pesticide cost — {impact.illustrative_pilot_targets.note}
              </div>
            </div>
          </div>
        )}

        {tab === 'notifications' && (
          <div className="space-y-6 animate-fade-up">
            <div className="glass-panel rounded-2xl p-5 space-y-4">
              <div className="flex justify-between items-center">
                <h2 className="font-bold text-lg">Notifications</h2>
                <button
                  type="button"
                  onClick={async () => {
                    await apiRequest('/notifications/read-all', { method: 'POST' });
                    loadAll();
                  }}
                  className="text-xs font-semibold text-emerald-700 dark:text-emerald-300"
                >
                  Mark All Read
                </button>
              </div>
              {notifications.map((n) => (
                <div
                  key={n.id}
                  className={`p-3.5 rounded-xl border text-sm flex justify-between items-start gap-3 ${
                    n.is_read ? 'opacity-75 bg-slate-50 dark:bg-emerald-950/30 border-slate-200 dark:border-emerald-900' : 'bg-emerald-50/70 dark:bg-emerald-900/30 border-emerald-300'
                  }`}
                >
                  <div>
                    <div className="font-bold">{n.title_text}</div>
                    <div className="text-xs text-slate-600 dark:text-slate-300">{n.message_text}</div>
                    <div className="text-[11px] text-slate-400 mt-1">{formatDate(n.created_at)}</div>
                  </div>
                  {!n.is_read && (
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/notifications/${n.id}/read`, { method: 'POST' });
                        loadAll();
                      }}
                      className="text-xs text-emerald-700 font-semibold"
                    >
                      Read
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="glass-panel rounded-2xl p-5 space-y-4">
              <h2 className="font-bold text-lg flex items-center gap-2">
                <CalendarClock className="w-5 h-5 text-emerald-600" />
                <span>{t('add_reminder')}</span>
              </h2>
              <form onSubmit={handleCreateReminder} className="flex flex-wrap gap-2">
                <input type="text" required placeholder="Inspection task (e.g., Re-check Plot A)" value={remTitle} onChange={(e) => setRemTitle(e.target.value)} className="flex-1 min-w-[200px] px-3 py-2 rounded-lg border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm" />
                <input type="date" value={remDate} onChange={(e) => setRemDate(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm" />
                <button type="submit" className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold">{t('save')}</button>
              </form>
              <div className="space-y-2">
                {reminders.map((r) => (
                  <div key={r.id} className="p-3 rounded-xl bg-slate-50 dark:bg-emerald-950/50 flex justify-between items-center text-sm">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={r.is_completed}
                        onChange={async () => {
                          await apiRequest(`/notifications/reminders/${r.id}/toggle`, { method: 'PATCH' });
                          loadAll();
                        }}
                      />
                      <span className={r.is_completed ? 'line-through opacity-60' : 'font-medium'}>
                        {r.title} ({r.scheduled_for})
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/notifications/reminders/${r.id}`, { method: 'DELETE' });
                        loadAll();
                      }}
                      className="text-rose-500"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'profile' && (
          <div className="glass-panel rounded-2xl p-6 space-y-5 animate-fade-up">
            <h2 className="font-bold text-xl">{t('dash_profile')}</h2>
            <form onSubmit={handleSaveProfile} className="space-y-4 max-w-lg">
              <div>
                <label className="block text-xs font-semibold mb-1">{t('full_name_label')}</label>
                <input type="text" value={profName} onChange={(e) => setProfName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">{t('state_label')}</label>
                  <input type="text" value={profState} onChange={(e) => setProfState(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">{t('district_label')}</label>
                  <input type="text" value={profDistrict} onChange={(e) => setProfDistrict(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{t('preferred_lang_label')}</label>
                <select
                  value={language}
                  onChange={(e) => updateLanguagePreference(e.target.value as LanguageCode)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm"
                >
                  {LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>{l.nativeName} ({l.label})</option>
                  ))}
                </select>
              </div>
              <div className="space-y-2 text-sm">
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={profInappNotif} onChange={(e) => setProfInappNotif(e.target.checked)} />
                  <span>Enable In-App Notifications</span>
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={profEmailNotif} onChange={(e) => setProfEmailNotif(e.target.checked)} />
                  <span>Enable Email Advisories (when SMTP configured)</span>
                </label>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-emerald-950/50 text-xs flex items-center justify-between">
                <span>Connectivity: {isOnline ? t('online_status') : t('offline_status')} • {pendingCount} pending offline item(s)</span>
                {pendingCount > 0 && (
                  <button type="button" onClick={() => syncNow()} disabled={!isOnline || syncing} className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-semibold">
                    {t('sync_now')}
                  </button>
                )}
              </div>

              {profMsg && (
                <div className="text-sm text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{profMsg}</span>
                </div>
              )}

              <button type="submit" className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-bold">
                {t('save')}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
