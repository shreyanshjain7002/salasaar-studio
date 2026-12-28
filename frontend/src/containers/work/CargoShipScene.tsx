import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { ClientRow } from '@/lib/data';
import { OceanSunsetEnvironment } from './OceanSunsetEnvironment';
import { RealisticCargoVessel } from './RealisticCargoVessel';
import { ClientDeckContainer, type ContainerAnimPhase } from './ClientDeckContainer';
import {
  LOWER_LEVEL_Y,
  LOWER_ROW_Z,
  PRIMARY_CLIENT_BAY_SLOTS,
  type ShipViewMode,
} from './workConfig';

const DEFAULT_BAY_SLOT: readonly [number, number, number] = [0, LOWER_LEVEL_Y, LOWER_ROW_Z];

export interface ShipCameraCommand {
  mode: ShipViewMode | 'reset';
  nonce: number;
}

interface CargoShipSceneProps {
  clients: ClientRow[];
  activeClientId: string | null;
  activePhase: ContainerAnimPhase;
  cameraCommand?: ShipCameraCommand;
  replayNonce?: number;
  reducedMotion: boolean;
  onIntroFinished?: () => void;
  onSelectClient: (client: ClientRow) => void;
  onContainerDoorsOpened: (clientId: string) => void;
  onContainerReturned: (clientId: string) => void;
}

/**
 * Streamlined Cargo Ship Environment for Container 03 — OUR WORK:
 * - Fixed static eye-distance 3/4 framing (NO 360° OrbitControls, NO zoom-in/zoom-out, NO pan)
 * - Aspect-aware distance so both desktop and mobile viewports frame the entire ship cleanly
 * - Preserves all 10 clickable client containers (5 upper + 5 lower) and smooth showcase reveal
 */
export function CargoShipScene({
  clients,
  activeClientId,
  activePhase,
  reducedMotion,
  onSelectClient,
  onContainerDoorsOpened,
  onContainerReturned,
}: CargoShipSceneProps) {
  const { camera, size } = useThree();

  const fixedCam = useRef(new THREE.Vector3(23.0, 14.4, 25.2));
  const fixedTarget = useRef(new THREE.Vector3(4.2, 2.2, 0.0));
  const presentationAnchorRef = useRef(new THREE.Vector3(10.4, 7.2, 10.6));
  const focusCamRef = useRef(new THREE.Vector3(18.5, 10.2, 18.0));
  const currentLookAt = useRef(new THREE.Vector3(4.2, 2.2, 0.0));

  // Compute one calm, fixed eye-distance framing whenever viewport aspect changes
  useEffect(() => {
    const aspect = size.width / Math.max(size.height, 1);
    const isPortrait = aspect < 0.85;
    const isTablet = aspect >= 0.85 && aspect < 1.25;
    const distScale = isPortrait
      ? Math.min(1.85, 1.42 / Math.max(aspect, 0.42))
      : isTablet
        ? 1.18
        : 1.0;

    fixedCam.current.set(23.0 * distScale, 14.2 * distScale, 25.2 * distScale);
    fixedTarget.current.set(4.2, 2.2, 0.0);

    // Precompute clean client-container presentation anchor directly along the fixed sightline
    const horiz = new THREE.Vector3(
      fixedCam.current.x - fixedTarget.current.x,
      0,
      fixedCam.current.z - fixedTarget.current.z,
    ).normalize();
    const anchorX = THREE.MathUtils.clamp(fixedTarget.current.x + horiz.x * 4.2, -6, 14);
    const anchorZ = THREE.MathUtils.clamp(fixedTarget.current.z + horiz.z * 4.2, -9.5, 9.5);
    const anchorY = 7.4;
    const focusDist = isPortrait ? 14.8 : 11.6;

    presentationAnchorRef.current.set(anchorX, anchorY, anchorZ);
    focusCamRef.current.set(
      anchorX + horiz.x * focusDist,
      anchorY + (isPortrait ? 3.8 : 2.8),
      anchorZ + horiz.z * focusDist,
    );

    if (!activeClientId) {
      camera.position.copy(fixedCam.current);
      currentLookAt.current.copy(fixedTarget.current);
      camera.lookAt(fixedTarget.current);
    }
  }, [camera, size.width, size.height, activeClientId]);

  const selectionLocked = activeClientId !== null;

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const smooth = reducedMotion ? 1 : 1 - Math.pow(0.0018, dt);

    if (activeClientId && (activePhase === 'presenting' || activePhase === 'open')) {
      camera.position.lerp(focusCamRef.current, smooth);
      currentLookAt.current.lerp(presentationAnchorRef.current, smooth);
      camera.lookAt(currentLookAt.current);
      return;
    }

    if (activeClientId && activePhase === 'returning') {
      camera.position.lerp(fixedCam.current, smooth);
      currentLookAt.current.lerp(fixedTarget.current, smooth);
      camera.lookAt(currentLookAt.current);
      return;
    }

    // Idle state: keep camera strictly locked at the fixed eye distance
    if (camera.position.distanceToSquared(fixedCam.current) > 0.0004) {
      camera.position.lerp(fixedCam.current, smooth);
      currentLookAt.current.lerp(fixedTarget.current, smooth);
      camera.lookAt(currentLookAt.current);
    }
  });

  const tenClients = useMemo(() => clients.slice(0, 10), [clients]);

  return (
    <>
      <OceanSunsetEnvironment reducedMotion={reducedMotion} />

      <RealisticCargoVessel reducedMotion={reducedMotion} />

      {/* EXACTLY 10 PRIMARY INTERACTIVE CLIENT CONTAINERS (5 UPPER LEVEL + 5 LOWER LEVEL) */}
      {tenClients.map((client, idx) => {
        const slot = PRIMARY_CLIENT_BAY_SLOTS[idx] ?? DEFAULT_BAY_SLOT;
        const phase: ContainerAnimPhase =
          activeClientId === client.id ? activePhase : 'idle';
        return (
          <ClientDeckContainer
            key={client.id}
            client={client}
            index={idx}
            deckPosition={slot}
            phase={phase}
            selectionLocked={selectionLocked}
            reducedMotion={reducedMotion}
            presentationAnchorRef={presentationAnchorRef}
            onSelect={onSelectClient}
            onDoorsOpened={onContainerDoorsOpened}
            onReturnedToDeck={onContainerReturned}
          />
        );
      })}
    </>
  );
}
