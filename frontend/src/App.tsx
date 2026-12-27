import { lazy, Suspense, useState } from 'react';
import { Nav } from '@/components/Nav';
import { StudioProvider, useStudio } from '@/state/studioState';
import { PortfolioDepotScene } from '@/three/PortfolioDepotScene';

// Code-split all 7 container interiors, nested overlays & admin so initial load only fetches the main 3D depot
const StudioContainer = lazy(() =>
  import('@/containers/StudioContainer').then((m) => ({ default: m.StudioContainer })),
);
const ServicesContainer = lazy(() =>
  import('@/containers/ServicesContainer').then((m) => ({ default: m.ServicesContainer })),
);
const WorkContainer = lazy(() =>
  import('@/containers/WorkContainer').then((m) => ({ default: m.WorkContainer })),
);
const ProcessHarbourContainer = lazy(() =>
  import('@/containers/WorkflowContainer').then((m) => ({ default: m.ProcessHarbourContainer })),
);
const ClientsCorridorContainer = lazy(() =>
  import('@/containers/JourneyContainer').then((m) => ({ default: m.ClientsCorridorContainer })),
);
const StudioInsideModal = lazy(() =>
  import('@/components/StudioInsideModal').then((m) => ({ default: m.StudioInsideModal })),
);
const ConnectModal = lazy(() =>
  import('@/components/ConnectModal').then((m) => ({ default: m.ConnectModal })),
);

const ServiceCategoryOverlay = lazy(() =>
  import('@/components/ServiceCategoryOverlay').then((m) => ({ default: m.ServiceCategoryOverlay })),
);
const ClientOverlay = lazy(() =>
  import('@/components/ClientOverlay').then((m) => ({ default: m.ClientOverlay })),
);
const ProcessStageOverlay = lazy(() =>
  import('@/components/ProcessStageOverlay').then((m) => ({ default: m.ProcessStageOverlay })),
);

const AdminDashboard = lazy(() =>
  import('@/pages/AdminDashboard').then((m) => ({ default: m.AdminDashboard })),
);

function AppShell() {
  const [adminOpen, setAdminOpen] = useState(false);
  const { active, revealed, overlay } = useStudio();

  if (adminOpen) {
    return (
      <Suspense fallback={<div className="fixed inset-0 bg-[#180609]" />}>
        <AdminDashboard onExit={() => setAdminOpen(false)} />
      </Suspense>
    );
  }

  // Mount each container when targeted by the crane (`active`) so its chunk preloads during lift,
  // while keeping all idle containers unmounted on initial load.
  const mountStudio = active === 'studio' || revealed === 'studio';
  const mountServices = active === 'services' || revealed === 'services';
  const mountWork = active === 'work' || revealed === 'work';
  const mountWorkflow = active === 'workflow' || revealed === 'workflow';
  const mountJourney = active === 'journey' || revealed === 'journey';
  const mountInside = active === 'inside' || revealed === 'inside';
  const mountConnect = active === 'connect' || revealed === 'connect';

  return (
    <div className="relative w-screen h-screen h-[100svh] overflow-hidden bg-[#FFFFFF] text-charcoal">
      <Nav />
      {/* Main 3D 7-Container Yard + Monumental PORTFOLIO Typography + Overhead Gantry Crane */}
      <PortfolioDepotScene />

      {/* Seven Approved Container Interiors (Lazy-Loaded On Demand) */}
      <Suspense fallback={null}>
        {mountStudio && <StudioContainer />}
        {mountServices && <ServicesContainer />}
        {mountWork && <WorkContainer />}
        {mountWorkflow && <ProcessHarbourContainer />}
        {mountJourney && <ClientsCorridorContainer />}
        {mountInside && <StudioInsideModal />}
        {mountConnect && <ConnectModal />}

        {/* Nested Detail Overlays (Mounted Only When Open) */}
        {overlay.serviceCategoryId !== null && <ServiceCategoryOverlay />}
        {overlay.clientId !== null && <ClientOverlay />}
        {overlay.processStageId !== null && <ProcessStageOverlay />}
      </Suspense>

      {/* Studio Admin Access */}
      <button
        onClick={() => setAdminOpen(true)}
        className="fixed bottom-4 right-4 z-40 text-[10px] uppercase tracking-[0.26em] text-white/90 hover:text-white border border-amber-300/45 hover:border-amber-300 px-3.5 py-2 bg-[#0F172A]/85 backdrop-blur-md shadow-md transition-colors"
      >
        Studio Admin
      </button>

      <noscript>
        <p>SALASAR STUDIO — Creative &amp; Digital Growth Agency. Combining creativity, innovation and business intelligence.</p>
      </noscript>
      <div className="sr-only">
        <p>SALASAR STUDIO interactive 3D shipping container portfolio.</p>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <StudioProvider>
      <AppShell />
    </StudioProvider>
  );
}
