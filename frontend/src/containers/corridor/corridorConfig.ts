/**
 * Architectural dimensions and end-to-end camera traversal bounds
 * for Container 05 — The Client Corridor.
 *
 * Geometry layout:
 * - Bay 1 (Clients 1 & 2):  z = -4
 * - Bay 2 (Clients 3 & 4):  z = -12
 * - Bay 3 (Clients 5 & 6):  z = -20
 * - Bay 4 (Clients 7 & 8):  z = -28
 * - Bay 5 (Clients 9 & 10): z = -36  (panel spans z = -37.34 to -34.66)
 * - Closing pilasters:      z = -40
 * - Far-end sanctuary wall: z = -40.0 (SALASAR STUDIO arch closes the corridor right behind Bay 5)
 */
export const CORRIDOR_BAY_ZS = [-4, -12, -20, -28, -36] as const;
export const CORRIDOR_WIDTH = 7.6;
export const CORRIDOR_HEIGHT = 5.4;

/** Half of a client showcase panel's width along Z (panel width = 2.68). */
export const SHOWCASE_HALF_Z = 1.34;

/** Physical corridor geometry start (behind entrance camera) and far-end sanctuary wall. */
export const CORRIDOR_WALL_START_Z = 16;
export const CORRIDOR_WALL_END_Z = -40.0;

/**
 * Exact camera stopping distance in front of Bay 5's front edge (`-36 + 1.34 = -34.66`)
 * so that at 100% scroll (`endZ = -29.6`):
 * - All preceding bays (Bays 1–4, z = -4..-28) have been completely passed.
 * - Bay 5 (Clients 9 & 10 at z = -36) is 6.4 units ahead — 100% unclipped edge-to-edge & clickable
 *   on both 16:9 and 16:10 desktop/laptop screens.
 * - The far-end SALASAR STUDIO sanctuary wall (z = -40.0) is 10.4 units straight ahead,
 *   visibly closing the corridor endpoint with zero empty dead-zone.
 */
export const FINAL_BAY_VIEWING_OFFSET = 5.06;
export const CORRIDOR_CAMERA_END_Z =
  CORRIDOR_BAY_ZS[CORRIDOR_BAY_ZS.length - 1] + SHOWCASE_HALF_Z + FINAL_BAY_VIEWING_OFFSET; // -29.6

/** Responsive scroll budgets for effortless 0% -> 100% end-to-end traversal. */
export const CORRIDOR_WHEEL_SPAN_PX = 1200;
export const CORRIDOR_TOUCH_SPAN_PX = 950;

export function getCorridorResponsiveFov(viewportWidth: number): number {
  if (viewportWidth < 640) return 66;
  if (viewportWidth < 1024) return 58;
  return 52;
}

export interface CorridorCameraBounds {
  startZ: number;
  endZ: number;
  fov: number;
}

/**
 * Returns deterministic, geometry-derived camera bounds across desktop, tablet, and mobile.
 * Never clamps `endZ` prematurely back near Bay 3 or Bay 4 on narrower viewports.
 */
export function computeCorridorCameraBounds(viewportWidth: number): CorridorCameraBounds {
  const fov = getCorridorResponsiveFov(viewportWidth);
  const startZ = viewportWidth < 640 ? 8.0 : viewportWidth < 1024 ? 6.5 : 4.2;
  const endZ = CORRIDOR_CAMERA_END_Z; // -30.4
  return { startZ, endZ, fov };
}
