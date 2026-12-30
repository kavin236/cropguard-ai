import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CloudRain,
  Cpu,
  Droplets,
  PlusCircle,
  RefreshCw,
  Thermometer,
  WifiOff,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../contexts/AuthContext';
import { useOffline } from '../contexts/OfflineContext';
import { useI18n } from '../i18n';
import { apiRequest } from '../services/api';
import type { FieldItem, WeatherObservation } from '../types';

interface WeatherResp {
  available: boolean;
  provider: string;
  location: string;
  temperature_c?: number;
  humidity_pct?: number;
  rainfall_mm?: number;
  wind_kmh?: number;
  note?: string;
  hourly_trend: Array<{ time: string; temperature_c: number; humidity_pct: number; rain_prob_pct: number }>;
}

export const FieldMonitoringPage: React.FC = () => {
  const { user } = useAuth();
  const { isOnline, queueObservation } = useOffline();
  const { t, formatDate } = useI18n();

  const [fields, setFields] = useState<FieldItem[]>([]);
  const [selectedFieldId, setSelectedFieldId] = useState<string>('');
  const [locationQuery, setLocationQuery] = useState('Coimbatore');
  const [weather, setWeather] = useState<WeatherResp | null>(null);
  const [observations, setObservations] = useState<WeatherObservation[]>([]);
  const [loadingWeather, setLoadingWeather] = useState(false);

  // Manual observation state
  const [tempC, setTempC] = useState('29');
  const [humidityPct, setHumidityPct] = useState('72');
  const [rainfallMm, setRainfallMm] = useState('0');
  const [soilMoist, setSoilMoist] = useState('55');
  const [pm25, setPm25] = useState('35');
  const [smoke, setSmoke] = useState(false);
  const [notes, setNotes] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [iotKeyInfo, setIotKeyInfo] = useState<{ iot_device_id: string; device_api_key: string } | null>(null);

  const loadMonitoringData = async () => {
    if (!user) return;
    try {
      const [flds, obs] = await Promise.all([
        apiRequest<FieldItem[]>('/farms/fields'),
        apiRequest<WeatherObservation[]>('/monitoring/observations'),
      ]);
      setFields(flds);
      if (flds.length > 0 && !selectedFieldId) {
        setSelectedFieldId(String(flds[0].id));
      }
      setObservations(obs);
    } catch {
      // ignore if offline
    }
  };

  useEffect(() => {
    loadMonitoringData();
  }, [user]);

  const handleFetchWeather = async () => {
    if (!user) return;
    setLoadingWeather(true);
    try {
      const q = selectedFieldId
        ? `/monitoring/weather?field_id=${selectedFieldId}&location=${encodeURIComponent(locationQuery)}`
        : `/monitoring/weather?location=${encodeURIComponent(locationQuery)}`;
      const w = await apiRequest<WeatherResp>(q);
      setWeather(w);
      if (w.available && w.temperature_c != null && w.humidity_pct != null) {
        setTempC(String(w.temperature_c));
        setHumidityPct(String(w.humidity_pct));
        setRainfallMm(String(w.rainfall_mm ?? 0));
      }
    } finally {
      setLoadingWeather(false);
    }
  };

  const handleSaveObservation = async (e: React.FormEvent, forceOffline = false) => {
    e.preventDefault();
    setStatusMsg('');
    const payload = {
      field_id: selectedFieldId ? Number(selectedFieldId) : null,
      temperature_c: Number(tempC),
      humidity_pct: Number(humidityPct),
      rainfall_mm: Number(rainfallMm),
      wind_kmh: weather?.wind_kmh ?? 6,
      soil_moisture_pct: Number(soilMoist),
      pm25_ugm3: Number(pm25),
      smoke_observed: smoke,
      notes,
    };

    if (forceOffline || !isOnline || !user) {
      queueObservation(payload);
      setStatusMsg('Saved to offline queue. Will automatically sync when connected & signed in.');
      return;
    }

    const saved = await apiRequest<WeatherObservation>('/monitoring/observations', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setObservations((prev) => [saved, ...prev]);
    setNotes('');
    setStatusMsg('Field observation recorded.');
  };

  const handleProvisionIot = async () => {
    if (!selectedFieldId) return;
    const res = await apiRequest<{ iot_device_id: string; device_api_key: string }>(
      `/farms/fields/${selectedFieldId}/iot-key`,
      { method: 'POST' }
    );
    setIotKeyInfo(res);
    loadMonitoringData();
  };

  const activeField = fields.find((f) => String(f.id) === selectedFieldId);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white">{t('mon_title')}</h1>
          <p className="text-slate-600 dark:text-slate-300">{t('mon_subtitle')}</p>
        </div>
        {!user && (
          <Link to="/login" className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold">
            {t('nav_login')}
          </Link>
        )}
      </div>

      {/* Weather Control & Live Chart */}
      <div className="glass-panel rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-center gap-3">
          {fields.length > 0 && (
            <select
              value={selectedFieldId}
              onChange={(e) => setSelectedFieldId(e.target.value)}
              className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm"
            >
              {fields.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} ({f.crop_type})
                </option>
              ))}
            </select>
          )}
          <input
            type="text"
            value={locationQuery}
            onChange={(e) => setLocationQuery(e.target.value)}
            placeholder="District / City (e.g. Thanjavur, Guntur)"
            className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm flex-1 min-w-[200px]"
          />
          <button
            type="button"
            onClick={handleFetchWeather}
            disabled={!user || loadingWeather}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loadingWeather ? 'animate-spin' : ''}`} />
            <span>{t('fetch_weather')}</span>
          </button>
        </div>

        {weather && (
          <div className="space-y-4">
            {weather.available ? (
              <>
                <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  Source: {weather.provider} • {weather.location}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/70 dark:border-emerald-800/40">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <Thermometer className="w-4 h-4 text-amber-600" />
                      <span>{t('temperature_c')}</span>
                    </div>
                    <div className="text-2xl font-bold mt-1">{weather.temperature_c}°C</div>
                  </div>
                  <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/70 dark:border-emerald-800/40">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <Droplets className="w-4 h-4 text-sky-600" />
                      <span>{t('humidity_pct')}</span>
                    </div>
                    <div className="text-2xl font-bold mt-1">{weather.humidity_pct}%</div>
                  </div>
                  <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/70 dark:border-emerald-800/40">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <CloudRain className="w-4 h-4 text-indigo-600" />
                      <span>{t('rainfall_mm')}</span>
                    </div>
                    <div className="text-2xl font-bold mt-1">{weather.rainfall_mm} mm</div>
                  </div>
                  <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/70 dark:border-emerald-800/40">
                    <div className="text-xs text-slate-500">Wind Speed</div>
                    <div className="text-2xl font-bold mt-1">{weather.wind_kmh} km/h</div>
                  </div>
                </div>

                {weather.hourly_trend.length > 0 && (
                  <div className="h-64 w-full pt-2">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={weather.hourly_trend}>
                        <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                        <XAxis dataKey="time" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Line type="monotone" dataKey="temperature_c" name="Temp (°C)" stroke="#d97706" strokeWidth={2} />
                        <Line type="monotone" dataKey="humidity_pct" name="Humidity (%)" stroke="#059669" strokeWidth={2} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </>
            ) : (
              <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 text-sm">
                {weather.note}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Manual Entry + Offline Queue + IoT Integration */}
      <div className="grid lg:grid-cols-12 gap-6">
        <form onSubmit={(e) => handleSaveObservation(e, false)} className="lg:col-span-7 glass-panel rounded-2xl p-6 space-y-4">
          <h2 className="font-bold text-lg text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
            <PlusCircle className="w-5 h-5" />
            <span>{t('log_observation')}</span>
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">{t('temperature_c')}</label>
              <input type="number" step="0.1" value={tempC} onChange={(e) => setTempC(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{t('humidity_pct')}</label>
              <input type="number" value={humidityPct} onChange={(e) => setHumidityPct(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{t('rainfall_mm')}</label>
              <input type="number" step="0.5" value={rainfallMm} onChange={(e) => setRainfallMm(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Soil Moisture (%)</label>
              <input type="number" value={soilMoist} onChange={(e) => setSoilMoist(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{t('pm25_label')}</label>
              <input type="number" value={pm25} onChange={(e) => setPm25(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm" />
            </div>
            <label className="flex items-center gap-2 text-xs font-medium pt-5">
              <input type="checkbox" checked={smoke} onChange={(e) => setSmoke(e.target.checked)} />
              <span>{t('smoke_observed_label')}</span>
            </label>
          </div>
          <textarea
            rows={2}
            placeholder={t('extra_notes')}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm"
          />
          {statusMsg && <p className="text-sm text-emerald-700 dark:text-emerald-300 font-medium">{statusMsg}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={!user} className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50">
              {t('log_observation')}
            </button>
            <button
              type="button"
              onClick={(e) => handleSaveObservation(e, true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-amber-500 text-amber-800 dark:text-amber-300 text-sm font-semibold"
            >
              <WifiOff className="w-4 h-4" />
              <span>{t('save_offline_btn')}</span>
            </button>
          </div>
        </form>

        {/* Optional ESP32 IoT Hardware Architecture */}
        <div className="lg:col-span-5 glass-panel rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2 font-bold text-lg text-emerald-900 dark:text-emerald-200">
            <Cpu className="w-5 h-5" />
            <h2>{t('iot_architecture_title')}</h2>
          </div>
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 text-xs text-amber-900 dark:text-amber-200">
            {t('iot_no_fake_notice')}
          </div>
          {activeField && (
            <div className="text-sm space-y-2">
              <div>
                <strong>Selected Field:</strong> {activeField.name} • Status:{' '}
                <span className={activeField.iot_configured ? 'text-emerald-600 font-semibold' : 'text-slate-500'}>
                  {activeField.iot_configured ? `Configured (${activeField.iot_device_id})` : 'Not Connected (Manual / Weather API)'}
                </span>
              </div>
              {activeField.last_iot_sync_at && (
                <div className="text-xs text-slate-500">Last ESP32 Sync: {formatDate(activeField.last_iot_sync_at)}</div>
              )}
              <button
                type="button"
                onClick={handleProvisionIot}
                className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-emerald-800 text-white text-xs font-semibold"
              >
                {t('generate_iot_key')}
              </button>
              {iotKeyInfo && (
                <div className="p-3 rounded-xl bg-slate-900 text-emerald-300 text-xs font-mono space-y-1 break-all">
                  <div>Device ID: {iotKeyInfo.iot_device_id}</div>
                  <div>X-Device-Key: {iotKeyInfo.device_api_key}</div>
                  <div>Endpoint: POST /api/v1/iot/readings</div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Historical Observations Table */}
      <div className="glass-panel rounded-2xl p-6 space-y-4">
        <h2 className="font-bold text-lg">Historical Environmental Observations</h2>
        {observations.length === 0 ? (
          <p className="text-sm text-slate-500">{t('no_data')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 dark:border-emerald-800/40 text-xs uppercase text-slate-500">
                  <th className="py-2 pr-4">Date</th>
                  <th className="py-2 pr-4">Source</th>
                  <th className="py-2 pr-4">Temp / Hum</th>
                  <th className="py-2 pr-4">Rainfall</th>
                  <th className="py-2 pr-4">Soil / PM2.5</th>
                  <th className="py-2">Notes</th>
                </tr>
              </thead>
              <tbody>
                {observations.map((o) => (
                  <tr key={o.id} className="border-b border-slate-100 dark:border-emerald-900/30">
                    <td className="py-2.5 pr-4 whitespace-nowrap text-xs">{formatDate(o.observed_at)}</td>
                    <td className="py-2.5 pr-4">
                      <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200">
                        {o.source}
                      </span>
                    </td>
                    <td className="py-2.5 pr-4">{o.temperature_c}°C / {o.humidity_pct}%</td>
                    <td className="py-2.5 pr-4">{o.rainfall_mm} mm</td>
                    <td className="py-2.5 pr-4">
                      {o.soil_moisture_pct != null ? `${o.soil_moisture_pct}%` : '-'} / {o.pm25_ugm3 != null ? `${o.pm25_ugm3}` : '-'}
                    </td>
                    <td className="py-2.5 text-xs text-slate-600 dark:text-slate-300">{o.notes || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
