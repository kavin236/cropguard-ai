import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Check, ShieldAlert } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useI18n } from '../i18n';
import { apiRequest } from '../services/api';
import type { FieldItem, RiskAssessmentItem } from '../types';

const RISK_STYLE: Record<string, string> = {
  Normal: 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-900/50 dark:text-emerald-200',
  'Low Risk': 'bg-teal-100 text-teal-800 border-teal-300 dark:bg-teal-900/50 dark:text-teal-200',
  'Moderate Risk': 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-900/50 dark:text-amber-200',
  'High Risk': 'bg-orange-100 text-orange-900 border-orange-400 dark:bg-orange-900/60 dark:text-orange-200',
  'Critical Risk': 'bg-rose-100 text-rose-900 border-rose-400 dark:bg-rose-900/60 dark:text-rose-200',
};

export const RiskAssessmentPage: React.FC = () => {
  const { user } = useAuth();
  const { language, t, formatDate } = useI18n();

  const [fields, setFields] = useState<FieldItem[]>([]);
  const [symptoms, setSymptoms] = useState<Array<{ key: string; label: string }>>([]);
  const [selectedFieldId, setSelectedFieldId] = useState('');
  const [tempC, setTempC] = useState('29');
  const [humidityPct, setHumidityPct] = useState('82');
  const [rainfallMm, setRainfallMm] = useState('10');
  const [pm25, setPm25] = useState('40');
  const [smoke, setSmoke] = useState(false);
  const [selectedSyms, setSelectedSyms] = useState<string[]>([]);
  const [latestPerField, setLatestPerField] = useState<RiskAssessmentItem[]>([]);
  const [history, setHistory] = useState<RiskAssessmentItem[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiRequest<{ symptoms: Array<{ key: string; label: string }> }>(`/knowledge/catalog?language=${language}`)
      .then((d) => setSymptoms(d.symptoms || []))
      .catch(() => {});
  }, [language]);

  const loadData = async () => {
    if (!user) return;
    const [flds, riskData] = await Promise.all([
      apiRequest<FieldItem[]>('/farms/fields'),
      apiRequest<{ latest_per_field: RiskAssessmentItem[]; history: RiskAssessmentItem[] }>('/risk/overview'),
    ]);
    setFields(flds);
    if (flds.length > 0 && !selectedFieldId) setSelectedFieldId(String(flds[0].id));
    setLatestPerField(riskData.latest_per_field || []);
    setHistory(riskData.history || []);
  };

  useEffect(() => {
    loadData().catch(() => {});
  }, [user]);

  const handleEvaluate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFieldId) return;
    setSubmitting(true);
    try {
      await apiRequest<RiskAssessmentItem>('/risk/evaluate', {
        method: 'POST',
        body: JSON.stringify({
          field_id: Number(selectedFieldId),
          temperature_c: Number(tempC),
          humidity_pct: Number(humidityPct),
          rainfall_mm: Number(rainfallMm),
          pm25_ugm3: Number(pm25),
          smoke_observed: smoke,
          observed_symptoms: selectedSyms,
          language,
        }),
      });
      await loadData();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="space-y-1.5">
        <h1 className="text-3xl font-bold text-slate-900 dark:text-white">{t('risk_title')}</h1>
        <p className="text-slate-600 dark:text-slate-300">{t('risk_subtitle')}</p>
      </div>

      <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-sm text-amber-950 dark:text-amber-100 flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
        <p>{t('risk_separation_notice')}</p>
      </div>

      {!user ? (
        <div className="glass-panel rounded-2xl p-6 flex items-center justify-between">
          <span>Sign in to run multi-field risk assessments across your farms.</span>
          <Link to="/login" className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold">
            {t('nav_login')}
          </Link>
        </div>
      ) : (
        <>
          <form onSubmit={handleEvaluate} className="glass-panel rounded-2xl p-6 space-y-5">
            <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Field</label>
                <select
                  value={selectedFieldId}
                  onChange={(e) => setSelectedFieldId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm"
                >
                  {fields.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.crop_type})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{t('temperature_c')}</label>
                <input type="number" step="0.5" value={tempC} onChange={(e) => setTempC(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{t('humidity_pct')}</label>
                <input type="number" value={humidityPct} onChange={(e) => setHumidityPct(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{t('rainfall_mm')}</label>
                <input type="number" step="0.5" value={rainfallMm} onChange={(e) => setRainfallMm(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{t('pm25_label')}</label>
                <input type="number" value={pm25} onChange={(e) => setPm25(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm" />
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" checked={smoke} onChange={(e) => setSmoke(e.target.checked)} />
              <span>{t('smoke_observed_label')}</span>
            </label>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {symptoms.map((sym) => {
                const active = selectedSyms.includes(sym.key);
                return (
                  <button
                    key={sym.key}
                    type="button"
                    onClick={() =>
                      setSelectedSyms((prev) =>
                        prev.includes(sym.key) ? prev.filter((x) => x !== sym.key) : [...prev, sym.key]
                      )
                    }
                    className={`px-3 py-2 rounded-xl border text-xs font-medium flex items-center gap-1.5 ${
                      active ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white dark:bg-emerald-950/60 border-slate-200 dark:border-emerald-800'
                    }`}
                  >
                    <Check className={`w-3.5 h-3.5 ${active ? 'opacity-100' : 'opacity-20'}`} />
                    <span>{sym.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting || !selectedFieldId}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 text-white font-semibold hover:bg-emerald-700 disabled:opacity-50"
              >
                <ShieldAlert className="w-4 h-4" />
                <span>{submitting ? t('loading') : t('evaluate_risk_btn')}</span>
              </button>
            </div>
          </form>

          {/* Latest Risk Cards across Fields */}
          <div className="grid md:grid-cols-2 gap-5">
            {latestPerField.map((r) => (
              <div key={r.id} className="glass-panel rounded-2xl p-6 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-xs uppercase font-semibold text-slate-500">
                      Estimated Field Risk • {r.crop_type}
                    </span>
                    <h3 className="text-xl font-bold text-slate-900 dark:text-white">{r.field_name}</h3>
                  </div>
                  <span className={`px-3 py-1 rounded-full text-xs font-bold border ${RISK_STYLE[r.risk_level] || RISK_STYLE.Normal}`}>
                    {r.risk_level} ({r.risk_score}/100)
                  </span>
                </div>
                <p className="text-sm text-slate-700 dark:text-slate-300">{r.explanation}</p>
                <div className="space-y-1.5">
                  <div className="text-xs font-bold uppercase text-slate-500">{t('contributing_title')}</div>
                  <ul className="text-xs space-y-1 list-disc pl-4 text-slate-600 dark:text-slate-300">
                    {r.contributing_factors.map((f, i) => (
                      <li key={i}>{f.detail} (+{f.impact})</li>
                    ))}
                  </ul>
                </div>
                <div className="space-y-1.5">
                  <div className="text-xs font-bold uppercase text-emerald-700 dark:text-emerald-300">{t('prevention_title')}</div>
                  <ul className="text-xs space-y-1 list-decimal pl-4 text-slate-700 dark:text-slate-200">
                    {r.preventive_actions.map((a, i) => <li key={i}>{a}</li>)}
                  </ul>
                </div>
                <div className="text-xs font-semibold text-amber-700 dark:text-amber-300 pt-2 border-t border-slate-200/70 dark:border-emerald-800/40">
                  {t('reinspection_label')}: {r.suggested_reinspection_date} ({r.reinspection_days}d) • {formatDate(r.created_at)}
                </div>
              </div>
            ))}
          </div>

          {history.length > 0 && (
            <div className="glass-panel rounded-2xl p-6 space-y-3">
              <h2 className="font-bold text-lg">Risk Assessment History</h2>
              <div className="space-y-2">
                {history.slice(0, 10).map((h) => (
                  <div key={h.id} className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 dark:bg-emerald-950/40 text-sm">
                    <div>
                      <strong>{h.field_name}</strong> ({h.crop_type}) — {formatDate(h.created_at)}
                    </div>
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${RISK_STYLE[h.risk_level] || ''}`}>
                      {h.risk_level} ({h.risk_score}/100)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
