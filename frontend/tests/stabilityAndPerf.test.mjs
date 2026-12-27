import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.resolve(__dirname, '..', 'src');

function readSrc(relPath) {
  return fs.readFileSync(path.join(SRC, relPath), 'utf8');
}

test('Container 07 (AppCubeBlock) never resets animated group position on render/hover and preserves stationary landing', () => {
  const src = readSrc('containers/connect/AppCubeBlock.tsx');

  // Must NOT pass inline position prop on the useFrame-controlled groupRef (root cause of hover teleport jump)
  assert.doesNotMatch(
    src,
    /<group\s+ref=\{groupRef\}[^>]*\bposition=/,
    'AppCubeBlock groupRef must not receive a JSX position prop that fights useFrame',
  );

  // Drop effect must not re-run when responsive positionX/positionZ change
  assert.match(src, /\}, \[dropped, delayMs, reducedMotion\]\);/);

  // Brand palette colors must be hoisted outside sampleAppColor (no per-vertex new THREE.Color)
  const sampleFnMatch = src.match(/function sampleAppColor[\s\S]*?^}/m);
  assert.ok(sampleFnMatch, 'sampleAppColor must exist');
  assert.doesNotMatch(
    sampleFnMatch[0],
    /new THREE\.Color/,
    'sampleAppColor must reuse pre-allocated THREE.Color constants',
  );

  // Shared sculpted material & memoization & cursor cleanup on unmount
  assert.match(src, /SHARED_SCULPTED_LOGO_MATERIAL/);
  assert.match(src, /export const AppCubeBlock = memo\(/);
  assert.match(src, /document\.body\.style\.cursor = 'auto'/);
});

test('Container 07 (DaytimeOceanEnvironment, ConnectContainer & ConnectModal) uses daytime blue ocean, GPU shader waves, and email-only Q&A modal', () => {
  const oceanSrc = readSrc('containers/connect/DaytimeOceanEnvironment.tsx');
  const connectSrc = readSrc('containers/ConnectContainer.tsx');
  const connectModalSrc = readSrc('components/ConnectModal.tsx');
  const inquiryModalSrc = readSrc('containers/connect/ClientInquiryModal.tsx');
  const inquiryApiSrc = readSrc('services/inquiryApi.ts');

  // Wave must run on GPU ShaderMaterial with zero CPU .computeVertexNormals() calls
  assert.match(oceanSrc, /new THREE\.ShaderMaterial\(/);
  assert.doesNotMatch(oceanSrc, /\.computeVertexNormals\(/);
  assert.match(oceanSrc, /export const DaytimeOceanEnvironment = memo\(/);

  // All sunset elements (sun disc, sun glow, sun path, orange/peach sunset sky) must be removed
  assert.doesNotMatch(
    oceanSrc,
    /SunsetSkyDome|createSunsetCloudTexture|createSunGlowTexture|createSunPathTexture|circleGeometry|EBA484|F7BC73|FFB86C/,
    'Container 07 must have zero sunset sky, visible sun disc, or golden sun-path remnants',
  );
  assert.doesNotMatch(
    connectSrc,
    /SunsetOceanEnvironment|EBA484|EFA984|FFCA7A|FFB86C/,
    'ConnectContainer must use clear daytime lighting and DaytimeOceanEnvironment',
  );

  // ConnectContainer ContactShadows must be baked (frames={1}) and resolution-capped, and DPR capped at 1.5
  assert.match(connectSrc, /<ContactShadows[\s\S]*?frames=\{1\}[\s\S]*?resolution=\{256\}/);
  assert.match(connectSrc, /dpr=\{isMobileViewport \? 1 : \[1, 1\.5\]\}/);
  assert.doesNotMatch(connectSrc, /getTarget=\{\(\) => cameraTarget\}/);

  // ConnectModal replaces ContactPanel invocation with ClientInquiryModal
  assert.match(connectModalSrc, /<ClientInquiryModal/);
  assert.doesNotMatch(connectModalSrc, /<ContactPanel|from '@\/containers\/connect\/ContactPanel'/);

  // Container 07 UI & Q&A Modal must strictly follow SALASAAR Royal Burgundy & Antique Gold (zero cyan/navy UI)
  assert.match(connectModalSrc, /#4A0D16/);
  assert.match(connectModalSrc, /#D4A63D/);
  assert.match(connectModalSrc, /#F3CD75/);
  assert.match(inquiryModalSrc, /#4A0D16/);
  assert.match(inquiryModalSrc, /#710F1B/);
  assert.match(inquiryModalSrc, /#D4A63D/);
  assert.doesNotMatch(connectModalSrc, /#06243E|#0A4E82|#7BE4F8|#6BE0FA|#031F38/);
  assert.doesNotMatch(inquiryModalSrc, /#06243E|#093254|#7BE4F8|#5AD6F4|#031B30/);
  // Ocean uses smooth continuous FBM shader (no blocky low-res bump tile or floating reflection ovals)
  assert.match(oceanSrc, /float waterFbm\(/);
  assert.doesNotMatch(oceanSrc, /AppBlockWaterReflections|createOceanRippleBumpTexture/);

  // Client Inquiry flow must have ZERO browser storage or database calls
  for (const src of [inquiryModalSrc, inquiryApiSrc]) {
    const codeOnly = src.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    assert.doesNotMatch(codeOnly, /localStorage|sessionStorage|indexedDB|readLocalDatabase/i);
  }
});

test('Container 03 (ClientDeckContainer & CargoShipScene) prevents hover/re-render transform snapping and shares geometries', () => {
  const deckSrc = readSrc('containers/work/ClientDeckContainer.tsx');
  const shipSrc = readSrc('containers/work/CargoShipScene.tsx');
  const workSrc = readSrc('containers/WorkContainer.tsx');

  // Animated rootRef group must NEVER receive inline JSX position prop
  assert.doesNotMatch(
    deckSrc,
    /<group\s+ref=\{rootRef\}[^>]*\bposition=/,
    'ClientDeckContainer rootRef must not receive a JSX position prop that fights useFrame',
  );

  // Must use useLayoutEffect initialization, React.memo, shared geometry/material pools, and pointer-events-none Html
  assert.match(deckSrc, /useLayoutEffect\(/);
  assert.match(deckSrc, /export const ClientDeckContainer = memo\(/);
  assert.match(deckSrc, /const SHARED_GEO =/);
  assert.match(deckSrc, /const SHARED_MAT =/);
  assert.match(deckSrc, /<Html[^>]*pointerEvents:\s*'none'/);

  // CargoShipScene must avoid inline fallback slot arrays and bake ContactShadows
  assert.match(shipSrc, /const DEFAULT_BAY_SLOT/);
  assert.match(shipSrc, /<ContactShadows[\s\S]*?frames=\{1\}[\s\S]*?resolution=\{256\}/);
  assert.match(workSrc, /dpr=\{isMobileViewport \? 1 : \[1, 1\.5\]\}/);
});

test('Main 3D Depot (PortfolioDepotScene, materials, PortEnvironment, CameraController) fixes hover snaps and instances repeated geometry', () => {
  const depotSrc = readSrc('three/PortfolioDepotScene.tsx');
  const materialsSrc = readSrc('three/materials.tsx');
  const portSrc = readSrc('three/PortEnvironment.tsx');
  const camSrc = readSrc('three/CameraController.tsx');

  // Crane & hero containers must not carry inline position props on useFrame-animated refs
  assert.doesNotMatch(depotSrc, /<group ref=\{bridgeRef\}[^>]*position=/);
  assert.doesNotMatch(depotSrc, /<group ref=\{carriageRef\}[^>]*position=/);
  assert.doesNotMatch(depotSrc, /<group ref=\{gripHeadRef\}[^>]*position=/);
  assert.doesNotMatch(depotSrc, /<group ref=\{leftArmRef\}[^>]*position=/);
  assert.doesNotMatch(depotSrc, /<group ref=\{rightArmRef\}[^>]*position=/);
  assert.doesNotMatch(
    depotSrc,
    /containerRefs\.current\[slot\.id\] = el;[\s\S]{0,120}\bposition=\[/,
    'Hero container groups must not pass inline JSX position props that snap lifted containers on hover',
  );

  // Tab-visibility pause on frameloop
  assert.match(depotSrc, /visibilitychange/);
  assert.match(depotSrc, /frameloop=\{revealed \|\| tabHidden \? 'demand' : 'always'\}/);

  // GPU instancing in materials.tsx, clean white default background, and preserved foreground in PortEnvironment.tsx
  assert.match(materialsSrc, /<instancedMesh/);
  assert.match(materialsSrc, /export const ShippingContainerMesh = memo\(/);
  assert.match(materialsSrc, /export const StudioLighting = memo\(/);
  assert.match(portSrc, /export const PortEnvironment = memo\(/);
  assert.doesNotMatch(portSrc, /DaylightSkyAndClouds|OceanContainerShip|DistantSTSCrane|HarborSeagulls/);
  assert.match(portSrc, /PortWorker/);
  assert.match(portSrc, /DockForkliftAndCrates/);
  assert.match(portSrc, /createConcreteDockTextures/);

  // Main depot plain white default, no blue fog, zero-lag GPU-composited HTML backdrop behind transparent WebGL canvas, and dynamic PORTFOLIO heading colour
  assert.match(depotSrc, /bg-\[#FFFFFF\]/);
  assert.match(depotSrc, /alpha: true/);
  assert.doesNotMatch(depotSrc, /<fog attach="fog"/);
  assert.doesNotMatch(depotSrc, /<color attach="background"/, 'Transparent WebGL canvas allows zero-lag MainPageBackdropLayer behind 3D foreground');
  assert.match(depotSrc, /<MainPageBackdropLayer\b/);
  assert.match(depotSrc, /preloader\.decode/);
  assert.match(depotSrc, /object-cover/);
  assert.doesNotMatch(depotSrc, /camera\.position\.x \* 0\.5|generateMipmaps = true/);
  assert.match(depotSrc, /w-screen h-screen h-\[100svh\] h-\[100dvh\] overflow-hidden/);
  assert.match(depotSrc, /deriveHeadingPalette/);

  // CameraController delta clamp & convergence early-return
  assert.match(camSrc, /Math\.min\(rawDelta, 0\.05\)/);
  assert.match(camSrc, /distanceToSquared/);
});

test('Main Page Appearance admin tab and Studio logo preservation remain intact', () => {
  const adminSrc = readSrc('pages/AdminDashboard.tsx');
  const appearanceSrc = readSrc('components/AdminAppearanceSection.tsx');
  const studioSrc = readSrc('containers/StudioContainer.tsx');
  const storySrc = readSrc('containers/studio/ExploreOurStory.tsx');

  // Admin Appearance section integrated into existing authenticated dashboard
  assert.match(adminSrc, /id: 'appearance', label: 'Main Page Appearance'/);
  assert.match(adminSrc, /<AdminAppearanceSection /);
  assert.match(appearanceSrc, /type="color"/);
  assert.match(appearanceSrc, /emitDataRefresh\(\)/);
  assert.match(appearanceSrc, /Remove & Restore White/);

  // SALASAR Studio brand logo preserved in Container 01 About / Studio & completely independent of Neon/Admin APIs
  assert.match(studioSrc, /STUDIO_LOGO_PATH/);
  assert.match(storySrc, /STUDIO_LOGO_PATH/);
  assert.doesNotMatch(studioSrc, /from '@\/lib\/data'|useStudioProfile|useSiteSetting|useContactDetails/);
  assert.doesNotMatch(storySrc, /from '@\/lib\/data'|useStudioProfile|useSiteSetting|useContactDetails/);
});

test('Official client display names, canonical slugs, and Container 07 contact email are standardized portfolio-wide', () => {
  const fallbackSrc = readSrc('lib/fallbackData.ts');
  const logosSrc = readSrc('containers/corridor/clientLogos.ts');
  const connectConfigSrc = readSrc('containers/connect/connectConfig.ts');
  const connectModalSrc = readSrc('components/ConnectModal.tsx');
  const contactPanelSrc = readSrc('containers/connect/ContactPanel.tsx');

  // All 10 official client names & canonical slugs match Neon seed
  assert.match(fallbackSrc, /name:\s*'Kalyan Medicare',\s*slug:\s*'kalyan-medicare'/);
  assert.match(fallbackSrc, /name:\s*'Gupta Industries',\s*slug:\s*'gupta-industries'/);
  assert.match(fallbackSrc, /name:\s*'Diya Enterprises',\s*slug:\s*'diya-enterprises'/);
  assert.match(fallbackSrc, /name:\s*'Argha Designers',\s*slug:\s*'argha-designers'/);
  assert.match(fallbackSrc, /name:\s*'Shree Duggar',\s*slug:\s*'shree-duggar'/);
  assert.match(fallbackSrc, /name:\s*"Osiya by Bafna's",\s*slug:\s*'osiya-by-bafnas'/);
  assert.match(fallbackSrc, /name:\s*'Rajgharana',\s*slug:\s*'rajgharana'/);
  assert.match(fallbackSrc, /name:\s*'Salasar Wedding Decor',\s*slug:\s*'salasar-wedding-decor'/);
  assert.match(fallbackSrc, /name:\s*'Nakhrali Restaurant',\s*slug:\s*'nakhrali-restaurant'/);
  assert.match(fallbackSrc, /name:\s*'15 AD',\s*slug:\s*'15-ad'/);

  assert.match(logosSrc, /clientName:\s*'Gupta Industries'/);
  assert.match(logosSrc, /clientName:\s*'Argha Designers'/);
  assert.match(logosSrc, /clientName:\s*"Osiya by Bafna's"/);
  assert.match(logosSrc, /clientName:\s*'Rajgharana'/);
  assert.match(logosSrc, /clientName:\s*'Nakhrali Restaurant'/);

  // Zero outdated display names in fallbackData or clientLogos
  for (const src of [fallbackSrc, logosSrc]) {
    assert.doesNotMatch(src, /'Gupta Industry'/);
    assert.doesNotMatch(src, /'Argha Designer'/);
    assert.doesNotMatch(src, /"Oriya & by Bafna's"/);
    assert.doesNotMatch(src, /'Raj Gharna'/);
    assert.doesNotMatch(src, /'Rajgarana'/);
    assert.doesNotMatch(src, /'Nakhrali Restaurent'/);
  }

  // Container 07 email standardized to salasar.studioo@gmail.com everywhere (no conflicting salasarstudioo@gmail.com)
  for (const src of [fallbackSrc, connectConfigSrc, connectModalSrc, contactPanelSrc]) {
    assert.match(src, /salasar\.studioo@gmail\.com/);
    assert.doesNotMatch(src, /salasarstudioo@gmail\.com/);
  }
});

test('Container 03 (Our Work) enforces two-level 10-client layout, 360-degree orbit exploration, and 25/75 showcase', () => {
  const workConfigSrc = readSrc('containers/work/workConfig.ts');
  const vesselSrc = readSrc('containers/work/RealisticCargoVessel.tsx');
  const shipSrc = readSrc('containers/work/CargoShipScene.tsx');
  const workSrc = readSrc('containers/WorkContainer.tsx');
  const showcaseSrc = readSrc('containers/work/ClientShowcaseModal.tsx');

  // Exact two-level 10-client placement: 5 Upper (Y=2.75, Z=-1.75) + 5 Lower (Y=1.13, Z=+1.75)
  assert.match(workConfigSrc, /export const LOWER_LEVEL_Y = 1\.13/);
  assert.match(workConfigSrc, /export const UPPER_LEVEL_Y = 2\.75/);
  assert.match(workConfigSrc, /export const UPPER_ROW_Z = -1\.75/);
  assert.match(workConfigSrc, /export const LOWER_ROW_Z = 1\.75/);
  const upperSlots = workConfigSrc.match(/\[CLIENT_BAY_XS\[\d\], UPPER_LEVEL_Y, UPPER_ROW_Z\]/g) ?? [];
  const lowerSlots = workConfigSrc.match(/\[CLIENT_BAY_XS\[\d\], LOWER_LEVEL_Y, LOWER_ROW_Z\]/g) ?? [];
  assert.equal(upperSlots.length, 5, 'Upper level must define exactly 5 primary client containers (01–05)');
  assert.equal(lowerSlots.length, 5, 'Lower level must define exactly 5 primary client containers (06–10)');

  // Supporting non-interactive cargo layer directly underneath Upper Level Clients 01–05
  assert.match(vesselSrc, /for \(let b = 0; b < CLIENT_BAY_XS\.length; b\+\+\)/);
  assert.match(vesselSrc, /x:\s*CLIENT_BAY_XS\[b\],[\s\S]*?y:\s*LOWER_LEVEL_Y,[\s\S]*?z:\s*UPPER_ROW_Z/);
  assert.match(vesselSrc, /export const RealisticCargoVessel = memo\(/);

  // Full 360-degree OrbitControls with touch support, anti-clip clamping, and camera presets
  assert.match(shipSrc, /<OrbitControls/);
  assert.match(shipSrc, /minAzimuthAngle=\{-Infinity\}/);
  assert.match(shipSrc, /maxAzimuthAngle=\{Infinity\}/);
  assert.match(shipSrc, /ONE:\s*THREE\.TOUCH\.ROTATE/);
  assert.match(shipSrc, /TWO:\s*THREE\.TOUCH\.DOLLY_PAN/);
  assert.match(shipSrc, /function clampCameraAndTarget\(/);
  assert.match(shipSrc, /enabled=\{!selectionLocked\}/);

  // Explicit camera preset buttons preserved; bottom manifest & upper-left instruction ribbon removed
  assert.match(workSrc, /3\/4 Vessel View/);
  assert.match(workSrc, /Deck Overview/);
  assert.match(workSrc, /Reset Camera/);
  assert.doesNotMatch(workSrc, /Ten primary client containers/);
  assert.doesNotMatch(workSrc, /Drag to orbit 360/);

  // Approved white upper hull (#F4F1EA), Royal Crimson lower hull (#8B1220), and vibrant 10-colour containers
  assert.match(vesselSrc, /#F4F1EA/);
  assert.match(vesselSrc, /#8B1220/);
  for (const hex of ['#1687C9', '#32A88A', '#D96B2B', '#16865B', '#B51E36', '#8739C9', '#D94C9B', '#E5B52F', '#28AEB2']) {
    assert.match(workConfigSrc, new RegExp(hex, 'i'), `Missing vibrant container color ${hex}`);
  }

  // 25/75 desktop client showcase preserved (3/12 left visual gallery, 9/12 right client details & video gallery)
  assert.match(showcaseSrc, /lg:col-span-3/);
  assert.match(showcaseSrc, /lg:col-span-9/);
  assert.match(showcaseSrc, /Upper Deck[\s\S]*Lower Deck/);

  // Container 03 daytime blue sky/ocean environment: no sun disc, no sunset horizon cranes
  const envSrc = readSrc('containers/work/OceanSunsetEnvironment.tsx');
  assert.doesNotMatch(envSrc, /DistantHorizonPortMachinery/);
  assert.doesNotMatch(envSrc, /sunCore|sunHalo|horizonWarm/);
  assert.match(envSrc, /<color attach="background" args=\{\['#7BB6EA'\]\} \/>/);
});

test('Client Project form keeps Client (Neon records) and Platform (Instagram, YouTube, etc.) strictly separate with all 8 fields', () => {
  const adminSrc = readSrc('pages/AdminDashboard.tsx');

  // Supported platforms dropdown retains Instagram, YouTube, and other supported platforms
  assert.match(adminSrc, /const SUPPORTED_PROJECT_PLATFORMS = \[/);
  assert.match(adminSrc, /'Instagram'/);
  assert.match(adminSrc, /'YouTube'/);
  assert.match(adminSrc, /function getPlatformSelectOptions\(/);

  // Client dropdown is dynamically populated from active Neon clients (by UUID c.id), never platform values
  assert.match(adminSrc, /aria-label="Client"[\s\S]*?activeClients\.map\(\(c\) => \(/);
  assert.match(adminSrc, /aria-label="Platform"[\s\S]*?getPlatformSelectOptions\(newProject\.platform\)/);

  // All 8 separated fields exist in the Client Project form
  assert.match(adminSrc, /label="Project Name"/);
  assert.match(adminSrc, /label="Published Date"/);
  assert.match(adminSrc, /label="Description"/);
  assert.match(adminSrc, /label="Project Video \(Platform URL or Cloudflare R2 upload\)"/);
  assert.match(adminSrc, /label="Project Thumbnail \(Image URL or Cloudflare R2 upload\)"/);
  assert.match(adminSrc, /aria-label="Publication Status"/);
});

test('Container 02 (Services), Container 04 (Workflow Earth & Space), and data.ts prevent render churn and enforce scene architecture', () => {
  const servicesSrc = readSrc('containers/ServicesContainer.tsx');
  const serviceDetailSrc = readSrc('containers/services/ServiceDetailPage.tsx');
  const workflowSrc = readSrc('containers/process/WorkflowEcosystemScene.tsx');
  const workflowContainerSrc = readSrc('containers/WorkflowContainer.tsx');
  const earthSrc = readSrc('containers/process/EarthSpaceBackdrop.tsx');
  const processContentSrc = readSrc('containers/process/processContent.ts');
  const dataSrc = readSrc('lib/data.ts');

  // ServicesContainer ExhibitionDisplayBooth must not pass inline rotation fighting useFrame sway
  assert.doesNotMatch(servicesSrc, /<group ref=\{boothRef\}[^>]*rotation=/);
  assert.match(servicesSrc, /const ExhibitionDisplayBooth = memo\(/);

  // Container 02 visual upgrade: UPGRADE 01-05, full-page burgundy, pure burgundy floor, golden bg particles, fixed no-zoom camera
  assert.match(servicesSrc, /UPGRADE \$\{asset\.displayNumber\}/);
  assert.doesNotMatch(servicesSrc, /DISPLAY \$\{asset\.displayNumber\}/);
  assert.doesNotMatch(servicesSrc, /FIVE-DISPLAY EXHIBITION/);
  assert.doesNotMatch(servicesSrc, /Select Any Display/);
  assert.doesNotMatch(servicesSrc, /Sparkles/);
  assert.doesNotMatch(servicesSrc, /#0E0406|#1A0508|#0D0608/);
  assert.match(servicesSrc, /<color attach="background" args=\{\['#340810'\]\} \/>/);
  assert.match(servicesSrc, /color="#3A0812"/);
  assert.match(servicesSrc, /envMapIntensity=\{0\.14\}/);
  assert.match(servicesSrc, /<ExhibitionBackgroundParticles /);
  assert.match(servicesSrc, /addEventListener\('wheel', blockZoom/);
  assert.match(servicesSrc, /addEventListener\('touchmove', blockPinchTouch/);
  assert.doesNotMatch(servicesSrc, /OrbitControls/);
  assert.match(servicesSrc, /position: \[0, 2\.0, 21\.5\]/);
  assert.match(servicesSrc, /position: \[0, 2\.35, z\]/);

  // Container 02 centred Service Detail Modal (keeps exhibition visible behind modal)
  assert.match(serviceDetailSrc, /max-w-\[1150px\]/);
  assert.match(serviceDetailSrc, /backdrop-blur-\[6px\]/);
  assert.doesNotMatch(serviceDetailSrc, /w-screen h-\[100dvh\]/);
  assert.match(serviceDetailSrc, /BACK TO EXHIBITION/);
  assert.match(serviceDetailSrc, /UPGRADE \{asset\.displayNumber\}/);
  assert.match(serviceDetailSrc, /OUR SERVICES/);
  assert.match(serviceDetailSrc, /onClick=\{onReturnToExhibition\}/);
  assert.match(serviceDetailSrc, /e\.stopPropagation\(\)/);

  // Container 04: SINGLE crisp static local Earth image (/assets/earth/earth-night.png) behind transparent 3D scene
  // + static upper-sky starfield + stationary central 3D Moon with embossed borderless SALASAR logo + 5 independent floating islands
  const moonSrc = readSrc('containers/process/CentralMoon3D.tsx');
  const islandsSrc = readSrc('containers/process/WorkflowIslands3D.tsx');
  assert.match(workflowSrc, /<EarthSpaceBackdrop \/>/);
  assert.match(workflowSrc, /<StaticDeepSpaceStarfield /);
  assert.match(workflowSrc, /alpha: true/);
  assert.doesNotMatch(workflowSrc, /<color attach="background"/, 'Transparent WebGL canvas must not paint an opaque background over earth-night.png');
  assert.match(workflowSrc, /<StationaryCentralMoon /);
  assert.doesNotMatch(workflowSrc, /GoldenRadialBridge|StationaryCentralHub/);
  assert.doesNotMatch(islandsSrc, /GoldenRadialBridge|StationaryCentralHub/);
  assert.match(moonSrc, /moon-lroc-nasa\.jpg/);
  assert.match(moonSrc, /salasar-logo-transparent\.png/);
  assert.match(moonSrc, /position=\{\[0, 0\.35, 0\]\} scale=\{0\.7\}/);
  assert.match(moonSrc, /color="#F4F5F7"/);
  assert.match(moonSrc, /color="#F8FAFC"/);
  assert.doesNotMatch(moonSrc, /useFrame\(/, 'Central 3D Moon must remain completely stationary');
  assert.doesNotMatch(moonSrc, /boxGeometry|cylinderGeometry/, 'Central Moon must have no rectangular logo frame or pedestal');
  for (const processAsset of [
    'assets/earth/earth-night.png',
    'assets/process/moon-lroc-nasa.jpg',
    'assets/process/salasar-logo-transparent.png',
  ]) {
    const assetDiskPath = path.resolve(__dirname, '..', 'public', processAsset);
    assert.equal(fs.existsSync(assetDiskPath), true, `Missing Container 04 asset on disk: ${assetDiskPath}`);
    assert.ok(fs.statSync(assetDiskPath).size > 0, `Empty Container 04 asset on disk: ${assetDiskPath}`);
  }
  for (const obsoleteEarthAsset of [
    'assets/process/earth-night-nasa.jpg',
    'assets/process/earth-blue-marble-nasa.jpg',
  ]) {
    const obsoletePath = path.resolve(__dirname, '..', 'public', obsoleteEarthAsset);
    assert.equal(fs.existsSync(obsoletePath), false, `Obsolete Earth texture must be deleted: ${obsoletePath}`);
  }
  assert.match(workflowSrc, /dpr=\{isMobileViewport \? 1 : \[1, 1\.5\]\}/);
  assert.match(workflowSrc, /ECOSYSTEM_SCALE/);
  assert.match(workflowSrc, /addEventListener\('wheel', blockZoom/);
  assert.doesNotMatch(workflowSrc, /OrbitControls/);
  assert.doesNotMatch(workflowSrc, /<ContactShadows/);
  assert.match(earthSrc, /\/assets\/earth\/earth-night\.png/);
  assert.match(earthSrc, /object-cover/);
  assert.doesNotMatch(earthSrc, /sphereGeometry/, 'Must not render a second 3D Earth sphere over earth-night.png');
  assert.doesNotMatch(earthSrc, /useFrame\(|http:\/\/|https:\/\//, 'EarthSpaceBackdrop and starfield must stay static and local-only');
  assert.doesNotMatch(
    earthSrc,
    /ATMOSPHERE_VERTEX_SHADER|atmoMat|atmoColor|AdditiveBlending|earth-night-nasa|earth-blue-marble-nasa/,
    'EarthSpaceBackdrop must render only the sharp local earth-night.png without extra blue halos or old NASA sphere textures',
  );
  const workflowContainerCode = workflowContainerSrc.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  assert.doesNotMatch(workflowContainerCode, /Island 01|Zone 01|Previous|Next|ChevronLeft|ChevronRight/);

  // Container 04 finalized Section 13 stage headlines preserved verbatim
  assert.match(processContentSrc, /Every great journey starts with an idea\./);
  assert.match(processContentSrc, /Planning today\. Building tomorrow\./);
  assert.match(processContentSrc, /Turning imagination into reality\./);
  assert.match(processContentSrc, /Excellence is in the details\./);
  assert.match(processContentSrc, /Launching ideas\. Creating impact\./);

  // Container 04 information panel renders the 5 exact stage images with object-contain and all files exist on disk
  const processPanelSrc = readSrc('containers/process/ProcessStagePanel.tsx');
  const processOverlaySrc = readSrc('components/ProcessStageOverlay.tsx');
  assert.match(processPanelSrc, /object-contain/);
  assert.match(processPanelSrc, /src=\{stage\.imagePath\}/);
  assert.doesNotMatch(processPanelSrc, /StageArchitecturalIllustration|3D Island Visual Elements/);
  // Container 04 user-facing terminology uses "Zone" / "Zones" (never "Island" / "Islands")
  assert.match(islandsSrc, /`ZONE \$\{spec\.numberLabel\}`/);
  assert.doesNotMatch(islandsSrc, /`ISLAND \$\{spec\.numberLabel\}`/);
  assert.match(processPanelSrc, /ZONE \{stage\.numberLabel\}/);
  assert.match(processPanelSrc, /Return to 3D Zones/);
  assert.match(processPanelSrc, /alt=\{`Zone \$\{stage\.numberLabel\} — \$\{stage\.title\}`\}/);
  assert.match(processPanelSrc, /aria-label=\{`Zone \$\{stage\.numberLabel\} — \$\{stage\.title\}`\}/);
  assert.match(processPanelSrc, /aria-label="Close zone panel and return to floating workflow zones"/);
  assert.doesNotMatch(
    processPanelSrc.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ''),
    /ISLAND \{stage\.numberLabel\}|Island \$\{stage\.numberLabel\}|Return to 3D Islands|Close island panel|floating workflow islands/,
  );
  assert.match(processOverlaySrc, /eyebrow=\{`Zone \$\{String\(number\)\.padStart\(2, '0'\)\} of \$\{String\(total\)\.padStart\(2, '0'\)\}`\}/);
  assert.doesNotMatch(processOverlaySrc, /eyebrow=\{`Island /);
  const expectedProcessImages = [
    ['discovery', '/assets/process/discovery.webp'],
    ['strategy-planning', '/assets/process/strategy.webp'],
    ['design-development', '/assets/process/design-development.webp'],
    ['testing-refinement', '/assets/process/testing-refinement.webp'],
    ['launch-growth', '/assets/process/launch-growth.webp'],
  ];
  for (const [stageId, relUrl] of expectedProcessImages) {
    assert.match(
      processContentSrc,
      new RegExp(`id: '${stageId}'[\\s\\S]*?imagePath: '${relUrl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}'`),
      `Expected ${stageId} to map to ${relUrl}`,
    );
    const diskPath = path.resolve(__dirname, '..', 'public', relUrl.replace(/^\//, ''));
    assert.equal(fs.existsSync(diskPath), true, `Missing process stage image on disk: ${diskPath}`);
    assert.ok(fs.statSync(diskPath).size > 0, `Empty process stage image on disk: ${diskPath}`);
  }

  // data.ts must cache local fallback DB to prevent spurious re-renders across status transitions
  assert.match(dataSrc, /function getCachedLocalDatabase\(/);
  assert.match(dataSrc, /localRevision/);
});

test('Container 06 Achievements & Dashboard resolve public R2 media, enforce is_published, and prevent duplicate embeds', () => {
  const achSrc = readSrc('containers/hub/AchievementsSection.tsx');
  const dashSrc = readSrc('containers/hub/DashboardSection.tsx');
  const dataSrc = readSrc('lib/data.ts');
  const embedSrc = readSrc('utils/mediaEmbed.ts');
  const adminSrc = readSrc('pages/AdminDashboard.tsx');
  const backendPortfolioModel = fs.readFileSync(
    path.resolve(__dirname, '..', '..', 'backend', 'src', 'models', 'portfolio.model.js'),
    'utf8',
  );

  // Backend public query includes is_published on achievement_videos
  assert.match(
    backendPortfolioModel,
    /SELECT[\s\S]*?is_published[\s\S]*?FROM public\.achievement_videos[\s\S]*?WHERE is_published = true/,
  );

  // Frontend public R2 delivery falls back to /api/media/:id/content and blocks /api/media/admin/
  assert.match(dataSrc, /\/api\/media\/\$\{encodeURIComponent\(asset\.id\)\}\/content/);
  assert.match(dataSrc, /\\\/api\\\/media\\\/admin\\\//);
  assert.match(dataSrc, /is_published: a\.is_published === true/);

  // Direct video classifier accepts public /api/media/:id/content
  assert.match(embedSrc, /\\\/api\\\/media\\\/\(\?:admin\\\/\)\?\[\^\/\]\+\\\/content/);

  // AdminDashboard stores portable public path for published R2 uploads and deduplicates embeds
  assert.match(adminSrc, /getPublicMediaContentPath\(res\.data\.id\)/);
  assert.match(adminSrc, /existingMatch/);

  // AchievementsSection filters published records, ranks top-3 descending, and removes stale public/media/achievements copy
  assert.match(achSrc, /\.filter\(\(a\) => a\.is_published === true\)/);
  assert.match(achSrc, /\.slice\(0, 3\)/);
  assert.doesNotMatch(achSrc, /public\/media\/achievements/);

  // DashboardSection connects to all three analytics sources without exposing internal DB/Admin/KPI jargon to visitors
  assert.match(dashSrc, /RoyalDualSeriesChart/);
  assert.match(dashSrc, /metricHistory/);
  assert.match(dashSrc, /platformMetrics/);
  const dashCodeOnly = dashSrc.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  assert.doesNotMatch(dashCodeOnly, /Calculated · Live DB|Verified KPI|Studio Admin|Neon PostgreSQL/);

  // Public views never leak Studio Admin entry button or internal Admin copy to regular visitors
  const appSrc = readSrc('App.tsx');
  const growthSrc = readSrc('containers/hub/GrowthSection.tsx');
  const connectModalSrc = readSrc('components/ConnectModal.tsx');
  const serviceOverlaySrc = readSrc('components/ServiceCategoryOverlay.tsx');
  assert.match(appSrc, /\{isVerifiedAdmin && !revealed && \(/);
  assert.match(appSrc, /isAdminEntryLocation/);
  const growthCodeOnly = growthSrc.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  assert.doesNotMatch(growthCodeOnly, /Studio Admin|public\/media\/growth-reels/);
  assert.doesNotMatch(achSrc, /Studio Admin|live database/);
  assert.doesNotMatch(connectModalSrc, /Studio Admin/);
  assert.doesNotMatch(serviceOverlaySrc, /Studio Admin/);

  // Mobile WebGL performance guards (cap DPR to 1, disable shadow maps & antialias on mobile)
  for (const sceneRel of [
    'three/PortfolioDepotScene.tsx',
    'containers/ServicesContainer.tsx',
    'containers/WorkContainer.tsx',
    'containers/process/WorkflowEcosystemScene.tsx',
    'containers/ConnectContainer.tsx',
  ]) {
    const sceneSrc = readSrc(sceneRel);
    assert.match(sceneSrc, /useIsMobileViewport/, `${sceneRel} must detect mobile viewport`);
    assert.match(sceneSrc, /dpr=\{isMobileViewport \? 1 : \[1, 1\.5\]\}/, `${sceneRel} must cap mobile DPR to 1`);
    assert.match(sceneSrc, /shadows=\{!isMobileViewport\}/, `${sceneRel} must disable mobile shadow maps`);
  }
});

test('Application performance optimizations preserve lazy embeds, upload cancellation, single-query Neon snapshots, and gzip caching', () => {
  const adminSrc = readSrc('pages/AdminDashboard.tsx');
  const mediaApiSrc = readSrc('services/mediaApi.ts');
  const adminApiSrc = readSrc('services/adminApi.ts');
  const viteConfigSrc = fs.readFileSync(
    path.resolve(__dirname, '..', 'vite.config.ts'),
    'utf8',
  );
  const portfolioModelSrc = fs.readFileSync(
    path.resolve(__dirname, '..', '..', 'backend', 'src', 'models', 'portfolio.model.js'),
    'utf8',
  );
  const serverSrc = fs.readFileSync(
    path.resolve(__dirname, '..', '..', 'backend', 'src', 'server.js'),
    'utf8',
  );

  // AdminDashboard: lazy AdminAppearanceSection, memoized sub-editors, on-demand embed preview (never auto-mounts iframes), pagination & upload cancel
  assert.match(adminSrc, /const AdminAppearanceSection = lazy\(/);
  assert.match(adminSrc, /showEmbedPreview && \(/);
  assert.match(adminSrc, /Preview Embed/);
  assert.match(adminSrc, /handleCancelUpload/);
  assert.match(adminSrc, /const UploadField = memo\(/);
  assert.match(adminSrc, /const MediaAssetRow = memo\(/);
  assert.match(adminSrc, /ListPaginationBar/);
  assert.match(adminSrc, /if \(options\.notifyPublic\)/);

  // mediaApi: validation cache, in-flight deduplication, AbortSignal upload cancellation
  assert.match(mediaApiSrc, /embedValidationCache/);
  assert.match(mediaApiSrc, /embedValidationInFlight/);
  assert.match(mediaApiSrc, /xhr\.abort\(\)/);

  // adminApi: AbortController timeouts & fetchAdminDashboard deduplication
  assert.match(adminApiSrc, /DEFAULT_REQUEST_TIMEOUT_MS/);
  assert.match(adminApiSrc, /inFlightDashboardRequest/);

  // Vite config no longer excludes lucide-react from pre-bundling
  assert.doesNotMatch(viteConfigSrc, /exclude:\s*\['lucide-react'\]/);

  // Backend: consolidated single-query Neon snapshots & gzip response compression + temp cleanup
  assert.match(portfolioModelSrc, /PUBLIC_PORTFOLIO_SNAPSHOT_SQL/);
  assert.match(portfolioModelSrc, /ADMIN_DASHBOARD_SNAPSHOT_SQL/);
  assert.match(serverSrc, /gzipResponseCompression\(\)/);
  assert.match(serverSrc, /cleanupAbandonedTempUploads\(\)/);
});

test('Containers 01, 02, and 04 are completely static and decoupled from Neon, backend APIs, and Admin editing', () => {
  const staticFrontendFiles = [
    'containers/StudioContainer.tsx',
    'containers/studio/ExploreOurStory.tsx',
    'containers/ServicesContainer.tsx',
    'containers/services/ServiceDetailPage.tsx',
    'components/ServiceCategoryOverlay.tsx',
    'containers/WorkflowContainer.tsx',
    'containers/process/ProcessStagePanel.tsx',
    'components/ProcessStageOverlay.tsx',
  ];

  for (const rel of staticFrontendFiles) {
    const src = readSrc(rel);
    assert.doesNotMatch(
      src,
      /from '@\/lib\/data'|from '@\/services\/adminApi'|useStudioProfile|useServices|useServiceCategories|useProcessStages/,
      `${rel} must remain 100% static with zero Neon/API data dependencies`,
    );
  }

  // Exact 24 static services across 5 categories preserved
  const staticServicesSrc = readSrc('containers/services/staticServices.ts');
  const serviceMatches = staticServicesSrc.match(/\bid:\s*'srv-\d+'/g) ?? [];
  const categoryMatches = staticServicesSrc.match(/\bid:\s*'cat-\d+'/g) ?? [];
  assert.equal(categoryMatches.length, 5, 'Container 02 must define all 5 finalized service categories statically');
  assert.equal(serviceMatches.length, 24, 'Container 02 must define all 24 finalized services statically');

  // AdminDashboard and backend no longer manage static containers (studio_profile, services, service_categories, process_stages)
  const adminSrc = readSrc('pages/AdminDashboard.tsx');
  assert.doesNotMatch(adminSrc, /ServiceEditor|ProcessStageEditor|saveStudioProfileApi|createServiceApi|createProcessStageApi/);

  const backendPortfolioModel = fs.readFileSync(
    path.resolve(__dirname, '..', '..', 'backend', 'src', 'models', 'portfolio.model.js'),
    'utf8',
  );
  const backendAdminRoutes = fs.readFileSync(
    path.resolve(__dirname, '..', '..', 'backend', 'src', 'routes', 'admin.routes.js'),
    'utf8',
  );
  for (const dropped of ['studio_profile', 'service_categories', 'services', 'process_stages']) {
    assert.doesNotMatch(
      backendPortfolioModel,
      new RegExp(`public\\.${dropped}\\b`),
      `portfolio.model.js must not query dropped static table ${dropped}`,
    );
  }
  assert.doesNotMatch(backendAdminRoutes, /\/studio-profile|\/service-categories|\/services|\/process-stages/);
});

test('Container 03, Container 05, and Admin Client Management follow restructured architecture', () => {
  const showcaseSrc = readSrc('containers/work/ClientShowcaseModal.tsx');
  const clientOverlaySrc = readSrc('components/ClientOverlay.tsx');
  const adminSrc = readSrc('pages/AdminDashboard.tsx');

  // Container 03 retains only Client Reels and Video Shoots as large deliverable cards
  assert.match(showcaseSrc, /title:\s*'Client Reels'/);
  assert.match(showcaseSrc, /title:\s*'Video Shoots'/);
  assert.doesNotMatch(showcaseSrc, /Promotional Videos|Brand Video Content|Partnership Timeline|Studio Admin|Upload Ready/);

  // Container 05 retains logo/name, Joined/Started, Project Timeline, Social Media Dashboard, First Published Project Video
  assert.match(clientOverlaySrc, /Joined \/ Started/);
  assert.match(clientOverlaySrc, /Project Timeline/);
  assert.match(clientOverlaySrc, /Social Media Dashboard/);
  assert.match(clientOverlaySrc, /First Published Project Video/);
  assert.doesNotMatch(clientOverlaySrc, /Partnership Timeline|Studio Admin/);

  // Admin Dashboard unifies client management with local logos (not R2), Featured Video picker, Social Stats, and Project Timeline
  assert.match(adminSrc, /Local Client Logo Reference/);
  assert.match(adminSrc, /Featured First Published Project Video/);
  assert.match(adminSrc, /Manual Verified Social Media Statistics/);
  assert.match(adminSrc, /Client Project Timeline/);
});
