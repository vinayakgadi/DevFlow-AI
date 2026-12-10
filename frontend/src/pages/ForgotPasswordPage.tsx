import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { forgotPasswordApi } from '../services/auth.service';
import {
  Sparkles,
  Mail,
  AlertCircle,
  CheckCircle2,
  ArrowLeft,
  ArrowRight,
  Terminal,
} from 'lucide-react';

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [debugToken, setDebugToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setDebugToken(null);

    if (!email.trim()) {
      setError('Please provide your account email address');
      return;
    }

    setLoading(true);
    try {
      const response = await forgotPasswordApi(email.trim().toLowerCase());
      setMessage(response.message);
      if (response.debugToken) {
        setDebugToken(response.debugToken);
      }
    } catch (err: any) {
      setError(err.message || 'Unable to process password reset request.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-4 sm:p-6 lg:p-8">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <Link to="/" className="inline-flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#101C2C] text-[#14B8A6] shadow-sm">
              <Sparkles className="h-5 w-5" />
            </div>
            <span className="text-2xl font-bold tracking-tight text-[#101C2C]">
              DevFlow <span className="text-[#14B8A6]">AI</span>
            </span>
          </Link>
          <h2 className="mt-4 text-xl font-bold text-[#101C2C] tracking-tight">
            Reset your password
          </h2>
          <p className="mt-1 text-xs text-[#64748B]">
            Enter your email to receive a cryptographically secure single-use token
          </p>
        </div>

        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 sm:p-8 shadow-sm">
          {error && (
            <div className="mb-5 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3.5 text-xs text-[#DC2626]">
              <AlertCircle className="h-4 w-4 shrink-0 text-[#DC2626] mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {message && (
            <div className="mb-5 space-y-3 rounded-lg border border-green-200 bg-green-50 p-4 text-xs text-[#1E293B]">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A34A] mt-0.5" />
                <span>{message}</span>
              </div>

              {debugToken && (
                <div className="mt-3 rounded border border-[#E2E8F0] bg-white p-3 text-[11px] text-[#1E293B]">
                  <div className="flex items-center gap-1.5 font-medium text-[#0D9488] mb-1">
                    <Terminal className="h-3.5 w-3.5" />
                    <span>Development Environment Direct Reset Link:</span>
                  </div>
                  <Link
                    to={`/reset-password?token=${debugToken}`}
                    className="break-all text-xs text-[#2563EB] underline hover:text-blue-700"
                  >
                    Click here to reset with token: {debugToken.substring(0, 16)}...
                  </Link>
                </div>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#1E293B] mb-1.5">
                Account Email
              </label>
              <div className="relative">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-[#64748B]">
                  <Mail className="h-4 w-4" />
                </div>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="w-full rounded-lg border border-[#E2E8F0] bg-white pl-9 pr-3 py-2 text-xs text-[#1E293B] placeholder-[#64748B] focus:border-[#14B8A6] focus:outline-none focus:ring-2 focus:ring-[#14B8A6]/20"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] py-2.5 text-xs font-semibold text-white shadow-xs transition-colors disabled:opacity-50"
            >
              <span>{loading ? 'Sending Request...' : 'Send Reset Link'}</span>
              {!loading && <ArrowRight className="h-3.5 w-3.5" />}
            </button>
          </form>

          <div className="mt-6 flex items-center justify-center">
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B] hover:text-[#101C2C] transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Sign In</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
