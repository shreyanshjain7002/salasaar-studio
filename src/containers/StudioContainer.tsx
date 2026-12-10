import { motion } from 'framer-motion';
import { Canvas } from '@react-three/fiber';
import { ContactShadows } from '@react-three/drei';
import { Sparkles, Compass, Layers, TrendingUp, ArrowRight } from 'lucide-react';
import { Mandala } from '@/three/Mandala';
import { CameraController, type CameraTarget } from '@/three/CameraController';
import { OverlayShell } from '@/components/OverlayShell';
import { BrandLogo } from '@/components/BrandLogo';
import { useStudioProfile, useSiteSetting } from '@/lib/data';
import { useStudio } from '@/state/studioState';

const STUDIO_CAMERA: CameraTarget = { position: [0, 0.2, 8.2], lookAt: [0, 0, 0] };

/**
 * Container 01 — The Studio (Introduction)
 * Revealed once the crane lifts Container 01 to center stage and swings open its doors.
 */
export function StudioContainer() {
  const { revealed, setActive, reducedMotion } = useStudio();
  const { data: profileRows } = useStudioProfile();
  const settingLogo = useSiteSetting('logo_url');

  const open = revealed === 'studio';
  const p = profileRows[0];
  const logoUrl = p?.logo_url || settingLogo || null;

  const pillars = [
    {
      icon: Sparkles,
      title: 'Creative Direction',
      body: 'Cinematography, brand design, and storytelling crafted to distinguish your business visually.',
      bg: 'bg-softbutter/55',
    },
    {
      icon: Layers,
      title: 'Digital Systems',
      body: 'Custom websites, AI chatbots, and workflow automation engineered for modern customer journeys.',
      bg: 'bg-sagemint/55',
    },
    {
      icon: Compass,
      title: 'Business Intelligence',
      body: 'Market research, competitor analysis, and strategic planning tied directly to commercial goals.',
      bg: 'bg-powderblue/55',
    },
    {
      icon: TrendingUp,
      title: 'Structured Growth',
      body: 'Continuous performance reviews and expansion strategy built for sustainable scale.',
      bg: 'bg-dustypeach/55',
    },
  ];

  return (
    <OverlayShell
      open={open}
      onClose={() => setActive(null)}
      title="Welcome to SALASAAR STUDIO."
      eyebrow="01 / THE STUDIO"
      wide
    >
      <div className="relative overflow-hidden border border-champagne/30 bg-ivory">
        {/* Subtle procedural 3D Mandala backdrop */}
        <div className="absolute inset-0 opacity-45 pointer-events-none">
          <Canvas camera={{ position: [0, 0.2, 8.2], fov: 44 }} dpr={[1, 1.6]}>
            <color attach="background" args={['#F7F1E8']} />
            <CameraController getTarget={() => STUDIO_CAMERA} />
            <ambientLight intensity={0.9} color="#fff9f0" />
            <directionalLight position={[6, 8, 6]} intensity={0.9} color="#fff2dc" />
            <Mandala color="#B99A6A" />
            <ContactShadows position={[0, -3.4, 0]} opacity={0.22} scale={16} blur={2.4} far={5} color="#8E7147" />
          </Canvas>
        </div>

        <div className="relative z-10 px-6 sm:px-10 py-8 sm:py-12 flex flex-col items-center text-center">
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65 }}
            className="w-full max-w-xs h-36 sm:h-44 mb-6 flex items-center justify-center"
          >
            <BrandLogo logoUrl={logoUrl} variant="hero" />
          </motion.div>

          <motion.p
            initial={reducedMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="text-xs sm:text-sm uppercase tracking-[0.3em] text-champagneDeep font-medium"
          >
            {p?.tagline || 'Your Creative & Digital Growth Partner.'}
          </motion.p>

          <motion.h3
            initial={reducedMotion ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.15 }}
            className="font-display text-3xl sm:text-5xl text-charcoal mt-3 max-w-3xl leading-[1.12]"
          >
            Your Creative &amp; <span className="gold-sheen">Digital Growth</span> Partner.
          </motion.h3>

          <motion.p
            initial={reducedMotion ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.2 }}
            className="mt-5 max-w-2xl text-sm sm:text-base text-charcoal/85 leading-relaxed"
          >
            {p?.intro ||
              'We combine creativity, strategy and digital innovation to help businesses build their digital presence, connect with audiences and grow.'}
          </motion.p>

          <div className="mt-4 inline-flex items-center gap-2 px-4 py-1.5 border border-champagne/40 bg-pearl/85 text-xs font-serif-accent text-champagneDeep">
            <Sparkles size={14} />
            <span>{p?.philosophy || 'Combining creativity, innovation and business intelligence.'}</span>
          </div>

          {/* Four editorial studio pillars */}
          <div className="mt-10 w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-left">
            {pillars.map((item) => (
              <div
                key={item.title}
                className={`${item.bg} border border-champagne/30 p-5 backdrop-blur-sm`}
              >
                <item.icon size={18} className="text-champagneDeep mb-3" />
                <h4 className="font-display text-xl text-charcoal">{item.title}</h4>
                <p className="text-xs text-charcoal/80 mt-2 leading-relaxed">{item.body}</p>
              </div>
            ))}
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <button onClick={() => setActive('services')} className="btn-gold">
              Explore 24 Services <ArrowRight size={14} />
            </button>
            <button onClick={() => setActive('about')} className="btn-ghost">
              About the Studio
            </button>
          </div>
        </div>
      </div>
    </OverlayShell>
  );
}
