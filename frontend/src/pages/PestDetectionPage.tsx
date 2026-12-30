import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Bug, Camera, FlaskConical, ImagePlus, Loader2, ShieldCheck } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useI18n } from '../i18n';
import { apiRequest, ApiError } from '../services/api';
import { CameraModal } from '../components/CameraModal';
import type { FieldItem, PestRecord } from '../types';

export const PestDetectionPage: React.FC = () => {
  const { user } = useAuth();
  const { language, t, formatNumber, formatDate } = useI18n();

  const [crops, setCrops] = useState<Array<{ crop_key: string; name: string }>>([]);
  const [fields, setFields] = useState<FieldItem[]>([]);
  const [cropType, setCropType] = useState('tomato');
  const [fieldId, setFieldId] = useState('');
  const [notes, setNotes] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string>('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [poorMsg, setPoorMsg] = useState('');
  const [result, setResult] = useState<PestRecord | null>(null);

  useEffect(() => {
    apiRequest<{ crops: Array<{ crop_key: string; name: string }> }>(`/knowledge/catalog?language=${language}`)
      .then((d) => setCrops(d.crops || []))
      .catch(() => {});
  }, [language]);

  useEffect(() => {
    if (user) {
      apiRequest<FieldItem[]>('/farms/fields').then(setFields).catch(() => {});
    }
  }, [user]);

  useEffect(() => {
    if (!file) {
      setPreview('');
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const loadSample = async () => {
    const resp = await fetch('/samples/sample-pest-aphid.jpg');
    const blob = await resp.blob();
    setFile(new File([blob], 'sample-pest-aphid.jpg', { type: blob.type || 'image/jpeg' }));
    setCropType('tomato');
    setNotes('Tiny green insects clustered on tender shoots');
    setPoorMsg('');
    setError('');
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setError('Please sign in to analyze pest photos.');
      return;
    }
    if (!file) {
      setError('Please upload or capture a pest photo.');
      return;
    }

    setLoading(true);
    setError('');
    setPoorMsg('');
    setResult(null);

    try {
      const fd = new FormData();
      fd.append('crop_type', cropType);
      if (fieldId) fd.append('field_id', fieldId);
      fd.append('notes', notes);
      fd.append('language', language);
      fd.append('image', file);

      const res = await apiRequest<PestRecord & { message?: string }>(
        '/pests/analyze',
        { method: 'POST', body: fd },
        true
      );
      if (res.status === 'poor_image') {
        setPoorMsg(res.message || t('poor_image_hint'));
      } else {
        setResult(res);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Pest identification failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="space-y-2">
        <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
          <Bug className="w-4 h-4" />
          <span>IPM-Prioritized Pest Identification</span>
        </div>
        <h1 className="text-3xl font-bold text-slate-900 dark:text-white">{t('pest_title')}</h1>
        <p className="text-slate-600 dark:text-slate-300">{t('pest_subtitle')}</p>
      </div>

      <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-700 text-sm text-emerald-950 dark:text-emerald-100 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
        <p>{t('pest_safety_banner')}</p>
      </div>

      {!user && (
        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 flex items-center justify-between gap-3">
          <span className="text-sm">Sign in to run Pest Identification and save IPM records.</span>
          <Link to="/login" className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold">
            {t('nav_login')}
          </Link>
        </div>
      )}

      <form onSubmit={handleAnalyze} className="glass-panel rounded-2xl p-6 space-y-5">
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">{t('step_1')}</label>
            <select
              value={cropType}
              onChange={(e) => setCropType(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950"
            >
              {crops.map((c) => (
                <option key={c.crop_key} value={c.crop_key}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {fields.length > 0 && (
            <div>
              <label className="block text-xs font-semibold mb-1">{t('linked_field_optional')}</label>
              <select
                value={fieldId}
                onChange={(e) => setFieldId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950"
              >
                <option value="">--</option>
                {fields.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="border-2 border-dashed border-emerald-400/50 rounded-2xl p-6 text-center space-y-4">
          <div className="flex flex-wrap justify-center gap-3">
            <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700">
              <ImagePlus className="w-4 h-4" />
              <span>Upload Pest Photo</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => e.target.files?.[0] && setFile(e.target.files[0])}
              />
            </label>
            <button
              type="button"
              onClick={() => setCameraOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-emerald-600 text-emerald-800 dark:text-emerald-200 text-sm font-semibold"
            >
              <Camera className="w-4 h-4" />
              <span>{t('open_camera')}</span>
            </button>
            <button
              type="button"
              onClick={loadSample}
              className="px-4 py-2.5 rounded-xl bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200 text-sm font-semibold"
            >
              {t('pest_sample_btn')}
            </button>
          </div>
          {preview && (
            <img src={preview} alt="Pest preview" className="mx-auto max-h-56 rounded-xl object-cover border border-emerald-500/30" />
          )}
        </div>

        <textarea
          rows={2}
          placeholder={t('extra_notes')}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950/60 text-sm"
        />

        {error && <p className="text-sm text-rose-600">{error}</p>}
        {poorMsg && (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 text-sm flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            <span>{poorMsg}</span>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-emerald-600 text-white font-bold hover:bg-emerald-700 disabled:opacity-50"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{loading ? t('analyzing') : t('pest_analyze_btn')}</span>
          </button>
        </div>
      </form>

      {result && (
        <div className="glass-panel rounded-2xl p-6 space-y-5 animate-fade-up">
          {result.is_demo_output && (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2">
              <FlaskConical className="w-4 h-4 shrink-0" />
              <span>{t('demo_mode_badge')} — {t('demo_mode_notice')}</span>
            </div>
          )}

          <div className="flex flex-col md:flex-row gap-6 items-start">
            <img src={result.image_url} alt={result.pest_name} className="w-full md:w-56 h-44 rounded-xl object-cover border" />
            <div className="flex-1 space-y-2">
              <div className="text-xs text-slate-500">{formatDate(result.created_at)}</div>
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white">{result.pest_name}</h2>
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-semibold">
                  {t('confidence_score')}: {formatNumber(result.confidence_score * 100, { maximumFractionDigits: 1 })}%
                </span>
                <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-800 font-semibold">
                  {t('affected_crops_label')}: {result.affected_crops.join(', ')}
                </span>
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-300 pt-1">
                <strong>{t('potential_damage_label')}:</strong> {result.potential_damage}
              </p>
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-emerald-950/40 border border-slate-200/70 dark:border-emerald-800/40">
              <h3 className="font-semibold text-sm mb-2">{t('symptoms_detected_title')}</h3>
              <ul className="list-disc pl-5 text-sm space-y-1">
                {result.visible_symptoms.map((s, i) => <li key={i}>{s}</li>)}
              </ul>
            </div>
            <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-700/40">
              <h3 className="font-semibold text-sm mb-2">{t('ipm_label')}</h3>
              <ul className="list-decimal pl-5 text-sm space-y-1">
                {result.ipm_recommendations.map((s, i) => <li key={i}>{s}</li>)}
              </ul>
            </div>
          </div>
        </div>
      )}

      <CameraModal open={cameraOpen} onClose={() => setCameraOpen(false)} onCapture={(f) => setFile(f)} />
    </div>
  );
};
