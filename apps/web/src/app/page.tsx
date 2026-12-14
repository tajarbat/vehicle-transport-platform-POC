'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Spinner } from '@/components/ui';
import { useAuth } from '@/lib/auth';

export default function Home() {
  const { user, status } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (status === 'authenticated' && user) router.replace(user.home);
    if (status === 'anonymous') router.replace('/login');
  }, [status, user, router]);
  return (
    <div className="grid min-h-screen place-items-center">
      <Spinner className="size-6" />
    </div>
  );
}
