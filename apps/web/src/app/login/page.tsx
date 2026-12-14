'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowRight, BadgeDollarSign, Route, ShieldCheck, Warehouse } from 'lucide-react';
import type { RoleName } from '@vtp/shared';
import { BrandMark } from '@/components/shell';
import { Alert, Button, Field, Input } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { cx } from '@/lib/format';

const DEMO_PASSWORD = 'VtpDemo2026!';

const DEMO_ACCOUNTS: Array<{ role: RoleName; label: string; email: string; name: string; blurb: string; icon: typeof Warehouse }> = [
  { role: 'WAREHOUSE_MANAGER', label: 'Warehouse Manager', email: 'warehouse@vtp.demo', name: 'Priya Sharma · Toronto', blurb: 'Intake, inspections, yard', icon: Warehouse },
  { role: 'DISPATCHER', label: 'Dispatcher', email: 'dispatch@vtp.demo', name: 'Marc-André Tremblay', blurb: 'Drivers, loads, tracking', icon: Route },
  { role: 'FINANCE_MANAGER', label: 'Finance Manager', email: 'finance@vtp.demo', name: 'Jennifer Wong', blurb: 'Billing, invoices, AR', icon: BadgeDollarSign },
  { role: 'ADMIN', label: 'Administrator', email: 'admin@vtp.demo', name: 'Alex Morgan', blurb: 'Everything + system', icon: ShieldCheck },
];

const NETWORK: Array<[number, number, string]> = [
  [54, 150, 'Vancouver'],
  [142, 128, 'Calgary'],
  [150, 92, 'Edmonton'],
  [262, 146, 'Winnipeg'],
  [382, 190, 'Toronto'],
  [428, 160, 'Ottawa'],
  [452, 150, 'Montréal'],
  [540, 168, 'Halifax'],
];

function NetworkIllustration() {
  const [toronto, montreal, calgary] = [NETWORK[4]!, NETWORK[6]!, NETWORK[1]!];
  return (
    <svg viewBox="0 0 600 260" className="w-full" aria-hidden>
      <defs>
        <linearGradient id="route" x1="0" x2="1">
          <stop offset="0" stopColor="#5b8def" stopOpacity="0.15" />
          <stop offset="1" stopColor="#5b8def" stopOpacity="0.9" />
        </linearGradient>
      </defs>
      {NETWORK.slice(0, -1).map(([x, y], i) => {
        const [nx, ny] = NETWORK[i + 1]!;
        return <path key={i} d={`M${x},${y} Q${(x + nx) / 2},${Math.min(y, ny) - 28} ${nx},${ny}`} fill="none" stroke="url(#route)" strokeWidth="2" strokeDasharray="5 6" />;
      })}
      <path d={`M${calgary[0]},${calgary[1]} Q${(calgary[0] + toronto[0]) / 2},40 ${toronto[0]},${toronto[1]}`} fill="none" stroke="#8eacf8" strokeOpacity="0.5" strokeWidth="1.5" />
      <path d={`M${toronto[0]},${toronto[1]} Q420,230 ${montreal[0]},${montreal[1]}`} fill="none" stroke="#8eacf8" strokeOpacity="0.5" strokeWidth="1.5" />
      {NETWORK.map(([x, y, name]) => (
        <g key={name}>
          <circle cx={x} cy={y} r="9" fill="#5b8def" fillOpacity="0.18" />
          <circle cx={x} cy={y} r="4" fill="#ffffff" />
          <text x={x} y={y + 24} textAnchor="middle" fill="#b9cdfd" fontSize="11" fontFamily="inherit">
            {name}
          </text>
        </g>
      ))}
    </svg>
  );
}

function LoginForm() {
  const { login, status, user } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (status === 'authenticated' && user) router.replace(params.get('next') || user.home);
  }, [status, user, router, params]);

  const submit = async (e?: React.FormEvent, creds?: { email: string; password: string }) => {
    e?.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const u = await login(creds?.email ?? email, creds?.password ?? password);
      const next = params.get('next');
      router.replace(next && next.startsWith('/') && !next.startsWith('//') ? next : u.home);
    } catch (err) {
      setError((err as Error).message);
      setSubmitting(false);
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <section className="relative hidden overflow-hidden bg-brand-900 px-12 py-10 text-white lg:flex lg:flex-col">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(91,141,239,0.35),transparent_55%)]" />
        <div className="relative">
          <BrandMark inverted />
        </div>
        <div className="relative mt-auto max-w-xl">
          <p className="text-[13px] font-semibold tracking-[0.18em] text-brand-300 uppercase">Coast-to-coast vehicle logistics</p>
          <h1 className="mt-3 text-4xl leading-tight font-semibold tracking-tight">Every vehicle, from gate check-in to proof of delivery.</h1>
          <p className="mt-4 text-[15px] leading-relaxed text-brand-100/80">
            Terminal intake and inspections, driver dispatch and load tracking, and billing — one operational record across Toronto, Montréal and Calgary.
          </p>
        </div>
        <div className="relative mt-10">
          <NetworkIllustration />
        </div>
        <p className="relative mt-6 text-xs text-brand-200/60">Proof of concept · simulated data and tracking</p>
      </section>

      <section className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-[420px]">
          <div className="lg:hidden">
            <BrandMark />
          </div>
          <h2 className="mt-8 text-2xl font-semibold tracking-tight text-slate-900 lg:mt-0">Sign in</h2>
          <p className="mt-1 text-sm text-slate-500">Use your VTP operations account.</p>

          <form onSubmit={(e) => void submit(e)} className="mt-7 space-y-4" noValidate>
            {error && <Alert tone="danger">{error}</Alert>}
            <Field label="Email">
              <Input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@vtp.demo" required />
            </Field>
            <Field label="Password">
              <Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </Field>
            <Button type="submit" variant="primary" className="w-full" loading={submitting} disabled={!email || !password}>
              Sign in <ArrowRight className="size-4" />
            </Button>
          </form>

          <div className="mt-9">
            <div className="flex items-center gap-3">
              <div className="h-px flex-1 bg-slate-200" />
              <span className="text-xs font-medium text-slate-400">Demo accounts — one click sign-in</span>
              <div className="h-px flex-1 bg-slate-200" />
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              {DEMO_ACCOUNTS.map((a) => {
                const Icon = a.icon;
                return (
                  <button
                    key={a.role}
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      setEmail(a.email);
                      setPassword(DEMO_PASSWORD);
                      void submit(undefined, { email: a.email, password: DEMO_PASSWORD });
                    }}
                    className={cx(
                      'group rounded-xl border border-slate-200 bg-white p-3 text-left shadow-card transition hover:border-brand-300 hover:shadow-pop disabled:opacity-60',
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <span className="grid size-7 place-items-center rounded-lg bg-brand-50 text-brand-600 group-hover:bg-brand-600 group-hover:text-white">
                        <Icon className="size-4" />
                      </span>
                      <span className="text-[13px] font-semibold text-slate-900">{a.label}</span>
                    </span>
                    <span className="mt-2 block text-[12px] text-slate-500">{a.name}</span>
                    <span className="block text-[11.5px] text-slate-400">{a.blurb}</span>
                  </button>
                );
              })}
            </div>
            <p className="mt-3 text-center text-[11.5px] text-slate-400">
              Demo password <code className="rounded bg-slate-100 px-1 font-mono text-slate-600">{DEMO_PASSWORD}</code> (set by <code className="font-mono">DEMO_USER_PASSWORD</code>)
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
