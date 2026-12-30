import React, { createContext, useContext, useEffect, useState } from 'react';
import { apiRequest, getStoredToken, setStoredToken } from '../services/api';
import { useI18n } from '../i18n';
import type { LanguageCode, User } from '../types';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (payload: {
    full_name: string;
    email: string;
    phone: string;
    password: string;
    preferred_language: LanguageCode;
    state: string;
    district: string;
    village: string;
  }) => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  updateLanguagePreference: (lang: LanguageCode) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  login: async () => {
    throw new Error('Not initialized');
  },
  register: async () => {
    throw new Error('Not initialized');
  },
  logout: async () => {},
  refreshUser: async () => {},
  updateLanguagePreference: async () => {},
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const { setLanguage } = useI18n();

  const refreshUser = async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const me = await apiRequest<User>('/auth/me');
      setUser(me);
      if (me.preferred_language && !localStorage.getItem('cropguard_lang_explicit')) {
        setLanguage(me.preferred_language);
      }
    } catch {
      setStoredToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshUser();
  }, []);

  const login = async (email: string, password: string): Promise<User> => {
    const data = await apiRequest<{ access_token: string; user: User }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setStoredToken(data.access_token);
    setUser(data.user);
    if (data.user.preferred_language) {
      setLanguage(data.user.preferred_language);
    }
    return data.user;
  };

  const register = async (payload: {
    full_name: string;
    email: string;
    phone: string;
    password: string;
    preferred_language: LanguageCode;
    state: string;
    district: string;
    village: string;
  }): Promise<User> => {
    const data = await apiRequest<{ access_token: string; user: User }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setStoredToken(data.access_token);
    setUser(data.user);
    setLanguage(payload.preferred_language);
    return data.user;
  };

  const logout = async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setStoredToken(null);
    setUser(null);
  };

  const updateLanguagePreference = async (lang: LanguageCode) => {
    setLanguage(lang);
    localStorage.setItem('cropguard_lang_explicit', '1');
    if (user) {
      try {
        const updated = await apiRequest<User>('/auth/me', {
          method: 'PATCH',
          body: JSON.stringify({ preferred_language: lang }),
        });
        setUser(updated);
      } catch {
        // local preference still saved
      }
    }
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, login, register, logout, refreshUser, updateLanguagePreference }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
