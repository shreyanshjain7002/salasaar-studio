import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { getAdminSession } from '@/services/adminApi';
import { Site } from '@/site/Site';
import {
  clearAdminEntryLocation,
  hasAdminSessionHint,
  isAdminEntryLocation,
  setAdminSessionHint,
} from '@/utils/mobilePerf';

const AdminDashboard = lazy(() =>
  import('@/pages/AdminDashboard').then((m) => ({ default: m.AdminDashboard })),
);

export default function App() {
  const [adminOpen, setAdminOpen] = useState(isAdminEntryLocation);
  const [isVerifiedAdmin, setIsVerifiedAdmin] = useState(false);

  // Private entry: /admin, /#admin or Ctrl/Cmd+Shift+A
  useEffect(() => {
    const syncLocation = () => {
      if (isAdminEntryLocation()) setAdminOpen(true);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setAdminOpen(true);
      }
    };
    window.addEventListener('hashchange', syncLocation);
    window.addEventListener('popstate', syncLocation);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('hashchange', syncLocation);
      window.removeEventListener('popstate', syncLocation);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  // Only a browser that has signed in before asks the server, so visitors never trigger a 401
  useEffect(() => {
    if (adminOpen || !hasAdminSessionHint()) return;
    let cancelled = false;
    void getAdminSession().then((res) => {
      if (cancelled) return;
      const verified = Boolean(res.ok && res.data?.admin);
      if (!verified) setAdminSessionHint(false);
      setIsVerifiedAdmin(verified);
    });
    return () => {
      cancelled = true;
    };
  }, [adminOpen]);

  const handleExit = useCallback(() => {
    clearAdminEntryLocation();
    setAdminOpen(false);
  }, []);
  const handleSessionChange = useCallback((authenticated: boolean) => {
    setAdminSessionHint(authenticated);
    setIsVerifiedAdmin(authenticated);
  }, []);

  if (adminOpen) {
    return (
      <Suspense fallback={<div className="fixed inset-0 bg-[#180609]" />}>
        <AdminDashboard onExit={handleExit} onSessionChange={handleSessionChange} />
      </Suspense>
    );
  }
  return (
    <>
      <Site />
      {isVerifiedAdmin && (
        <button type="button" className="admin-entry" onClick={() => setAdminOpen(true)}>
          Studio Admin
        </button>
      )}
    </>
  );
}
