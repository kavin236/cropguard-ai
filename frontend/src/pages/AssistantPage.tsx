import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertCircle, Bot, Mic, MicOff, Send, Trash2, Volume2, VolumeX } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useI18n } from '../i18n';
import { apiRequest } from '../services/api';
import type { ChatMessage } from '../types';

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export const AssistantPage: React.FC = () => {
  const { user } = useAuth();
  const { language, localeString, t } = useI18n();
  const [searchParams] = useSearchParams();
  const diagIdParam = searchParams.get('diagnosisId');

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [listening, setListening] = useState(false);
  const [speakingId, setSpeakingId] = useState<number | null>(null);
  const recRef = useRef<SpeechRecognitionInstance | null>(null);

  const SpeechRecCtor =
    (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionInstance; webkitSpeechRecognition?: new () => SpeechRecognitionInstance })
      .SpeechRecognition ||
    (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionInstance }).webkitSpeechRecognition;

  const speechSupported = Boolean(SpeechRecCtor);
  const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => {
    if (!user) return;
    apiRequest<ChatMessage[]>('/assistant/history')
      .then(setMessages)
      .catch(() => {});
  }, [user]);

  const sendMessage = async (textToSend: string) => {
    const clean = textToSend.trim();
    if (!clean || !user || sending) return;
    setSending(true);
    setInput('');
    const optimistic: ChatMessage = {
      id: Date.now(),
      role: 'user',
      language,
      message: clean,
    };
    setMessages((prev) => [...prev, optimistic]);
    try {
      const reply = await apiRequest<ChatMessage>('/assistant/chat', {
        method: 'POST',
        body: JSON.stringify({
          message: clean,
          language,
          context_diagnosis_id: diagIdParam ? Number(diagIdParam) : null,
        }),
      });
      setMessages((prev) => [...prev, reply]);
    } finally {
      setSending(false);
    }
  };

  const toggleVoice = () => {
    if (!SpeechRecCtor) return;
    if (listening) {
      recRef.current?.stop();
      setListening(false);
      return;
    }
    const rec = new SpeechRecCtor();
    rec.lang = localeString;
    rec.interimResults = false;
    rec.onresult = (ev) => {
      const transcript = ev.results[0]?.[0]?.transcript || '';
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    rec.start();
  };

  const speakMessage = (msg: ChatMessage) => {
    if (!ttsSupported) return;
    if (speakingId === msg.id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(msg.message);
    utter.lang = localeString;
    utter.onend = () => setSpeakingId(null);
    setSpeakingId(msg.id);
    window.speechSynthesis.speak(utter);
  };

  const clearHistory = async () => {
    await apiRequest('/assistant/history', { method: 'DELETE' });
    setMessages([]);
  };

  const suggestions = [
    t('suggested_q_1'),
    t('suggested_q_2'),
    t('suggested_q_3'),
    t('suggested_q_4'),
  ];

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Bot className="w-7 h-7 text-emerald-600" />
            <span>{t('assistant_title')}</span>
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">{t('assistant_subtitle')}</p>
        </div>
        {user && messages.length > 0 && (
          <button
            type="button"
            onClick={clearHistory}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-emerald-700 text-xs font-semibold"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{t('clear')}</span>
          </button>
        )}
      </div>

      <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-xs text-amber-950 dark:text-amber-100 flex items-start gap-2.5">
        <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <span>{t('assistant_disclaimer')}</span>
      </div>

      {!user ? (
        <div className="glass-panel rounded-2xl p-6 flex items-center justify-between">
          <span>Sign in to converse with CropGuard AI Assistant and persist chat history.</span>
          <Link to="/login" className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold">
            {t('nav_login')}
          </Link>
        </div>
      ) : (
        <div className="glass-panel rounded-2xl overflow-hidden flex flex-col min-h-[480px]">
          <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[520px]">
            {messages.length === 0 && (
              <div className="space-y-3 py-4">
                <p className="text-sm text-slate-500 text-center">Try a suggested question below:</p>
                <div className="grid sm:grid-cols-2 gap-2.5">
                  {suggestions.map((q, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => sendMessage(q)}
                      className="text-left p-3 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/40 text-xs sm:text-sm hover:border-emerald-500 transition-colors"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm whitespace-pre-line space-y-2 ${
                    m.role === 'user'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 dark:bg-emerald-950/80 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-emerald-800/60'
                  }`}
                >
                  <div>{m.message}</div>
                  {m.role === 'assistant' && ttsSupported && (
                    <button
                      type="button"
                      onClick={() => speakMessage(m)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:underline"
                    >
                      {speakingId === m.id ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                      <span>{speakingId === m.id ? t('stop_speaking') : t('read_aloud')}</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="p-3 border-t border-slate-200 dark:border-emerald-800/50 bg-white/70 dark:bg-emerald-950/50 flex items-center gap-2"
          >
            {speechSupported && (
              <button
                type="button"
                onClick={toggleVoice}
                title={t('voice_input')}
                className={`p-2.5 rounded-xl border ${
                  listening
                    ? 'bg-rose-600 text-white border-rose-600 animate-pulse'
                    : 'border-slate-300 dark:border-emerald-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
            )}
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={listening ? t('listening') : t('ask_placeholder')}
              className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
