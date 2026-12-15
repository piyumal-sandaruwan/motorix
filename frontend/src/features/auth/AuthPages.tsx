import { Suspense, useState, type FormEvent } from 'react';
import { Scene, SceneBoundary } from '../vehicle/Scene';
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import {
  ArrowRight,
  Eye,
  EyeOff,
  LoaderCircle,
  Pause,
  Play,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { errorMessage } from '../../api/client';
import { useAuth } from './store';
import './auth.css';

export function ProtectedRoute({ admin = false }: { admin?: boolean }) {
  const { user, checking } = useAuth();
  const { pathname, search, hash } = useLocation();
  if (checking)
    return (
      <p className="auth-status" role="status">
        Checking session…
      </p>
    );
  if (user && admin !== (user.role === 'admin'))
    return <Navigate replace to={admin ? '/account' : '/admin'} />;
  return user ? (
    <Outlet />
  ) : (
    <Navigate
      replace
      to={admin ? '/admin/login' : '/login'}
      state={{ from: pathname + search + hash }}
    />
  );
}

function CarShowcase({ register }: { register: boolean }) {
  const reduced = useReducedMotion();
  const [playing, setPlaying] = useState(!reduced);
  return (
    <aside className="auth-showcase" aria-label="Ferrari 458 Italia">
      <div className="eyebrow">
        {register ? 'Join Motorix' : 'Welcome back to Motorix'}
      </div>
      <h2>
        {register ? 'Built for every ' : 'Your journey '}
        <em>{register ? 'journey.' : 'continues.'}</em>
      </h2>
      <SceneBoundary
        fallback={<p className="showcase-fallback">Ferrari 458 Italia</p>}
      >
        <div className="showcase-studio">
          <Suspense
            fallback={
              <div className="scene-fallback" role="status">
                Loading Ferrari 458 Italia…
              </div>
            }
          >
            <Scene playing={playing} stop={() => setPlaying(false)} />
          </Suspense>
        </div>
        <div className="showcase-controls">
          <a
            href="/models/credits.txt"
            target="_blank"
            rel="noreferrer"
            aria-label="Ferrari 458 Italia model credits"
          >
            Ferrari 458 Italia
          </a>
          <span>Drag to rotate</span>
          <button type="button" onClick={() => setPlaying((v) => !v)}>
            {playing ? <Pause size={14} /> : <Play size={14} />}
            {playing ? 'Pause' : 'Rotate'}
          </button>
        </div>
      </SceneBoundary>
    </aside>
  );
}

export function AuthPage({
  register = false,
  admin = false,
}: {
  register?: boolean;
  admin?: boolean;
}) {
  const { user, checking, notice, authenticate } = useAuth();
  const { state } = useLocation();
  const [visible, show] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const reduce = useReducedMotion();
  if (checking)
    return (
      <p className="auth-status" role="status">
        Checking session…
      </p>
    );
  if (user)
    return (
      <Navigate
        replace
        to={
          user.role === 'admin'
            ? '/admin'
            : state?.from === '/checkout'
              ? '/checkout'
              : '/account'
        }
      />
    );
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const fields = new FormData(event.currentTarget);
    const value = (name: string) => String(fields.get(name) ?? '').trim();
    const credentials = { email: value('email'), password: value('password') };
    const full_name = value('full_name');
    if (register && full_name.length < 2)
      return setError('Enter at least two characters for your name.');
    if (!credentials.password || (register && credentials.password.length < 12))
      return setError(
        register
          ? 'Use at least 12 characters for your password.'
          : 'Enter your password.',
      );
    setPending(true);
    setError('');
    try {
      await authenticate(
        register ? { ...credentials, full_name } : credentials,
        admin,
      );
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }
  return (
    <main className={admin ? 'auth-stage' : 'auth-stage auth-customer'}>
      <motion.section
        className="auth-card"
        initial={reduce ? false : { opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.32 }}
      >
        <div className="eyebrow">
          Motorix /{' '}
          {admin
            ? 'Staff access'
            : register
              ? 'Customer access'
              : 'Account access'}
        </div>
        <h1>
          {admin ? 'Admin login' : register ? 'Create account' : 'Welcome back'}
        </h1>
        <form onSubmit={submit} aria-busy={pending}>
          {register && (
            <label>
              Full name
              <input
                required
                name="full_name"
                autoComplete="name"
                minLength={2}
                maxLength={100}
                placeholder="Your full name"
              />
            </label>
          )}
          <label>
            Email address
            <input
              required
              name="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
            />
          </label>
          <div>
            <label htmlFor="password">Password</label>
            <div className="auth-password">
              <input
                required
                id="password"
                name="password"
                type={visible ? 'text' : 'password'}
                autoComplete={register ? 'new-password' : 'current-password'}
                maxLength={128}
                minLength={register ? 12 : 1}
                aria-describedby={register ? 'password-help' : undefined}
              />
              <button
                type="button"
                className="icon-btn"
                aria-label={visible ? 'Hide password' : 'Show password'}
                onClick={() => show(!visible)}
              >
                {visible ? <EyeOff size={19} /> : <Eye size={19} />}
              </button>
            </div>
            {register && (
              <small id="password-help">Use 12–128 characters.</small>
            )}
          </div>
          {(error || notice) && <p role="alert">{error || notice}</p>}
          <button className="button primary" disabled={pending}>
            {pending ? (
              <>
                <LoaderCircle className="auth-spin" size={18} />
                Please wait…
              </>
            ) : (
              <>
                {register ? 'Create Account' : 'Login'}
                <ArrowRight size={18} />
              </>
            )}
          </button>
        </form>
        {admin ? (
          <p>
            <Link to="/login">Customer login</Link>
          </p>
        ) : (
          <>
            <p>
              {register ? 'Already have an account?' : 'New to Motorix?'}{' '}
              <Link
                replace
                state={state}
                to={register ? '/login' : '/register'}
              >
                {register ? 'Login' : 'Create Account'}
              </Link>
            </p>
            {!register && (
              <p>
                <Link to="/admin/login">Admin login</Link>
              </p>
            )}
          </>
        )}
      </motion.section>
      {!admin && <CarShowcase register={register} />}
    </main>
  );
}
