'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ShieldAlert } from 'lucide-react';
import { AppShell } from '@/components/shell';
import { Spinner } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { canAccess } from '@/lib/navigation';

export default function ProtectedLayout({ children }: { children: React.ReactNode }) {
  const { user, status } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (status === 'anonymous') router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [status, router, pathname]);

  if (status !== 'authenticated' || !user) {
    return (
      <div className="grid min-h-screen place-items-center">
        <Spinner className="size-6" />
      </div>
    );
  }

  return (
    <AppShell>
      {canAccess(pathname, user.role.name) ? (
        children
      ) : (
        <div className="mx-auto mt-16 max-w-md text-center">
          <div className="mx-auto grid size-12 place-items-center rounded-full bg-amber-50 text-amber-600">
            <ShieldAlert className="size-6" />
          </div>
          <h1 className="mt-4 text-lg font-semibold text-slate-900">You don’t have access to this area</h1>
          <p className="mt-1 text-sm text-slate-500">This module is restricted to other roles. Your workspace as {user.role.label} is available from the menu.</p>
          <Link href={user.home} className="mt-5 inline-flex h-9 items-center rounded-lg bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700">
            Go to my dashboard
          </Link>
        </div>
      )}
    </AppShell>
  );
}
