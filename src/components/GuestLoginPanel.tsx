import React, { useEffect, useState } from 'react';
import { Loader2, LockKeyhole, UserRound } from 'lucide-react';
import {
  fetchGuestAuthStatus,
  type GuestAuthStatus,
  type GuestSession,
  loginWithGuestCredentials,
  setupGuestCredentials,
} from '../lib/guestAuth';

interface GuestLoginPanelProps {
  onSuccess: (session: GuestSession) => void;
}

export const GuestLoginPanel: React.FC<GuestLoginPanelProps> = ({ onSuccess }) => {
  const [status, setStatus] = useState<GuestAuthStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoadingStatus(true);
    fetchGuestAuthStatus()
      .then((res) => {
        if (!cancelled) {
          setStatus(res);
          setError('');
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to reach server for guest login.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingStatus(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const isSetupMode = status !== null && !status.configured;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanUser = username.trim();
    if (!cleanUser) {
      setError('Please enter a username.');
      return;
    }
    if (isSetupMode) {
      if (!/^[a-zA-Z0-9._@-]{3,60}$/.test(cleanUser)) {
        setError('Username must be 3–60 characters (letters, numbers, ., _, @, or -).');
        return;
      }
      if (password.length < 6) {
        setError('Password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    } else if (!password) {
      setError('Please enter the guest password.');
      return;
    }

    setSubmitting(true);
    try {
      const session = isSetupMode
        ? await setupGuestCredentials(cleanUser, password)
        : await loginWithGuestCredentials(cleanUser, password);
      setPassword('');
      setConfirmPassword('');
      onSuccess(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Guest sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingStatus) {
    return (
      <div className="py-5 flex items-center justify-center gap-2 text-xs text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin text-[#1B365D]" />
        Checking guest login availability...
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      {isSetupMode ? (
        <div className="text-[11px] text-slate-700 bg-slate-50 border border-slate-200 rounded-md px-3 py-2 leading-relaxed">
          <div className="font-semibold text-slate-900 flex items-center gap-1.5 mb-0.5">
            <LockKeyhole className="w-3.5 h-3.5 text-[#1B365D]" />
            First-Time Guest Login Setup
          </div>
          Choose a fixed guest username and password once. It will be securely hashed on the server and locked after saving. (You can also override it anytime via <span className="font-mono">GUEST_USERNAME</span> / <span className="font-mono">GUEST_PASSWORD</span> in Secrets.)
        </div>
      ) : (
        <div className="text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-md px-3 py-2 flex items-start gap-2">
          <UserRound className="w-3.5 h-3.5 text-[#1B365D] shrink-0 mt-0.5" />
          <span>
            Guest mode opens a local workspace saved in this browser so you can edit, bulk-import, print, and export without Google login.
          </span>
        </div>
      )}

      <label className="block">
        <span className="block text-xs font-medium text-slate-600 mb-1">Guest Username</span>
        <input
          type="text"
          required
          autoComplete="username"
          value={username}
          placeholder={isSetupMode ? 'e.g. guest_civil' : 'Enter guest username'}
          onChange={(e) => setUsername(e.target.value)}
          className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1B365D]/20 focus:border-[#1B365D]"
        />
      </label>

      <label className="block">
        <span className="block text-xs font-medium text-slate-600 mb-1">
          {isSetupMode ? 'Choose Guest Password' : 'Guest Password'}
        </span>
        <input
          type="password"
          required
          minLength={isSetupMode ? 6 : 1}
          autoComplete={isSetupMode ? 'new-password' : 'current-password'}
          value={password}
          placeholder={isSetupMode ? 'Minimum 6 characters' : 'Enter guest password'}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1B365D]/20 focus:border-[#1B365D]"
        />
      </label>

      {isSetupMode && (
        <label className="block">
          <span className="block text-xs font-medium text-slate-600 mb-1">Confirm Guest Password</span>
          <input
            type="password"
            required
            minLength={6}
            autoComplete="new-password"
            value={confirmPassword}
            placeholder="Re-enter password"
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1B365D]/20 focus:border-[#1B365D]"
          />
        </label>
      )}

      {error && (
        <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={submitting || !status}
        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1B365D] rounded-md hover:bg-[#122542] disabled:opacity-60 transition-colors"
      >
        {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
        {isSetupMode ? 'Save Guest Login & Enter' : 'Enter as Guest'}
      </button>
    </form>
  );
};
