import React, { createContext, useContext, useEffect, useState } from 'react';
import { apiRequest } from '../services/api';
import { useAuth } from './AuthContext';

export interface QueuedObservation {
  field_id: number | null;
  temperature_c: number;
  humidity_pct: number;
  rainfall_mm: number;
  wind_kmh: number;
  soil_moisture_pct?: number;
  pm25_ugm3?: number;
  smoke_observed: boolean;
  notes: string;
  queued_at: string;
}

export interface QueuedReminder {
  field_id: number | null;
  title: string;
  scheduled_for: string;
  notes: string;
}

interface OfflineQueueState {
  observations: QueuedObservation[];
  reminders: QueuedReminder[];
}

interface OfflineContextValue {
  isOnline: boolean;
  pendingCount: number;
  queueObservation: (obs: Omit<QueuedObservation, 'queued_at'>) => void;
  queueReminder: (rem: QueuedReminder) => void;
  syncNow: () => Promise<{ synced: number }>;
  syncing: boolean;
}

const STORAGE_KEY = 'cropguard_offline_queue';

const OfflineContext = createContext<OfflineContextValue>({
  isOnline: true,
  pendingCount: 0,
  queueObservation: () => {},
  queueReminder: () => {},
  syncNow: async () => ({ synced: 0 }),
  syncing: false,
});

function readQueue(): OfflineQueueState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        observations: Array.isArray(parsed.observations) ? parsed.observations : [],
        reminders: Array.isArray(parsed.reminders) ? parsed.reminders : [],
      };
    }
  } catch {
    // ignore
  }
  return { observations: [], reminders: [] };
}

export const OfflineProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [queue, setQueue] = useState<OfflineQueueState>(() => readQueue());
  const [syncing, setSyncing] = useState<boolean>(false);

  const persistQueue = (next: OfflineQueueState) => {
    setQueue(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  };

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const syncNow = async (): Promise<{ synced: number }> => {
    if (!user || !navigator.onLine) return { synced: 0 };
    const total = queue.observations.length + queue.reminders.length;
    if (total === 0) return { synced: 0 };
    setSyncing(true);
    try {
      const res = await apiRequest<{ observations_synced: number; reminders_synced: number }>(
        '/monitoring/offline-sync',
        {
          method: 'POST',
          body: JSON.stringify({
            observations: queue.observations.map(({ queued_at: _q, ...rest }) => rest),
            reminders: queue.reminders,
          }),
        }
      );
      persistQueue({ observations: [], reminders: [] });
      return { synced: (res.observations_synced || 0) + (res.reminders_synced || 0) };
    } catch {
      return { synced: 0 };
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    if (isOnline && user && queue.observations.length + queue.reminders.length > 0) {
      syncNow();
    }
  }, [isOnline, user]);

  const queueObservation = (obs: Omit<QueuedObservation, 'queued_at'>) => {
    const next: OfflineQueueState = {
      ...queue,
      observations: [...queue.observations, { ...obs, queued_at: new Date().toISOString() }],
    };
    persistQueue(next);
  };

  const queueReminder = (rem: QueuedReminder) => {
    const next: OfflineQueueState = {
      ...queue,
      reminders: [...queue.reminders, rem],
    };
    persistQueue(next);
  };

  return (
    <OfflineContext.Provider
      value={{
        isOnline,
        pendingCount: queue.observations.length + queue.reminders.length,
        queueObservation,
        queueReminder,
        syncNow,
        syncing,
      }}
    >
      {children}
    </OfflineContext.Provider>
  );
};

export const useOffline = () => useContext(OfflineContext);
