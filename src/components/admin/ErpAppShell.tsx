'use client';
import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import { registerSW } from '@/lib/erp-app';

/** On every ERP page (sign-in included): installs the app's service worker and shows when the device is offline. */
export function ErpAppShell() {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    registerSW();
    const on = () => setOffline(!navigator.onLine);
    on();
    window.addEventListener('online', on);
    window.addEventListener('offline', on);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', on); };
  }, []);
  if (!offline) return null;
  return (
    <div role="status" data-testid="offline-bar" className="fixed inset-x-0 top-0 z-[120] flex items-center justify-center gap-2 bg-amber-500 px-4 py-1.5 text-center text-[13px] font-semibold text-forest-950 shadow">
      <WifiOff className="size-4 shrink-0" />
      অফলাইন: আগে খোলা পেজ দেখাচ্ছে। নতুন কিছু সেভ করতে ইন্টারনেট লাগবে।
    </div>
  );
}
