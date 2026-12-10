import { useState } from 'react';
import { Nav } from '@/components/Nav';
import { StudioProvider } from '@/state/studioState';
import { PortfolioDepotScene } from '@/three/PortfolioDepotScene';
import { StudioContainer } from '@/containers/StudioContainer';
import { WorkServicesContainer } from '@/containers/WorkContainer';
import { AboutContainer } from '@/containers/AboutContainer';
import { ProcessHarbourContainer } from '@/containers/WorkflowContainer';
import { ClientsCorridorContainer } from '@/containers/JourneyContainer';
import { ServiceCategoryOverlay } from '@/components/ServiceCategoryOverlay';
import { ClientOverlay } from '@/components/ClientOverlay';
import { ProcessStageOverlay } from '@/components/ProcessStageOverlay';
import { StudioInsideModal } from '@/components/StudioInsideModal';
import { ConnectModal } from '@/components/ConnectModal';
import { AdminDashboard } from '@/pages/AdminDashboard';

function AppShell() {
  const [adminOpen, setAdminOpen] = useState(false);

  if (adminOpen) return <AdminDashboard onExit={() => setAdminOpen(false)} />;

  return (
    <div className="h-full bg-ivory text-charcoal">
      <Nav />
      {/* Main 3D 7-Container Depot + Giant PORTFOLIO Typography + Mechanical Crane */}
      <PortfolioDepotScene />

      {/* Seven Approved Container Interiors */}
      <StudioContainer />
      <WorkServicesContainer />
      <AboutContainer />
      <ProcessHarbourContainer />
      <ClientsCorridorContainer />
      <StudioInsideModal />
      <ConnectModal />

      {/* Nested Detail Overlays */}
      <ServiceCategoryOverlay />
      <ClientOverlay />
      <ProcessStageOverlay />

      {/* Studio Admin Access */}
      <button
        onClick={() => setAdminOpen(true)}
        className="fixed bottom-4 right-4 z-40 text-[10px] uppercase tracking-[0.26em] text-charcoal/70 hover:text-charcoal border border-champagne/40 hover:border-champagne px-3.5 py-2 bg-pearl/90 backdrop-blur-sm shadow-sm transition-colors"
      >
        Studio Admin
      </button>

      <noscript>
        <p>SALASAAR STUDIO — Creative &amp; Digital Growth Agency. Combining creativity, innovation and business intelligence.</p>
      </noscript>
      <div className="sr-only">
        <p>SALASAAR STUDIO interactive 3D shipping container portfolio.</p>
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
