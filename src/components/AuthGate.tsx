import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, MailCheck, QrCode, RefreshCw, ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import firebaseConfig from '../../firebase-applet-config.json';

export function AuthGate({ onOpenJoinPage }: { onOpenJoinPage: () => void }) {
  const {
    firebaseUser,
    needsVerification,
    providerNotEnabled,
    authError,
    clearAuthError,
    signIn,
    register,
    resendVerification,
    refreshVerification,
    resetPassword,
    signOut,
  } = useAuth();

  const [mode, setMode] = useState<'signin' | 'register'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [busy, setBusy] = useState(false);
  const [resentNotice, setResentNotice] = useState(false);
  const [resetSentEmail, setResetSentEmail] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === 'signin') {
        await signIn(email, password);
      } else {
        await register(email, password, displayName);
      }
    } finally {
      setBusy(false);
    }
  };

  if (needsVerification && firebaseUser) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-between p-6 md:p-10">
        <header className="max-w-5xl w-full mx-auto flex items-center justify-between gap-8">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            OpenText EA Workshops
          </span>
          <button
            type="button"
            onClick={signOut}
            className="text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
          >
            Sign Out
          </button>
        </header>

        <main className="max-w-md w-full mx-auto bg-white border border-slate-200 rounded-xl p-8">
          <div className="w-11 h-11 rounded-lg bg-[#0B5FFF]/10 text-[#0B5FFF] flex items-center justify-center mb-5">
            <MailCheck className="w-5 h-5" />
          </div>
          <h1 className="font-display text-2xl font-bold text-slate-900 mb-2 text-balance">
            Verify your email address
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed mb-6">
            We sent a verification link to{' '}
            <span className="font-mono text-slate-900 font-medium">{firebaseUser.email}</span>. Click
            the link in your inbox, then continue below.
          </p>

          {authError && (
            <div className="mb-4 p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700 leading-relaxed">
              {authError}
            </div>
          )}

          {resentNotice && (
            <div className="mb-4 p-3 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              Verification email sent again.
            </div>
          )}

          <div className="space-y-3">
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await refreshVerification();
                } finally {
                  setBusy(false);
                }
              }}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#0B5FFF] rounded-lg hover:bg-[#094CD1] transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              <RefreshCw className="w-4 h-4" />
              I&apos;ve Verified — Continue
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setResentNotice(false);
                try {
                  await resendVerification();
                  setResentNotice(true);
                } finally {
                  setBusy(false);
                }
              }}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              Resend Verification Email
            </button>
          </div>
        </main>

        <footer className="max-w-5xl w-full mx-auto text-center text-xs text-slate-500">
          OpenText Enterprise Architect Team · Internal Workshop Portal
        </footer>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-between">
      <header className="max-w-6xl w-full mx-auto px-6 py-5 flex items-center justify-between gap-8">
        <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          OpenText EA Workshops
        </span>
        <button
          type="button"
          onClick={onOpenJoinPage}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:border-slate-300 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
        >
          <QrCode className="w-3.5 h-3.5 text-[#0B5FFF]" />
          Join as Customer Attendee
        </button>
      </header>

      <main className="max-w-5xl w-full mx-auto px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
        <div className="lg:col-span-6 space-y-5">
          <p className="text-xs font-medium text-[#0B5FFF]">
            Enterprise Architect Team · Customer Engagement Studio
          </p>
          <h1 className="font-display text-3xl lg:text-4xl font-bold tracking-tight text-slate-900 text-balance leading-tight">
            Run interactive customer workshops from parameterized playbooks.
          </h1>
          <p className="text-base text-slate-600 leading-relaxed max-w-xl">
            Import Markdown briefings with AI, customize customer variables and pre-work context
            per engagement, collect live executive responses via QR code, and export boardroom
            summary decks.
          </p>
          <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500">
            <span>@opentext.com verified sign-in</span>
            <span aria-hidden="true">·</span>
            <span>Real-time QR &amp; join code sync</span>
            <span aria-hidden="true">·</span>
            <span>Template vs. customer instance archive</span>
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="bg-white border border-slate-200 rounded-xl p-7 md:p-8 max-w-md w-full lg:ml-auto">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg mb-6">
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  clearAuthError();
                }}
                className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'signin'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Architect Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  clearAuthError();
                }}
                className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'register'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Register Account
              </button>
            </div>

            {authError && (
              <div className="mb-5 p-3.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700 leading-relaxed">
                {authError}
              </div>
            )}

            {resetSentEmail && (
              <div className="mb-5 p-3.5 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-800 leading-relaxed">
                Password reset email sent to <span className="font-mono">{resetSentEmail}</span>.
              </div>
            )}

            {providerNotEnabled && (
              <div className="mb-5 p-4 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-900 space-y-2">
                <div className="flex items-center gap-2 font-semibold">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>Enable Email/Password in Firebase Console</span>
                </div>
                <ol className="list-decimal list-inside space-y-1 text-amber-800 leading-relaxed">
                  <li>
                    Open Firebase Console for project{' '}
                    <span className="font-mono font-semibold">{firebaseConfig.projectId}</span>.
                  </li>
                  <li>Go to Authentication → Sign-in method → Add new provider.</li>
                  <li>Select Email/Password, enable it, and click Save.</li>
                </ol>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Alex Morgan"
                    className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B5FFF] focus:ring-2 focus:ring-[#0B5FFF]/15"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  OpenText Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@opentext.com"
                  className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B5FFF] focus:ring-2 focus:ring-[#0B5FFF]/15"
                />
                <p className="mt-1 text-xs text-slate-500">
                  Only verified @opentext.com or approved test addresses are permitted.
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-medium text-slate-700">
                    Password
                  </label>
                  {mode === 'signin' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setResetSentEmail(null);
                        setBusy(true);
                        try {
                          const ok = await resetPassword(email);
                          if (ok) setResetSentEmail(email.trim().toLowerCase());
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="text-xs font-medium text-[#0B5FFF] hover:underline disabled:opacity-50"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B5FFF] focus:ring-2 focus:ring-[#0B5FFF]/15"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#0B5FFF] rounded-lg hover:bg-[#094CD1] transition-colors disabled:opacity-60 whitespace-nowrap"
              >
                <span>
                  {busy
                    ? 'Processing...'
                    : mode === 'signin'
                    ? 'Sign In to Portal'
                    : 'Create Architect Account'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>

            {mode === 'register' && (
              <p className="mt-4 text-xs text-slate-500 leading-relaxed">
                New accounts start with Read-Only template access (you can launch and run
                customer workshops immediately). System administrator{' '}
                <span className="font-mono text-slate-700">hwang2@opentext.com</span> assigns
                Editor privileges for authoring master templates.
              </p>
            )}
          </div>
        </div>
      </main>

      <footer className="max-w-6xl w-full mx-auto px-6 py-5 flex items-center justify-between text-xs text-slate-500">
        <span>OpenText Enterprise Architect Team</span>
        <span>System Admin: hwang2@opentext.com</span>
      </footer>
    </div>
  );
}
