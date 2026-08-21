'use client';

import { signIn, useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { GoogleIcon } from '@/components/icons/GoogleIcon';

export default function LoginPage() {
  const { status } = useSession();
  const router = useRouter();
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (status === 'authenticated') router.replace('/dashboard');
  }, [status, router]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-white px-4">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-8 shadow-[0_1px_2px_rgba(15,23,42,0.06)]">
        <h1 className="text-center text-3xl font-bold text-slate-900">Login</h1>

        <button
          disabled={status === 'loading'}
          onClick={() => signIn('google', { callbackUrl: '/dashboard' })}
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg bg-brand-100 py-3 text-sm font-medium text-slate-800 transition hover:bg-brand-200 disabled:opacity-50"
        >
          <GoogleIcon />
          Login with Google
        </button>

        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-slate-200" />
          <span className="text-xs text-slate-400">or sign up through email</span>
          <div className="h-px flex-1 bg-slate-200" />
        </div>

        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            setNotice('Email login isn’t available yet — please continue with Google.');
          }}
        >
          <input
            type="email"
            placeholder="Email ID"
            className="w-full rounded-lg bg-slate-100 px-4 py-3 text-sm text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-brand-400"
          />
          <input
            type="password"
            placeholder="Password"
            className="w-full rounded-lg bg-slate-100 px-4 py-3 text-sm text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-brand-400"
          />
          {notice && <p className="text-xs text-amber-600">{notice}</p>}
          <button
            type="submit"
            className="w-full rounded-lg bg-brand-600 py-3 text-sm font-medium text-white transition hover:bg-brand-700"
          >
            Login
          </button>
        </form>
      </div>
    </main>
  );
}
