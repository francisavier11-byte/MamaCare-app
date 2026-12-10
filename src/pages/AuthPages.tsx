import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { confirmPasswordReset } from 'firebase/auth';
import { auth, isValidEmail, mapFirebaseError, normalizeUgPhone } from '../lib/firebase';
import { firebaseSendPasswordReset, firebaseSignIn, firebaseSignUp } from '../lib/firebaseBackend';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getDashboardPath } from '../components/Layout';
import { PasswordInput } from '../components/PasswordInput';

export function SignInPage() {
  const { refreshAuth, setUserDirectly } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!isValidEmail(identifier)) {
      setError('Please sign in with a valid email address.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }
    setLoading(true);
    try {
      const signedInUser = await firebaseSignIn(identifier, password);
      setUserDirectly(signedInUser);
      await refreshAuth();
      showToast(`Welcome back, ${signedInUser.full_name}`);
      navigate(getDashboardPath(signedInUser.role));
    } catch (err) {
      console.error('[MamaCare SignIn Error]', err);
      setError(err instanceof Error ? err.message : 'Sign in failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-8 sm:py-10">
      <div className="bg-white rounded-2xl border border-mc-border p-5 sm:p-8 space-y-6">
        <div>
          <h1 className="font-display text-[clamp(1.5rem,4vw,1.875rem)] font-semibold text-mc-primary">Sign in</h1>
          <p className="mt-1.5 text-[15px] sm:text-sm text-mc-muted">
            Sign in with your registered email address and password.
          </p>
        </div>

        {error && (
          <div role="alert" className="rounded-xl bg-mc-light-blush border border-mc-accent px-4 py-3 text-sm text-mc-primary">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="si-id" className="block text-sm font-medium text-mc-primary mb-1">
              Email address
            </label>
            <input
              id="si-id"
              type="email"
              required
              autoComplete="email"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="name@example.com"
              className="w-full min-h-[48px] rounded-xl border border-mc-border px-3.5 text-base"
            />
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
              <label htmlFor="si-pw" className="text-sm font-medium text-mc-primary">
                Password
              </label>
              <Link to="/forgot-password" className="text-xs font-semibold text-mc-soft-blue hover:text-mc-primary hover:underline min-h-[44px] inline-flex items-center -my-2">
                Forgot password?
              </Link>
            </div>
            <PasswordInput
              id="si-pw"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full min-h-[48px] rounded-xl border border-mc-border px-3.5 text-base"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[48px] rounded-xl bg-mc-primary hover:bg-mc-soft-blue disabled:opacity-60 text-white font-semibold text-base transition-colors"
          >
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <p className="text-sm text-center text-mc-muted">
          New to MamaCare?{' '}
          <Link to="/signup" className="font-semibold text-mc-soft-blue hover:text-mc-primary hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}

export function SignUpPage() {
  const { refreshAuth, setUserDirectly } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const initialRole = searchParams.get('role');
  const [role, setRole] = useState<'family' | 'provider' | 'agency'>(
    initialRole === 'provider' || initialRole === 'agency' ? initialRole : 'family'
  );
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [password, setPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [acceptedSafetyRules, setAcceptedSafetyRules] = useState(false);
  const [acceptedIdentityConsent, setAcceptedIdentityConsent] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!role || (role !== 'family' && role !== 'provider' && role !== 'agency')) {
      setError('Please select your role before creating an account.');
      return;
    }
    if (fullName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!isValidEmail(email)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!normalizeUgPhone(phoneNumber)) {
      setError('Please enter a valid Ugandan phone number (07XXXXXXXX or +2567XXXXXXXX).');
      return;
    }
    if (password.length < 8) {
      setError('Password is too short. It must be at least 8 characters.');
      return;
    }
    if (!acceptedTerms || !acceptedSafetyRules || !acceptedIdentityConsent) {
      setError('Please accept all three terms and safety consents to create your account.');
      return;
    }

    setLoading(true);
    try {
      const createdUser = await firebaseSignUp({
        role,
        fullName,
        email,
        phoneNumber,
        password,
        acceptedTerms,
        acceptedSafetyRules,
        acceptedIdentityConsent,
      });
      setUserDirectly(createdUser);
      await refreshAuth();
      showToast('Account created successfully!');
      navigate(getDashboardPath(createdUser.role));
    } catch (err) {
      console.error('[MamaCare SignUp Error]', err);
      setError(err instanceof Error ? err.message : 'Could not create account. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto px-4 py-8 sm:py-10">
      <div className="bg-white rounded-2xl border border-mc-border p-5 sm:p-8 space-y-6">
        <div>
          <h1 className="font-display text-[clamp(1.5rem,4vw,1.875rem)] font-semibold text-mc-primary">
            Create your Mama<span className="text-mc-accent">Care</span> account
          </h1>
          <p className="mt-1.5 text-[15px] sm:text-sm text-mc-muted">
            Choose how you use MamaCare Uganda, then complete your details and safety consents.
          </p>
        </div>

        {error && (
          <div role="alert" className="rounded-xl bg-mc-light-blush border border-mc-accent px-4 py-3 text-sm text-mc-primary">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Role selector */}
          <fieldset>
            <legend className="text-sm font-semibold text-mc-primary mb-2">I am joining because...</legend>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {[
                { id: 'family', label: 'I need care', sub: 'Book for my family' },
                { id: 'provider', label: 'I provide care', sub: 'Nanny, doula, nurse' },
                { id: 'agency', label: 'I run a care agency', sub: 'Manage vetted staff' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setRole(opt.id as typeof role)}
                  className={`min-h-[64px] rounded-xl border p-3 text-left transition-colors ${
                    role === opt.id
                      ? 'border-mc-primary bg-mc-light-blue ring-1 ring-mc-primary'
                      : 'border-mc-border hover:bg-mc-bg'
                  }`}
                >
                  <p className="text-sm font-semibold text-mc-primary">{opt.label}</p>
                  <p className="text-xs text-mc-muted mt-0.5">{opt.sub}</p>
                </button>
              ))}
            </div>
          </fieldset>

          <div>
            <label htmlFor="su-name" className="block text-sm font-medium text-mc-primary mb-1">
              Full name
            </label>
            <input
              id="su-name"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Your legal full name"
              className="w-full min-h-[48px] rounded-xl border border-mc-border px-3.5 text-base"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="su-email" className="block text-sm font-medium text-mc-primary mb-1">
                Email address
              </label>
              <input
                id="su-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full min-h-[48px] rounded-xl border border-mc-border px-3.5 text-base"
              />
            </div>
            <div>
              <label htmlFor="su-phone" className="block text-sm font-medium text-mc-primary mb-1">
                Ugandan phone number
              </label>
              <input
                id="su-phone"
                type="tel"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="+256772123456"
                className="w-full min-h-[48px] rounded-xl border border-mc-border px-3.5 text-base"
              />
            </div>
          </div>

          <div>
            <label htmlFor="su-pw" className="block text-sm font-medium text-mc-primary mb-1">
              Password (minimum 8 characters)
            </label>
            <PasswordInput
              id="su-pw"
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full min-h-[48px] rounded-xl border border-mc-border px-3.5 text-base"
            />
          </div>

          {/* Explicit Safety & Data Consents */}
          <div className="rounded-xl bg-mc-bg border border-mc-border p-4 space-y-3 text-sm">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => setAcceptedTerms(e.target.checked)}
                className="mt-1 w-5 h-5 accent-mc-primary shrink-0"
              />
              <span>
                I accept the <Link to="/terms" className="text-mc-soft-blue hover:text-mc-primary underline">Terms of Service</Link> and{' '}
                <Link to="/privacy" className="text-mc-soft-blue hover:text-mc-primary underline">Privacy Policy</Link>, and understand MamaCare is a marketplace, not an employer.
              </span>
            </label>

            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={acceptedSafetyRules}
                onChange={(e) => setAcceptedSafetyRules(e.target.checked)}
                className="mt-1 w-5 h-5 accent-mc-primary shrink-0"
              />
              <span>
                {role === 'family'
                  ? 'I agree to the Family Rules: provide accurate information, never ask for unqualified medical tasks, and respect working hours and agreed pay.'
                  : 'I accept the Child Protection & Scope Rules: zero physical punishment, shouting, neglect, smoking/alcohol/drugs while caring, or sharing family photos; and no medical diagnosis/prescriptions unless licensed.'}
              </span>
            </label>

            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={acceptedIdentityConsent}
                onChange={(e) => setAcceptedIdentityConsent(e.target.checked)}
                className="mt-1 w-5 h-5 accent-mc-primary shrink-0"
              />
              <span>
                I give explicit consent for identity verification checks, private document storage, and booking communications.
              </span>
            </label>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[48px] rounded-xl bg-mc-primary hover:bg-mc-soft-blue disabled:opacity-60 text-white font-semibold text-base transition-colors"
          >
            {loading ? 'Creating account...' : 'Create Account'}
          </button>
        </form>

        <p className="text-sm text-center text-mc-muted">
          Already have an account?{' '}
          <Link to="/signin" className="font-semibold text-mc-soft-blue hover:text-mc-primary hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}

const RESET_COOLDOWN_KEY = 'mamacare_pw_reset_until';

function getRemainingResetCooldown(): number {
  try {
    const raw = sessionStorage.getItem(RESET_COOLDOWN_KEY);
    if (!raw) return 0;
    const until = Number(raw);
    if (!Number.isFinite(until)) return 0;
    return Math.max(0, Math.ceil((until - Date.now()) / 1000));
  } catch {
    return 0;
  }
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(() => getRemainingResetCooldown());

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      const remaining = getRemainingResetCooldown();
      setCooldownSeconds((prev) => {
        if (remaining > 0) return remaining;
        return Math.max(0, prev - 1);
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSeconds]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (cooldownSeconds > 0) {
      setError(`Please wait ${cooldownSeconds} seconds before requesting another reset link.`);
      return;
    }
    if (!isValidEmail(email)) {
      setMessage('');
      setError('Please enter a valid email address.');
      return;
    }
    setLoading(true);
    try {
      const res = await firebaseSendPasswordReset(email);
      setMessage(res.message);
      const until = Date.now() + 60_000;
      try {
        sessionStorage.setItem(RESET_COOLDOWN_KEY, String(until));
      } catch {
        // ignore storage errors
      }
      setCooldownSeconds(60);
    } catch (err) {
      console.error('[MamaCare ForgotPassword Error]', err);
      setMessage('');
      setError(err instanceof Error ? err.message : 'Request failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-8 sm:py-10">
      <div className="bg-white rounded-2xl border border-mc-border p-5 sm:p-8 space-y-5">
        <h1 className="font-display text-[clamp(1.5rem,4vw,1.65rem)] font-semibold text-mc-primary">Forgot password</h1>
        <p className="text-[15px] sm:text-sm text-mc-muted">
          Enter your account email and we will send you a password reset link.
        </p>
        {message && (
          <div role="status" className="rounded-xl bg-mc-light-blue border border-mc-soft-blue p-4 text-sm text-mc-primary break-words">
            {message}
          </div>
        )}
        {error && (
          <div role="alert" className="rounded-xl bg-mc-light-blush border border-mc-accent p-4 text-sm text-mc-primary break-words">
            {error}
          </div>
        )}
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label htmlFor="fp-email" className="block text-sm font-medium text-mc-primary mb-1">
              Email address
            </label>
            <input
              id="fp-email"
              type="email"
              required
              autoComplete="email"
              placeholder="name@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full min-h-[48px] rounded-xl border border-mc-border px-3.5 text-base"
            />
          </div>
          <button
            type="submit"
            disabled={loading || cooldownSeconds > 0}
            className="w-full min-h-[48px] rounded-xl bg-mc-primary hover:bg-mc-soft-blue disabled:opacity-60 text-white font-semibold text-base transition-colors"
          >
            {loading
              ? 'Sending...'
              : cooldownSeconds > 0
                ? `Wait ${cooldownSeconds}s to send again`
                : 'Send Reset Link'}
          </button>
        </form>
        <Link to="/signin" className="w-full min-h-[44px] inline-flex items-center justify-center text-sm font-medium text-mc-soft-blue hover:text-mc-primary hover:underline">
          Back to sign in
        </Link>
      </div>
    </div>
  );
}

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [token, setToken] = useState(searchParams.get('oobCode') || searchParams.get('token') || '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.length < 8) {
      setError('Password is too short. Please use at least 8 characters.');
      return;
    }
    setLoading(true);
    try {
      await confirmPasswordReset(auth, token.trim(), password);
      showToast('Password updated. You can now sign in.');
      navigate('/signin');
    } catch (err) {
      setError(mapFirebaseError(err, 'Could not reset password. The reset link may have expired.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-8 sm:py-10">
      <div className="bg-white rounded-2xl border border-mc-border p-5 sm:p-8 space-y-5">
        <h1 className="font-display text-[clamp(1.5rem,4vw,1.65rem)] font-semibold text-mc-primary">Set a new password</h1>
        {error && (
          <div className="rounded-xl bg-mc-light-blush border border-mc-accent p-4 text-sm text-mc-primary break-words">
            {error}
          </div>
        )}
        <form onSubmit={handleSubmit} className="space-y-4">
          {!searchParams.get('token') && (
            <div>
              <label htmlFor="rp-token" className="block text-sm font-medium text-mc-primary mb-1">
                Reset token
              </label>
              <input
                id="rp-token"
                type="text"
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                className="w-full min-h-[48px] rounded-xl border border-mc-border px-3.5 text-base"
              />
            </div>
          )}
          <div>
            <label htmlFor="rp-pw" className="block text-sm font-medium text-mc-primary mb-1">
              New password (minimum 8 characters)
            </label>
            <PasswordInput
              id="rp-pw"
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full min-h-[48px] rounded-xl border border-mc-border px-3.5 text-base"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[48px] rounded-xl bg-mc-primary hover:bg-mc-soft-blue text-white font-semibold text-base transition-colors"
          >
            {loading ? 'Updating...' : 'Update Password'}
          </button>
        </form>
      </div>
    </div>
  );
}
