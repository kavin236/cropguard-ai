import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Flag, MessageSquare, PlusCircle, Users } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useI18n } from '../i18n';
import { apiRequest } from '../services/api';

interface PostItem {
  id: number;
  author_display_name: string;
  region: string;
  crop_type: string;
  title: string;
  content: string;
  is_flagged: boolean;
  created_at: string;
  comments: Array<{ id: number; author_display_name: string; content: string; created_at: string }>;
}

export const CommunityPage: React.FC = () => {
  const { user } = useAuth();
  const { t, formatDate } = useI18n();
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [cropFilter, setCropFilter] = useState('');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [cropType, setCropType] = useState('tomato');
  const [commentText, setCommentText] = useState<Record<number, string>>({});

  const loadPosts = async () => {
    const q = cropFilter ? `?crop_type=${encodeURIComponent(cropFilter)}` : '';
    const data = await apiRequest<PostItem[]>(`/community/posts${q}`);
    setPosts(data);
  };

  useEffect(() => {
    loadPosts().catch(() => {});
  }, [cropFilter]);

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    await apiRequest('/community/posts', {
      method: 'POST',
      body: JSON.stringify({ title, content, crop_type: cropType }),
    });
    setTitle('');
    setContent('');
    loadPosts();
  };

  const handleComment = async (postId: number) => {
    const msg = (commentText[postId] || '').trim();
    if (!msg) return;
    await apiRequest(`/community/posts/${postId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ content: msg }),
    });
    setCommentText((prev) => ({ ...prev, [postId]: '' }));
    loadPosts();
  };

  const handleFlag = async (postId: number) => {
    await apiRequest(`/community/posts/${postId}/flag`, { method: 'POST' });
    loadPosts();
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Users className="w-7 h-7 text-emerald-600" />
            <span>{t('nav_community')}</span>
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Privacy-protected farmer knowledge sharing with community moderation.
          </p>
        </div>
        <select
          value={cropFilter}
          onChange={(e) => setCropFilter(e.target.value)}
          className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm"
        >
          <option value="">All Crops</option>
          <option value="rice">Rice</option>
          <option value="tomato">Tomato</option>
          <option value="chili">Chili</option>
          <option value="maize">Maize</option>
          <option value="cotton">Cotton</option>
        </select>
      </div>

      {user ? (
        <form onSubmit={handleCreatePost} className="glass-panel rounded-2xl p-6 space-y-4">
          <h2 className="font-bold text-lg flex items-center gap-2">
            <PlusCircle className="w-5 h-5 text-emerald-600" />
            <span>Share a Field Observation or Question</span>
          </h2>
          <div className="grid sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              placeholder="Post Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="sm:col-span-2 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm"
            />
            <select
              value={cropType}
              onChange={(e) => setCropType(e.target.value)}
              className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm"
            >
              <option value="tomato">Tomato</option>
              <option value="rice">Rice</option>
              <option value="chili">Chili</option>
              <option value="maize">Maize</option>
              <option value="general">General</option>
            </select>
          </div>
          <textarea
            rows={3}
            required
            placeholder="Describe your crop observation or farming tip (personal phone/email stays private)..."
            value={content}
            onChange={(e) => setContent(e.target.value)}
            className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-sm"
          />
          <div className="flex justify-end">
            <button type="submit" className="px-5 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700">
              Publish Post
            </button>
          </div>
        </form>
      ) : (
        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 flex items-center justify-between">
          <span className="text-sm">Sign in to post questions or reply to fellow farmers.</span>
          <Link to="/login" className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold">
            {t('nav_login')}
          </Link>
        </div>
      )}

      <div className="space-y-4">
        {posts.map((p) => (
          <div key={p.id} className="glass-panel rounded-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1">
                  <span className="font-semibold text-emerald-700 dark:text-emerald-300">{p.author_display_name}</span>
                  <span>• {p.region}</span>
                  <span>• {formatDate(p.created_at)}</span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200 font-semibold">
                    {p.crop_type}
                  </span>
                </div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">{p.title}</h3>
              </div>
              {user && (
                <button
                  type="button"
                  onClick={() => handleFlag(p.id)}
                  title="Flag for moderator review"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-amber-600"
                >
                  <Flag className="w-4 h-4" />
                </button>
              )}
            </div>

            <p className="text-sm text-slate-700 dark:text-slate-300">{p.content}</p>

            {/* Comments */}
            <div className="pt-3 border-t border-slate-200/70 dark:border-emerald-800/40 space-y-2.5">
              {p.comments.map((c) => (
                <div key={c.id} className="p-3 rounded-xl bg-slate-50 dark:bg-emerald-950/50 text-xs space-y-1">
                  <div className="font-semibold text-emerald-800 dark:text-emerald-300">
                    {c.author_display_name} • {formatDate(c.created_at)}
                  </div>
                  <p className="text-slate-700 dark:text-slate-200 text-sm">{c.content}</p>
                </div>
              ))}
              {user && (
                <div className="flex gap-2 pt-1">
                  <input
                    type="text"
                    placeholder="Write a helpful reply..."
                    value={commentText[p.id] || ''}
                    onChange={(e) => setCommentText((prev) => ({ ...prev, [p.id]: e.target.value }))}
                    className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-emerald-700 bg-white dark:bg-emerald-950 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => handleComment(p.id)}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Reply</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
