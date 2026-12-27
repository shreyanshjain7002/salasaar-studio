import { useEffect, useMemo, useRef, type ComponentRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, OrbitControls } from '@react-three/drei';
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
  cameraCommand: ShipCameraCommand;
  replayNonce: number;
  reducedMotion: boolean;
  onIntroFinished: () => void;
  onSelectClient: (client: ClientRow) => void;
  onContainerDoorsOpened: (clientId: string) => void;
  onContainerReturned: (clientId: string) => void;
}

type CameraRigMode = 'intro' | 'preset' | 'free';

function easeInOutCubic(u: number): number {
  const c = Math.min(Math.max(u, 0), 1);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

/**
 * Prevents the free-roaming 360° camera or pan target from clipping into the ocean,
 * vessel hull, cargo stacks, or aft navigation bridge.
 */
function clampCameraAndTarget(camera: THREE.Camera, target: THREE.Vector3) {
  target.x = THREE.MathUtils.clamp(target.x, -11, 15.5);
  target.y = THREE.MathUtils.clamp(target.y, 1.2, 5.8);
  target.z = THREE.MathUtils.clamp(target.z, -5.8, 5.8);

  // Never dip near or below the ocean waves
  if (camera.position.y < 1.5) {
    camera.position.y = 1.5;
  }

  // Keep camera outside the aft navigation bridge footprint
  if (
    camera.position.x > -24 &&
    camera.position.x < -11.5 &&
    Math.abs(camera.position.z) < 7.2 &&
    camera.position.y < 13.8
  ) {
    camera.position.y = 13.8;
  }

  // Keep camera above the midship/bow cargo deck if zoomed directly overhead
  if (
    camera.position.x >= -11.5 &&
    camera.position.x < 24.5 &&
    Math.abs(camera.position.z) < 6.8 &&
    camera.position.y < 5.4
  ) {
    camera.position.y = 5.4;
  }
}

/**
 * Complete 3D Cargo Ship Environment, Full 360° OrbitControls Exploration,
 * Camera Presets (3/4 Vessel View, Deck Overview, Reset Camera), and
 * Coordinated 10-Client Two-Level Container Presentation Rig.
 *
 * - Zero fake blue container lift: opens with a smooth golden-hour vessel reveal,
 *   then hands full 360° horizontal orbit, zoom, and pan control to the visitor.
 * - Any pointer drag / wheel / pinch immediately cancels the intro or preset lerp.
 * - Selecting any of the 10 containers computes a camera-relative presentation anchor
 *   so the doors open crisply in front of the visitor from ANY 360° orbit angle,
 *   and closing restores the visitor's exact prior vantage point.
 */
export function CargoShipScene({
  clients,
  activeClientId,
  activePhase,
  cameraCommand,
  replayNonce,
  reducedMotion,
  onIntroFinished,
  onSelectClient,
  onContainerDoorsOpened,
  onContainerReturned,
}: CargoShipSceneProps) {
  const { camera, size } = useThree();
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null);

  // Stable callback ref so parent re-renders never restart the intro sequence
  const onIntroFinishedRef = useRef(onIntroFinished);
  onIntroFinishedRef.current = onIntroFinished;

  const rigModeRef = useRef<CameraRigMode>(reducedMotion ? 'free' : 'intro');
  const introRef = useRef({
    elapsed: reducedMotion ? 99 : 0,
    doneSent: reducedMotion,
  });

  // Pre-allocated scratch vectors (zero per-frame allocations)
  const introStartCam = useRef(new THREE.Vector3(38, 8.2, 29));
  const introStartTarget = useRef(new THREE.Vector3(4.5, 2.4, -0.4));
  const presetCam = useRef(new THREE.Vector3(23.5, 14.5, 25.0));
  const presetTarget = useRef(new THREE.Vector3(4.2, 2.2, 0.0));
  const desiredCam = useRef(new THREE.Vector3(23.5, 14.5, 25.0));
  const desiredTarget = useRef(new THREE.Vector3(4.2, 2.2, 0.0));

  // Selection presentation anchor & saved pre-selection camera vantage
  const presentationAnchorRef = useRef(new THREE.Vector3(10.8, 7.2, 10.2));
  const focusCamRef = useRef(new THREE.Vector3(18.5, 10.2, 18.0));
  const savedCamRef = useRef(new THREE.Vector3(23.5, 14.5, 25.0));
  const savedTargetRef = useRef(new THREE.Vector3(4.2, 2.2, 0.0));
  const prevActiveIdRef = useRef<string | null>(null);
  const tmpDir = useRef(new THREE.Vector3());
  const tmpHoriz = useRef(new THREE.Vector3());

  const lastCommandNonceRef = useRef<number>(cameraCommand.nonce);
  const INTRO_DURATION = 2.4;

  const computePresetVectors = (mode: ShipViewMode | 'reset') => {
    const aspect = size.width / Math.max(size.height, 1);
    const isPortrait = aspect < 0.85;
    const isTablet = aspect >= 0.85 && aspect < 1.25;
    const distScale = isPortrait
      ? Math.min(1.72, 1.36 / Math.max(aspect, 0.45))
      : isTablet
        ? 1.18
        : 1.0;

    if (mode === 'birdseye') {
      presetCam.current.set(4.8, 28.5 * distScale, 15.0 * distScale);
      presetTarget.current.set(4.8, 1.8, 0.0);
    } else {
      // Signature elevated 3/4 golden-hour cargo vessel angle
      presetCam.current.set(23.0 * distScale, 14.4 * distScale, 25.2 * distScale);
      presetTarget.current.set(4.2, 2.2, 0.0);
    }
  };

  // Cinematic intro trigger when Container 03 opens or replay is requested
  useEffect(() => {
    computePresetVectors('quarter');
    if (reducedMotion) {
      introRef.current.elapsed = 99;
      introRef.current.doneSent = true;
      rigModeRef.current = 'free';
      camera.position.copy(presetCam.current);
      if (controlsRef.current) {
        controlsRef.current.target.copy(presetTarget.current);
        controlsRef.current.update();
      } else {
        camera.lookAt(presetTarget.current);
      }
      onIntroFinishedRef.current();
      return;
    }

    introRef.current.elapsed = 0;
    introRef.current.doneSent = false;
    rigModeRef.current = 'intro';
    camera.position.copy(introStartCam.current);
    if (controlsRef.current) {
      controlsRef.current.target.copy(introStartTarget.current);
      controlsRef.current.update();
    } else {
      camera.lookAt(introStartTarget.current);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [replayNonce, reducedMotion, camera]);

  // One-shot preset transition when the visitor clicks 3/4 Vessel View, Deck Overview, or Reset Camera
  useEffect(() => {
    if (cameraCommand.nonce === lastCommandNonceRef.current) return;
    lastCommandNonceRef.current = cameraCommand.nonce;
    if (activeClientId !== null) return;

    computePresetVectors(cameraCommand.mode);
    introRef.current.doneSent = true;
    onIntroFinishedRef.current();

    if (reducedMotion) {
      camera.position.copy(presetCam.current);
      if (controlsRef.current) {
        controlsRef.current.target.copy(presetTarget.current);
        controlsRef.current.update();
      } else {
        camera.lookAt(presetTarget.current);
      }
      rigModeRef.current = 'free';
    } else {
      rigModeRef.current = 'preset';
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraCommand, activeClientId, reducedMotion, camera]);

  // Snapshot visitor vantage & compute camera-relative 360° presentation focus on client selection
  useEffect(() => {
    const prevId = prevActiveIdRef.current;
    prevActiveIdRef.current = activeClientId;

    if (activeClientId && !prevId) {
      // Complete intro cleanly if a client was picked from the bottom manifest during reveal
      if (!introRef.current.doneSent) {
        introRef.current.doneSent = true;
        onIntroFinishedRef.current();
      }
      rigModeRef.current = 'free';

      const currentTarget = controlsRef.current
        ? controlsRef.current.target
        : presetTarget.current;

      savedCamRef.current.copy(camera.position);
      savedTargetRef.current.copy(currentTarget);

      // Build presentation anchor directly along the visitor's current horizontal azimuth
      const aspect = size.width / Math.max(size.height, 1);
      const isPortrait = aspect < 0.85;
      const focusDist = isPortrait ? 14.8 : 11.6;

      tmpHoriz.current.set(
        camera.position.x - currentTarget.x,
        0,
        camera.position.z - currentTarget.z,
      );
      if (tmpHoriz.current.lengthSq() < 0.25) {
        // Fallback azimuth if camera was directly overhead in Deck Overview
        tmpHoriz.current.set(0.65, 0, 0.76);
      }
      tmpHoriz.current.normalize();

      // Anchor floats cleanly above the cargo deck along the viewer's sightline
      const anchorX = THREE.MathUtils.clamp(currentTarget.x + tmpHoriz.current.x * 4.2, -6, 14);
      const anchorZ = THREE.MathUtils.clamp(currentTarget.z + tmpHoriz.current.z * 4.2, -9.5, 9.5);
      const anchorY = 7.4;
      presentationAnchorRef.current.set(anchorX, anchorY, anchorZ);

      // Position focus camera at a crisp 3/4 elevation facing the presenting container from the visitor's side
      focusCamRef.current.set(
        anchorX + tmpHoriz.current.x * focusDist,
        anchorY + (isPortrait ? 3.8 : 2.8),
        anchorZ + tmpHoriz.current.z * focusDist,
      );
    }
  }, [activeClientId, camera, size.width, size.height]);

  const selectionLocked = activeClientId !== null;

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const controls = controlsRef.current;
    const smooth = reducedMotion ? 1 : 1 - Math.pow(0.0018, dt);

    // 1. Coordinated client-container selection & return camera motion
    if (activeClientId && (activePhase === 'presenting' || activePhase === 'open')) {
      camera.position.lerp(focusCamRef.current, smooth);
      if (controls) {
        controls.target.lerp(presentationAnchorRef.current, smooth);
        controls.update();
      } else {
        camera.lookAt(presentationAnchorRef.current);
      }
      return;
    }

    if (activeClientId && activePhase === 'returning') {
      camera.position.lerp(savedCamRef.current, smooth);
      if (controls) {
        controls.target.lerp(savedTargetRef.current, smooth);
        controls.update();
      } else {
        camera.lookAt(savedTargetRef.current);
      }
      return;
    }

    // 2. Initial golden-hour cinematic reveal (interruptible at any time by pointer/wheel)
    if (rigModeRef.current === 'intro') {
      const intro = introRef.current;
      intro.elapsed += dt;
      const rawT = Math.min(intro.elapsed / INTRO_DURATION, 1);
      const t = easeInOutCubic(rawT);

      desiredCam.current.lerpVectors(introStartCam.current, presetCam.current, t);
      desiredTarget.current.lerpVectors(introStartTarget.current, presetTarget.current, t);
      camera.position.copy(desiredCam.current);

      if (controls) {
        controls.target.copy(desiredTarget.current);
        controls.update();
      } else {
        camera.lookAt(desiredTarget.current);
      }

      if (rawT >= 1) {
        rigModeRef.current = 'free';
        if (!intro.doneSent) {
          intro.doneSent = true;
          onIntroFinishedRef.current();
        }
      }
      return;
    }

    // 3. One-shot smooth glide to 3/4 Vessel View, Deck Overview, or Reset Camera
    if (rigModeRef.current === 'preset') {
      camera.position.lerp(presetCam.current, smooth);
      if (controls) {
        controls.target.lerp(presetTarget.current, smooth);
        controls.update();
      } else {
        camera.lookAt(presetTarget.current);
      }

      const camDistSq = camera.position.distanceToSquared(presetCam.current);
      const tgtDistSq = controls
        ? controls.target.distanceToSquared(presetTarget.current)
        : 0;

      if (camDistSq < 0.04 && tgtDistSq < 0.02) {
        camera.position.copy(presetCam.current);
        if (controls) {
          controls.target.copy(presetTarget.current);
          controls.update();
        }
        rigModeRef.current = 'free';
      }
      return;
    }

    // 4. Free 360-degree OrbitControls exploration — enforce anti-clip bounds only
    if (controls) {
      tmpDir.current.copy(controls.target);
      clampCameraAndTarget(camera, controls.target);
      if (tmpDir.current.distanceToSquared(controls.target) > 0.0001) {
        controls.update();
      }
    }
  });

  const tenClients = useMemo(() => clients.slice(0, 10), [clients]);

  return (
    <>
      <OrbitControls
        ref={controlsRef}
        makeDefault
        enabled={!selectionLocked}
        enableDamping
        dampingFactor={0.07}
        enableRotate
        enableZoom
        enablePan
        rotateSpeed={0.78}
        zoomSpeed={0.9}
        panSpeed={0.75}
        screenSpacePanning={false}
        minAzimuthAngle={-Infinity}
        maxAzimuthAngle={Infinity}
        minPolarAngle={0.18}
        maxPolarAngle={Math.PI / 2 - 0.08}
        minDistance={14}
        maxDistance={64}
        touches={{
          ONE: THREE.TOUCH.ROTATE,
          TWO: THREE.TOUCH.DOLLY_PAN,
        }}
        onStart={() => {
          // Immediately hand full control to the visitor if they drag/zoom/pan during intro or preset
          if (rigModeRef.current !== 'free') {
            rigModeRef.current = 'free';
            if (!introRef.current.doneSent) {
              introRef.current.doneSent = true;
              onIntroFinishedRef.current();
            }
          }
        }}
      />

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

      {/* Baked Contact Shadow grounding cargo stacks onto the steel vessel deck (frames={1} = zero per-frame cost) */}
      <ContactShadows
        position={[4.8, 0.34, 0]}
        opacity={0.44}
        scale={34}
        blur={1.6}
        far={6}
        frames={1}
        resolution={256}
        color="#0A0F18"
      />
    </>
  );
}
