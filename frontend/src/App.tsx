import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { HomeHero } from '@/components/HomeHero';
import { Nav } from '@/components/Nav';
import { SceneBoundary, SectionFailed, StaticYard } from '@/components/SceneBoundary';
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

const ClientOverlay = lazy(() =>
  import('@/components/ClientOverlay').then((m) => ({ default: m.ClientOverlay })),
);
const AdminDashboard = lazy(() =>
  import('@/pages/AdminDashboard').then((m) => ({ default: m.AdminDashboard })),
);

function AppShell() {
  const [adminOpen, setAdminOpen] = useState(() => /^\/admin\/?$/.test(window.location.pathname));
  const homeRef = useRef<HTMLDivElement>(null);
  const { active, revealed, overlay } = useStudio();

  // An open container covers the yard, so keep keyboard focus out of what's underneath
  useEffect(() => {
    if (homeRef.current) homeRef.current.inert = revealed !== null;
  }, [revealed, adminOpen]);

  if (adminOpen) {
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
    <div className="relative w-screen h-screen h-[100svh] overflow-hidden bg-[#180609] text-charcoal">
      <div ref={homeRef}>
        <Nav />
        <HomeHero />
        {/* Main 3D 7-Container Yard + Monumental PORTFOLIO Typography + Overhead Gantry Crane */}
        <SceneBoundary fallback={<StaticYard />}>
          <PortfolioDepotScene />
        </SceneBoundary>
      </div>

      {/* Seven Approved Container Interiors (Lazy-Loaded On Demand) */}
      <SceneBoundary key={active ?? 'yard'} fallback={<SectionFailed />}>
        <Suspense fallback={null}>
          {mountStudio && <StudioContainer />}
          {mountServices && <ServicesContainer />}
          {mountWork && <WorkContainer />}
          {mountWorkflow && <ProcessHarbourContainer />}
          {mountJourney && <ClientsCorridorContainer />}
          {mountInside && <StudioInsideModal />}
          {mountConnect && <ConnectModal />}

          {/* Nested Detail Overlays (Mounted Only When Open) */}
          {overlay.clientId !== null && <ClientOverlay />}
        </Suspense>
      </SceneBoundary>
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
