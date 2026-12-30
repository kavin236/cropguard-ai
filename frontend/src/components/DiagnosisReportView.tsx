import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Download,
  FlaskConical,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import type { DiagnosisRecord, LanguageCode } from '../types';
import { LANGUAGES, useI18n } from '../i18n';
import { apiRequest, downloadAuthenticatedBlob } from '../services/api';

interface Props {
  diagnosis: DiagnosisRecord;
  onUpdated?: (updated: DiagnosisRecord) => void;
}

export const DiagnosisReportView: React.FC<Props> = ({ diagnosis, onUpdated }) => {
  const { language, t, formatDate, formatNumber } = useI18n();
  const navigate = useNavigate();
  const [pdfLang, setPdfLang] = useState<LanguageCode>(language);
  const [downloading, setDownloading] = useState(false);
  const [requestingExpert, setRequestingExpert] = useState(false);
  const [expertStatus, setExpertStatus] = useState(diagnosis.expert_review_status);

  const confidencePct = formatNumber(diagnosis.confidence_score * 100, { maximumFractionDigits: 1 });
  const isHealthy = diagnosis.disease_key === 'healthy_leaf';
  const isUncertain = diagnosis.certainty_status === 'uncertain';

  const handleDownloadPdf = async () => {
    setDownloading(true);
    try {
      await downloadAuthenticatedBlob(
        `/diagnosis/${diagnosis.id}/report?language=${pdfLang}`,
        `CropGuard_Report_${diagnosis.id}_${pdfLang}.pdf`
      );
    } finally {
      setDownloading(false);
    }
  };

  const handleRequestExpert = async () => {
    setRequestingExpert(true);
    try {
      const res = await apiRequest<{ expert_review_status: 'pending' | 'reviewed' }>(
        `/diagnosis/${diagnosis.id}/request-expert`,
        { method: 'POST' }
      );
      setExpertStatus(res.expert_review_status);
      onUpdated?.({
        ...diagnosis,
        expert_review_requested: true,
        expert_review_status: res.expert_review_status,
      });
    } finally {
      setRequestingExpert(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Mode Banner: Explicitly distinguish Demo Mode vs Trained Model Mode */}
      <div
        className={`rounded-xl p-4 border flex items-start gap-3 ${
          diagnosis.is_demo_output
            ? 'bg-amber-50/90 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700/60 text-amber-950 dark:text-amber-100'
            : 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-700/60 text-emerald-950 dark:text-emerald-100'
        }`}
      >
        {diagnosis.is_demo_output ? (
          <FlaskConical className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
        ) : (
          <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
        )}
        <div className="text-sm space-y-1">
          <p className="font-bold">
            {diagnosis.is_demo_output ? t('demo_mode_badge') : t('trained_mode_badge')}
          </p>
          {diagnosis.is_demo_output && <p className="opacity-90">{t('demo_mode_notice')}</p>}
        </div>
      </div>

      {/* Uncertainty Notice */}
      {isUncertain && (
        <div className="rounded-xl p-4 border bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-700/60 text-rose-950 dark:text-rose-100 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <p className="text-sm font-medium">{t('uncertain_notice')}</p>
        </div>
      )}

      {/* Main Summary Card */}
      <div className="glass-panel rounded-2xl p-6 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 dark:border-emerald-800/40 pb-5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase tracking-wide bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200">
                {diagnosis.crop_type}
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                {diagnosis.disease_category}
              </span>
              {diagnosis.field_name && (
                <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-teal-50 text-teal-800 dark:bg-teal-950 dark:text-teal-200">
                  {diagnosis.field_name}
                </span>
              )}
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {formatDate(diagnosis.created_at)}
              </span>
            </div>
            <h3 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              {isHealthy ? (
                <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
              ) : (
                <ShieldAlert className="w-6 h-6 text-amber-600 shrink-0" />
              )}
              {diagnosis.predicted_label}
            </h3>
            {diagnosis.description && (
              <p className="text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
                {diagnosis.description}
              </p>
            )}
          </div>

          {/* Metrics Badges */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 shrink-0">
            <div className="p-3 rounded-xl bg-emerald-50/80 dark:bg-emerald-900/30 border border-emerald-200/70 dark:border-emerald-700/40 text-center">
              <div className="text-xs text-slate-500 dark:text-slate-400">{t('confidence_score')}</div>
              <div className="text-xl font-bold text-emerald-700 dark:text-emerald-300">{confidencePct}%</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700/50 text-center">
              <div className="text-xs text-slate-500 dark:text-slate-400">{t('severity_label')}</div>
              <div className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                {diagnosis.severity_level}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700/50 text-center col-span-2 sm:col-span-1">
              <div className="text-xs text-slate-500 dark:text-slate-400">{t('certainty_label')}</div>
              <div className={`text-sm font-bold mt-1 ${isUncertain ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-300'}`}>
                {diagnosis.certainty_status.toUpperCase()}
              </div>
            </div>
          </div>
        </div>

        {/* Uploaded Images & Quality Gate */}
        {diagnosis.images.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {diagnosis.images.map((img) => (
              <div
                key={img.id}
                className="rounded-xl overflow-hidden border border-slate-200 dark:border-emerald-800/50 bg-slate-50 dark:bg-emerald-950/40"
              >
                <img
                  src={img.url}
                  alt={img.original_filename}
                  className="w-full h-44 object-cover"
                />
                <div className="p-3 text-xs space-y-1">
                  <div className="flex justify-between font-medium">
                    <span className="truncate">{img.original_filename}</span>
                    <span className="text-emerald-700 dark:text-emerald-300">
                      Q: {Math.round(img.quality_score * 100)}% ({img.quality_status})
                    </span>
                  </div>
                  <div className="text-slate-500 dark:text-slate-400">
                    Green: {Math.round((img.visual_metrics?.green_ratio || 0) * 100)}% • Lesions:{' '}
                    {Math.round(((img.visual_metrics?.brown_ratio || 0) + (img.visual_metrics?.necrotic_ratio || 0)) * 100)}%
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Structured Agronomy Details */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="p-4 rounded-xl bg-slate-50/80 dark:bg-emerald-950/40 border border-slate-200/70 dark:border-emerald-800/40">
            <h4 className="font-semibold text-sm text-emerald-900 dark:text-emerald-200 mb-2">
              {t('symptoms_detected_title')}
            </h4>
            <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300 list-disc pl-5">
              {diagnosis.symptoms_detected.map((s, idx) => (
                <li key={idx}>{s}</li>
              ))}
            </ul>
          </div>

          <div className="p-4 rounded-xl bg-slate-50/80 dark:bg-emerald-950/40 border border-slate-200/70 dark:border-emerald-800/40">
            <h4 className="font-semibold text-sm text-emerald-900 dark:text-emerald-200 mb-2">
              {t('contributing_title')}
            </h4>
            <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300 list-disc pl-5">
              {diagnosis.contributing_conditions.map((c, idx) => (
                <li key={idx}>{c}</li>
              ))}
            </ul>
          </div>

          <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-900/25 border border-emerald-200 dark:border-emerald-700/40">
            <h4 className="font-semibold text-sm text-emerald-900 dark:text-emerald-200 mb-2">
              {t('next_steps_title')}
            </h4>
            <ul className="space-y-1.5 text-sm text-slate-800 dark:text-slate-200 list-decimal pl-5">
              {diagnosis.recommendations.map((r, idx) => (
                <li key={idx}>{r}</li>
              ))}
            </ul>
          </div>

          <div className="p-4 rounded-xl bg-slate-50/80 dark:bg-emerald-950/40 border border-slate-200/70 dark:border-emerald-800/40 space-y-3">
            <div>
              <h4 className="font-semibold text-sm text-emerald-900 dark:text-emerald-200 mb-1.5">
                {t('prevention_title')}
              </h4>
              <ul className="space-y-1 text-sm text-slate-700 dark:text-slate-300 list-disc pl-5">
                {diagnosis.prevention_guidance.map((p, idx) => (
                  <li key={idx}>{p}</li>
                ))}
              </ul>
            </div>
            <div>
              <h4 className="font-semibold text-sm text-emerald-900 dark:text-emerald-200 mb-1.5">
                {t('monitoring_title')}
              </h4>
              <ul className="space-y-1 text-sm text-slate-700 dark:text-slate-300 list-disc pl-5">
                {diagnosis.monitoring_suggestions.map((m, idx) => (
                  <li key={idx}>{m}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* Expert Review Notes if reviewed */}
        {diagnosis.expert_notes && (
          <div className="p-4 rounded-xl bg-teal-50 dark:bg-teal-950/50 border border-teal-300 dark:border-teal-700">
            <div className="text-xs font-bold uppercase text-teal-800 dark:text-teal-300 mb-1">
              {t('expert_reviewed')}
            </div>
            <p className="text-sm text-teal-950 dark:text-teal-100">{diagnosis.expert_notes}</p>
          </div>
        )}

        {/* Action Bar: 5-Language PDF Export + Expert Consultation + AI Assistant */}
        <div className="pt-4 border-t border-slate-200 dark:border-emerald-800/40 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="PDF Report Language"
              value={pdfLang}
              onChange={(e) => setPdfLang(e.target.value as LanguageCode)}
              className="px-3 py-2 rounded-lg text-sm border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950"
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  PDF: {l.nativeName}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={downloading}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              {downloading ? t('loading') : t('download_pdf')}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleRequestExpert}
              disabled={requestingExpert || expertStatus !== 'none'}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-amber-500 text-amber-800 dark:text-amber-300 text-sm font-semibold hover:bg-amber-50 dark:hover:bg-amber-950/40 disabled:opacity-60"
            >
              <UserCheck className="w-4 h-4" />
              {expertStatus === 'reviewed'
                ? t('expert_reviewed')
                : expertStatus === 'pending'
                ? t('expert_requested')
                : t('request_expert')}
            </button>

            <button
              type="button"
              onClick={() => navigate(`/assistant?diagnosisId=${diagnosis.id}`)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 dark:bg-emerald-800 text-white text-sm font-semibold hover:opacity-90"
            >
              <Bot className="w-4 h-4" />
              {t('ask_ai_about_report')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
