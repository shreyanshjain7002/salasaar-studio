import { lazy, Suspense, useState } from 'react';
import { Site } from '@/site/Site';

const AdminDashboard = lazy(() =>
  import('@/pages/AdminDashboard').then((m) => ({ default: m.AdminDashboard })),
);

export default function App() {
  const [adminOpen, setAdminOpen] = useState(() => /^\/admin\/?$/.test(window.location.pathname));

  if (!adminOpen) return <Site />;
  return (
    <Suspense fallback={<div className="fixed inset-0 bg-[#180609]" />}>
      <AdminDashboard
        onExit={() => {
          window.history.replaceState(null, '', '/');
          setAdminOpen(false);
        }}
      />
    </Suspense>
  );
}
