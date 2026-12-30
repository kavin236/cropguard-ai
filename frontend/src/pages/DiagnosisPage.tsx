import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Camera,
  Check,
  ImagePlus,
  Leaf,
  Loader2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useI18n } from '../i18n';
import { apiRequest, ApiError } from '../services/api';
import { CameraModal } from '../components/CameraModal';
import { DiagnosisReportView } from '../components/DiagnosisReportView';
import type { DiagnosisRecord, FieldItem } from '../types';

interface CatalogPayload {
  crops: Array<{ crop_key: string; name: string }>;
  symptoms: Array<{ key: string; label: string }>;
}

export const DiagnosisPage: React.FC = () => {
  const { user } = useAuth();
  const { language, t } = useI18n();

  const [catalog, setCatalog] = useState<CatalogPayload>({ crops: [], symptoms: [] });
  const [fields, setFields] = useState<FieldItem[]>([]);
  const [cropType, setCropType] = useState('tomato');
  const [fieldId, setFieldId] = useState<string>('');
  const [files, setFiles] = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [tempC, setTempC] = useState('28');
  const [humidityPct, setHumidityPct] = useState('78');
  const [rainfallMm, setRainfallMm] = useState('4');
  const [soilCond, setSoilCond] = useState('Moist');
  const [growthStage, setGrowthStage] = useState('Vegetative');
  const [selectedSymptoms, setSelectedSymptoms] = useState<string[]>([]);
  const [notes, setNotes] = useState('');

  const [cameraOpen, setCameraOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [poorImageMsg, setPoorImageMsg] = useState<{ message: string; issues: string[] } | null>(null);
  const [result, setResult] = useState<DiagnosisRecord | null>(null);

  useEffect(() => {
    apiRequest<CatalogPayload>(`/knowledge/catalog?language=${language}`)
      .then(setCatalog)
      .catch(() => {});
  }, [language]);

  useEffect(() => {
    if (user) {
      apiRequest<FieldItem[]>('/farms/fields')
        .then(setFields)
        .catch(() => {});
    }
  }, [user]);

  useEffect(() => {
    const urls = files.map((f) => URL.createObjectURL(f));
    setPreviews(urls);
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, [files]);

  const addFiles = (incoming: FileList | File[]) => {
    const next = [...files, ...Array.from(incoming)].slice(0, 5);
    setFiles(next);
    setPoorImageMsg(null);
    setError('');
  };

  const loadSample = async (url: string, filename: string, targetCrop: string, syms: string[]) => {
    try {
      const resp = await fetch(url);
      const blob = await resp.blob();
      const f = new File([blob], filename, { type: blob.type || 'image/jpeg' });
      setFiles([f]);
      setCropType(targetCrop);
      setSelectedSymptoms(syms);
      setPoorImageMsg(null);
      setError('');
    } catch {
      setError('Could not load sample leaf image.');
    }
  };

  const toggleSymptom = (key: string) => {
    setSelectedSymptoms((prev) =>
      prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setError('Please sign in first to run and save AI crop diagnoses.');
      return;
    }
    if (files.length === 0) {
      setError('Please upload or capture at least one crop leaf image.');
      return;
    }

    setSubmitting(true);
    setError('');
    setPoorImageMsg(null);
    setResult(null);

    try {
      const formData = new FormData();
      formData.append('crop_type', cropType);
      if (fieldId) formData.append('field_id', fieldId);
      formData.append('temperature_c', tempC);
      formData.append('humidity_pct', humidityPct);
      formData.append('rainfall_mm', rainfallMm);
      formData.append('soil_condition', soilCond);
      formData.append('growth_stage', growthStage);
      formData.append('symptoms_json', JSON.stringify(selectedSymptoms));
      formData.append('notes', notes);
      formData.append('language', language);
      files.forEach((f) => formData.append('images', f));

      const res = await apiRequest<DiagnosisRecord & { quality_issues?: string[]; message?: string }>(
        '/diagnosis/analyze',
        { method: 'POST', body: formData },
        true
      );

      if (res.status === 'poor_image') {
        setPoorImageMsg({
          message: res.message || t('poor_image_hint'),
          issues: res.quality_issues || [],
        });
      } else {
        setResult(res);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Analysis failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="space-y-2">
        <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
          <Leaf className="w-4 h-4" />
          <span>Multi-Image OpenCV + TensorFlow Pipeline</span>
        </div>
        <h1 className="text-3xl font-bold text-slate-900 dark:text-white">{t('diag_title')}</h1>
        <p className="text-slate-600 dark:text-slate-300">{t('diag_subtitle')}</p>
      </div>

      {!user && (
        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-amber-950 dark:text-amber-100">
            Sign in with your Farmer account (or use the quick Demo Farmer fill on Login) to save diagnoses & generate PDF reports.
          </p>
          <Link
            to="/login"
            className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700"
          >
            {t('nav_login')}
          </Link>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Step 1: Select Crop */}
        <div className="glass-panel rounded-2xl p-6 space-y-4">
          <h2 className="font-bold text-lg text-emerald-900 dark:text-emerald-200">{t('step_1')}</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <select
                aria-label={t('step_1')}
                value={cropType}
                onChange={(e) => setCropType(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950"
              >
                {catalog.crops.length > 0 ? (
                  catalog.crops.map((c) => (
                    <option key={c.crop_key} value={c.crop_key}>
                      {c.name}
                    </option>
                  ))
                ) : (
                  <>
                    <option value="tomato">Tomato</option>
                    <option value="rice">Rice (Paddy)</option>
                    <option value="potato">Potato</option>
                    <option value="chili">Chili Pepper</option>
                  </>
                )}
              </select>
            </div>
            {fields.length > 0 && (
              <div>
                <select
                  aria-label={t('linked_field_optional')}
                  value={fieldId}
                  onChange={(e) => {
                    setFieldId(e.target.value);
                    const matched = fields.find((f) => String(f.id) === e.target.value);
                    if (matched) {
                      setCropType(matched.crop_type);
                      setGrowthStage(matched.growth_stage);
                      setSoilCond(matched.soil_condition);
                    }
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950"
                >
                  <option value="">{t('linked_field_optional')}</option>
                  {fields.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.crop_type})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>

        {/* Step 2: Upload / Capture Multiple Leaf Images */}
        <div className="glass-panel rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-bold text-lg text-emerald-900 dark:text-emerald-200">{t('step_2')}</h2>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  loadSample('/samples/sample-leaf-blight.jpg', 'sample-leaf-blight.jpg', 'tomato', ['brown_spots', 'yellowing_leaves'])
                }
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200 hover:opacity-90"
              >
                {t('load_sample_blight')}
              </button>
              <button
                type="button"
                onClick={() =>
                  loadSample('/samples/sample-leaf-healthy.jpg', 'sample-leaf-healthy.jpg', 'rice', [])
                }
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200 hover:opacity-90"
              >
                {t('load_sample_healthy')}
              </button>
            </div>
          </div>

          <div className="border-2 border-dashed border-emerald-400/50 rounded-2xl p-6 text-center space-y-4 bg-emerald-50/40 dark:bg-emerald-950/30">
            <p className="text-sm text-slate-600 dark:text-slate-300">{t('upload_hint')}</p>
            <div className="flex flex-wrap justify-center gap-3">
              <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700">
                <ImagePlus className="w-4 h-4" />
                <span>Upload Leaf Photo(s)</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  className="hidden"
                  onChange={(e) => e.target.files && addFiles(e.target.files)}
                />
              </label>

              <button
                type="button"
                onClick={() => setCameraOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-emerald-600 text-emerald-800 dark:text-emerald-200 text-sm font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-900/30"
              >
                <Camera className="w-4 h-4" />
                <span>{t('open_camera')}</span>
              </button>
            </div>

            {previews.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-3">
                {previews.map((src, idx) => (
                  <div key={idx} className="relative rounded-xl overflow-hidden border border-emerald-500/30 group">
                    <img src={src} alt={`Leaf ${idx + 1}`} className="w-full h-28 object-cover" />
                    <button
                      type="button"
                      onClick={() => setFiles(files.filter((_, i) => i !== idx))}
                      className="absolute top-1.5 right-1.5 p-1 rounded-full bg-black/60 text-white hover:bg-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Step 3: Field Conditions */}
        <div className="glass-panel rounded-2xl p-6 space-y-4">
          <h2 className="font-bold text-lg text-emerald-900 dark:text-emerald-200">{t('step_3')}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">{t('temperature_c')}</label>
              <input
                type="number"
                step="0.5"
                value={tempC}
                onChange={(e) => setTempC(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{t('humidity_pct')}</label>
              <input
                type="number"
                min="0"
                max="100"
                value={humidityPct}
                onChange={(e) => setHumidityPct(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{t('rainfall_mm')}</label>
              <input
                type="number"
                min="0"
                step="0.5"
                value={rainfallMm}
                onChange={(e) => setRainfallMm(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{t('soil_condition')}</label>
              <select
                value={soilCond}
                onChange={(e) => setSoilCond(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm"
              >
                <option value="Moist">Moist</option>
                <option value="Dry">Dry</option>
                <option value="Waterlogged">Waterlogged</option>
                <option value="Balanced">Well-Drained</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{t('growth_stage')}</label>
              <select
                value={growthStage}
                onChange={(e) => setGrowthStage(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm"
              >
                <option value="Seedling">Seedling</option>
                <option value="Vegetative">Vegetative</option>
                <option value="Flowering">Flowering</option>
                <option value="Fruiting">Fruiting / Grain Fill</option>
                <option value="Maturity">Maturity</option>
              </select>
            </div>
          </div>
        </div>

        {/* Step 4: Observed Symptoms */}
        <div className="glass-panel rounded-2xl p-6 space-y-4">
          <h2 className="font-bold text-lg text-emerald-900 dark:text-emerald-200">{t('step_4')}</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {catalog.symptoms.map((sym) => {
              const active = selectedSymptoms.includes(sym.key);
              return (
                <button
                  key={sym.key}
                  type="button"
                  onClick={() => toggleSymptom(sym.key)}
                  className={`px-3 py-2.5 rounded-xl border text-left text-xs sm:text-sm font-medium flex items-center gap-2 transition-colors ${
                    active
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white dark:bg-emerald-950/60 border-slate-200 dark:border-emerald-800 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <Check className={`w-4 h-4 shrink-0 ${active ? 'opacity-100' : 'opacity-20'}`} />
                  <span>{sym.label}</span>
                </button>
              );
            })}
          </div>
          <textarea
            rows={2}
            placeholder={t('extra_notes')}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950/60 text-sm"
          />
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 text-rose-800 dark:text-rose-200 text-sm flex items-center gap-2">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {poorImageMsg && (
          <div className="p-5 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-400 text-amber-950 dark:text-amber-100 space-y-2">
            <div className="font-bold flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-amber-600" />
              <span>{t('poor_image_title')}</span>
            </div>
            <p className="text-sm">{poorImageMsg.message}</p>
            <p className="text-xs opacity-80">
              {t('poor_image_hint')} ({poorImageMsg.issues.join(', ')})
            </p>
          </div>
        )}

        {/* Step 5: Submit */}
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-lg disabled:opacity-50"
          >
            {submitting ? <Loader2 className="w-5 h-5 animate-spin" /> : <Sparkles className="w-5 h-5" />}
            <span>{submitting ? t('analyzing') : t('analyze_btn')}</span>
          </button>
        </div>
      </form>

      {/* Step 6: Diagnosis Result Report */}
      {result && (
        <section className="pt-4 space-y-3">
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">{t('step_6')}</h2>
          <DiagnosisReportView diagnosis={result} onUpdated={setResult} />
        </section>
      )}

      <CameraModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={(file) => addFiles([file])}
      />
    </div>
  );
};
