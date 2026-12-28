import { useState, type FormEvent } from 'react';
import {
  loginAdmin,
  type AdminSessionInfo,
  type AuthenticatedAdmin,
} from '@/services/adminApi';

export interface AdminLoginGateProps {
  sessionNotice?: string | null;
  onAuthenticated: (admin: AuthenticatedAdmin, session: AdminSessionInfo) => void;
  onExit: () => void;
}

export function AdminLoginGate({
  sessionNotice = null,
  onAuthenticated,
  onExit,
}: AdminLoginGateProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Enter your administrator email and password.');
      return;
    }

    setSubmitting(true);
    setError(null);

    const res = await loginAdmin(trimmedEmail, password);
    setSubmitting(false);
    setPassword('');

    if (res.ok && res.data) {
      onAuthenticated(res.data.admin, res.data.session);
      return;
    }

    if (res.schemaPending) {
      setError(
        'Neon authentication tables are not migrated yet. Approve and run 001_initial_neon_schema.sql and create the initial administrator account via the protected CLI bootstrap before signing in.',
      );
      return;
    }

    setError(res.message);
  };

  return (
    <div className="min-h-screen salasar-admin-theme flex flex-col">
      <header className="admin-navbar flex flex-wrap items-center justify-between gap-3 px-6 py-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.35em] text-[#D4A63D]">
            Studio Authentication
          </p>
          <h1 className="font-display text-2xl text-[#F5EBDD]">
            SALASAR STUDIO <span className="text-[#F3CD75]">Manager</span>
          </h1>
        </div>
        <button type="button" onClick={onExit} className="btn-ghost !py-2 !px-4 !text-xs">
          Back to portfolio
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <form
          onSubmit={handleSubmit}
          className="panel w-full max-w-md p-7 space-y-5"
          aria-label="Administrator Sign In"
        >
          <div className="space-y-1.5 border-b border-[#D4A63D]/25 pb-4">
            <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-[#D4A63D]">
              Restricted Access
            </p>
            <h2 className="font-display text-3xl text-[#F3CD75]">Administrator Sign In</h2>
            <p className="text-xs text-[#F5EBDD]/75 leading-relaxed">
              Sign in with your SALASAR Studio administrator credentials. Sessions are verified
              server-side using Argon2id and HTTP-only cookies.
            </p>
          </div>

          {sessionNotice && (
            <div
              role="status"
              className="rounded border border-[#D4A63D]/55 bg-[#4A0D16]/75 px-3.5 py-2.5 text-xs text-[#F3CD75]"
            >
              {sessionNotice}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded border border-red-400/60 bg-[#3B0A12] px-3.5 py-2.5 text-xs text-red-200"
            >
              {error}
            </div>
          )}

          <label className="block space-y-1.5">
            <span className="block text-[10px] font-semibold uppercase tracking-[0.22em] text-[#D4A63D]">
              Administrator Email
            </span>
            <input
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@salasarstudio.com"
              className="w-full px-3.5 py-2.5 text-sm text-[#F5EBDD]"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="block text-[10px] font-semibold uppercase tracking-[0.22em] text-[#D4A63D]">
              Password
            </span>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter administrator password"
              className="w-full px-3.5 py-2.5 text-sm text-[#F5EBDD]"
            />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="btn-gold flex-1 justify-center disabled:opacity-50"
            >
              {submitting ? 'Verifying…' : 'Sign In'}
            </button>
            <button type="button" onClick={onExit} className="btn-ghost !py-2.5 !px-4 !text-xs">
              Cancel
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
