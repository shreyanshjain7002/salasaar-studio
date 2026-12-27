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
    <div className="min-h-screen bg-[#0a0203] text-[#F5EBDD] flex flex-col">
      <header className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-gold/25 bg-black/60">
        <div>
          <p className="text-[10px] uppercase tracking-[0.35em] text-gold/80">
            Studio Authentication
          </p>
          <h1 className="font-display text-2xl text-gold">SALASAR STUDIO Manager</h1>
        </div>
        <button type="button" onClick={onExit} className="btn-ghost !py-2 !px-4 !text-xs">
          Back to portfolio
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <form
          onSubmit={handleSubmit}
          className="panel w-full max-w-md p-6 space-y-5"
          aria-label="Administrator Sign In"
        >
          <div className="space-y-1">
            <p className="text-[10px] uppercase tracking-[0.3em] text-gold/80">
              Restricted Access
            </p>
            <h2 className="font-display text-2xl text-gold">Administrator Sign In</h2>
            <p className="text-xs text-[#F5EBDD]/70 leading-relaxed">
              Sign in with your SALASAR Studio administrator credentials. Sessions are verified
              server-side using Argon2id and HTTP-only cookies.
            </p>
          </div>

          {sessionNotice && (
            <div
              role="status"
              className="border border-gold/45 bg-gold/10 px-3 py-2 text-xs text-[#F3CD75] rounded-sm"
            >
              {sessionNotice}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="border border-red-400/50 bg-red-950/45 px-3 py-2.5 text-xs text-red-200 rounded-sm"
            >
              {error}
            </div>
          )}

          <label className="block">
            <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
              Administrator Email
            </span>
            <input
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@salasarstudio.com"
              className="w-full bg-black/50 border border-gold/30 px-3 py-2.5 text-sm text-[#F5EBDD] placeholder:text-[#F5EBDD]/35 focus:border-gold/80 focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="block text-[10px] uppercase tracking-[0.25em] text-gold/80 mb-1">
              Password
            </span>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter administrator password"
              className="w-full bg-black/50 border border-gold/30 px-3 py-2.5 text-sm text-[#F5EBDD] placeholder:text-[#F5EBDD]/35 focus:border-gold/80 focus:outline-none"
            />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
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
