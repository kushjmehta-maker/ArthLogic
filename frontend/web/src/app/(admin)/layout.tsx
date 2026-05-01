'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/lib/auth';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

const ADMIN_NAV = [
  { href: '/admin/dashboard', label: 'Overview',    icon: '▦' },
  { href: '/admin/users',     label: 'Users',       icon: '👥' },
  { href: '/admin/orders',    label: 'Orders',      icon: '📋' },
  { href: '/admin/risk',      label: 'Risk & Kill', icon: '🛡' },
  { href: '/admin/billing',   label: 'Billing',     icon: '💳' },
  { href: '/admin/audit',     label: 'Audit Log',   icon: '📜' },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, isLoading, refreshUser } = useAuthStore();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!user) {
      void refreshUser().then(() => {
        const u = useAuthStore.getState().user;
        if (!u) router.replace('/login');
        else if (u.role !== 'ADMIN') router.replace('/dashboard');
      });
    } else if (user.role !== 'ADMIN') {
      router.replace('/dashboard');
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (isLoading || !user) {
    return <div className="min-h-screen flex items-center justify-center"><div className="w-8 h-8 border-4 border-brand-600 border-t-transparent rounded-full animate-spin" /></div>;
  }

  return (
    <div className="flex h-screen bg-gray-950 text-gray-100">
      <aside className="w-56 bg-gray-900 border-r border-gray-800 flex flex-col">
        <div className="p-5 border-b border-gray-800">
          <span className="text-sm font-bold text-brand-400 uppercase tracking-widest">Admin Console</span>
        </div>
        <nav className="flex-1 py-4 px-2 space-y-0.5">
          {ADMIN_NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors',
                pathname.startsWith(item.href)
                  ? 'bg-brand-800/50 text-brand-300'
                  : 'text-gray-400 hover:bg-gray-800 hover:text-gray-100',
              )}
            >
              <span>{item.icon}</span>{item.label}
            </Link>
          ))}
        </nav>
        <div className="p-4 border-t border-gray-800 text-xs text-gray-500">
          {user.email}
        </div>
      </aside>
      <main className="flex-1 overflow-y-auto bg-gray-950">{children}</main>
    </div>
  );
}
