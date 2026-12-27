import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Cpu,
  Compass,
  Sparkles,
  X,
} from 'lucide-react';
import { STUDIO_LOGO_PATH } from '@/components/BrandLogo';
import { FOUNDER_PORTRAIT_PATH, OUR_STORY_CONTENT } from './studioContent';

interface ExploreOurStoryProps {
  reducedMotion: boolean;
  onBack: () => void;
  onCloseAll: () => void;
}

const CHAPTERS = [
  { id: OUR_STORY_CONTENT.founder.id, num: '01', label: OUR_STORY_CONTENT.founder.navLabel },
  { id: OUR_STORY_CONTENT.aboutUs.id, num: '02', label: OUR_STORY_CONTENT.aboutUs.navLabel },
  { id: OUR_STORY_CONTENT.beginning.id, num: '03', label: OUR_STORY_CONTENT.beginning.navLabel },
  { id: OUR_STORY_CONTENT.purpose.id, num: '04', label: OUR_STORY_CONTENT.purpose.navLabel },
  { id: OUR_STORY_CONTENT.vision.id, num: '05', label: OUR_STORY_CONTENT.vision.navLabel },
] as const;

/**
 * Subtle ornate SVG mandala halo for Section 3 & Section 5 backgrounds.
 */
function GoldenMandalaEmblem({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 400 400"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <circle cx="200" cy="200" r="186" stroke="#D4A63D" strokeOpacity="0.28" strokeWidth="1" />
      <circle cx="200" cy="200" r="154" stroke="#F3CD75" strokeOpacity="0.24" strokeWidth="1" strokeDasharray="4 6" />
      <circle cx="200" cy="200" r="118" stroke="#D4A63D" strokeOpacity="0.32" strokeWidth="1.2" />
      <circle cx="200" cy="200" r="76" stroke="#F3CD75" strokeOpacity="0.25" strokeWidth="1" />
      {Array.from({ length: 16 }).map((_, i) => {
        const deg = (i * 360) / 16;
        return (
          <g key={i} transform={`rotate(${deg} 200 200)`}>
            <path
              d="M200 18 C212 58 214 96 200 124 C186 96 188 58 200 18 Z"
              stroke="#D4A63D"
              strokeOpacity="0.22"
              strokeWidth="1"
              fill="#F3CD75"
              fillOpacity="0.03"
            />
            <circle cx="200" cy="14" r="2.2" fill="#F3CD75" fillOpacity="0.55" />
          </g>
        );
      })}
    </svg>
  );
}

/**
 * Full-screen cinematic "Explore Our Story" experience for Container 01 — THE STUDIO.
 * Five spacious, royal crimson & antique-gold sections with smooth scroll navigation,
 * chapter rail, clear Back-to-Studio control, and genuine founder portrait.
 */
export function ExploreOurStory({
  reducedMotion,
  onBack,
  onCloseAll,
}: ExploreOurStoryProps) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const sectionRefs = useRef<(HTMLElement | null)[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [founderImgFailed, setFounderImgFailed] = useState(false);

  const resolvedLogo = STUDIO_LOGO_PATH;
  const resolvedFounderPhoto = FOUNDER_PORTRAIT_PATH;

  useEffect(() => {
    const root = scrollContainerRef.current;
    if (!root) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const idx = Number((entry.target as HTMLElement).dataset.storyIndex);
            if (Number.isFinite(idx)) setActiveIndex(idx);
          }
        });
      },
      { root, threshold: 0.45 },
    );

    sectionRefs.current.forEach((sec) => {
      if (sec) observer.observe(sec);
    });

    return () => observer.disconnect();
  }, []);

  const scrollToChapter = (index: number) => {
    const clamped = Math.max(0, Math.min(CHAPTERS.length - 1, index));
    sectionRefs.current[clamped]?.scrollIntoView({
      behavior: reducedMotion ? 'auto' : 'smooth',
      block: 'start',
    });
  };

  const reveal = (delay = 0) =>
    reducedMotion
      ? {}
      : {
          initial: { opacity: 0, y: 24 },
          whileInView: { opacity: 1, y: 0 },
          viewport: { once: true, amount: 0.3 },
          transition: { duration: 0.65, delay, ease: [0.22, 1, 0.36, 1] as const },
        };

  return (
    <motion.div
      className="fixed inset-0 z-[80] w-screen h-[100dvh] flex flex-col bg-[#180609] text-[#F5EBDD] overflow-hidden"
      initial={reducedMotion ? { opacity: 1 } : { opacity: 0, scale: 1.02 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.985 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      role="region"
      aria-label="SALASAR Studio — Our Story"
    >
      {/* Ambient Royal Crimson & Golden Radial Depth Background */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 18%, rgba(113,15,27,0.72) 0%, rgba(74,13,22,0.52) 38%, rgba(24,6,9,0.98) 84%)',
        }}
      />

      {/* ==================== STICKY ROYAL NAVIGATION HEADER ==================== */}
      <header className="relative z-20 flex items-center justify-between gap-3 px-4 sm:px-8 py-3.5 border-b border-[#D4A63D]/30 bg-[#180609]/[0.88] backdrop-blur-md">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-[13px] uppercase tracking-[0.06em] text-[#F3CD75] border border-[#D4A63D]/55 bg-[#4A0D16]/75 hover:bg-[#710F1B] hover:border-[#F3CD75] transition-all rounded-sm"
        >
          <ArrowLeft size={14} />
          <span>Back to The Studio</span>
        </button>

        {/* Desktop Chapter Navigation */}
        <nav aria-label="Our Story chapters" className="hidden lg:flex items-center gap-1.5">
          {CHAPTERS.map((ch, idx) => {
            const isActive = activeIndex === idx;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => scrollToChapter(idx)}
                className={`px-3 py-1.5 text-[13px] uppercase tracking-[0.06em] transition-all rounded-sm border ${
                  isActive
                    ? 'border-[#F3CD75] bg-[#710F1B]/85 text-[#F3CD75] shadow-[0_0_18px_rgba(212,166,61,0.28)]'
                    : 'border-transparent text-[#F5EBDD]/65 hover:text-[#F3CD75] hover:border-[#D4A63D]/35'
                }`}
              >
                <span className="opacity-70 mr-1.5">{ch.num}</span>
                {ch.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <span className="hidden sm:inline-block lg:hidden text-[13px] uppercase tracking-[0.06em] text-[#F3CD75]/80">
            {CHAPTERS[activeIndex]?.num} / 05 · {CHAPTERS[activeIndex]?.label}
          </span>
          <button
            type="button"
            onClick={onCloseAll}
            aria-label="Close Container 01 and return to portfolio yard"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-[13px] uppercase tracking-[0.06em] text-[#F5EBDD]/85 hover:text-[#F3CD75] border border-[#D4A63D]/40 hover:border-[#F3CD75] bg-[#2A080E]/80 transition-colors rounded-sm"
          >
            <span className="hidden sm:inline">Close</span>
            <X size={14} />
          </button>
        </div>
      </header>

      {/* Mobile / Tablet Compact Chapter Strip */}
      <div className="relative z-20 flex lg:hidden items-center gap-1.5 overflow-x-auto no-scrollbar px-4 py-2 border-b border-[#D4A63D]/20 bg-[#1F070B]/90">
        {CHAPTERS.map((ch, idx) => {
          const isActive = activeIndex === idx;
          return (
            <button
              key={ch.id}
              type="button"
              onClick={() => scrollToChapter(idx)}
              className={`flex-shrink-0 px-2.5 py-1 text-[13px] uppercase tracking-[0.06em] rounded-sm border transition-colors ${
                isActive
                  ? 'border-[#F3CD75] bg-[#710F1B]/90 text-[#F3CD75]'
                  : 'border-[#D4A63D]/25 text-[#F5EBDD]/70'
              }`}
            >
              {ch.num} · {ch.label}
            </button>
          );
        })}
      </div>

      {/* Right-Edge Vertical Progress Dots & Stepper (Desktop) */}
      <aside
        aria-label="Story section progress"
        className="hidden md:flex fixed right-5 top-1/2 -translate-y-1/2 z-30 flex-col items-center gap-3"
      >
        <button
          type="button"
          onClick={() => scrollToChapter(activeIndex - 1)}
          disabled={activeIndex === 0}
          aria-label="Previous section"
          className="p-1.5 text-[#F3CD75] disabled:opacity-25 hover:bg-[#710F1B]/70 border border-[#D4A63D]/40 rounded-full transition-all"
        >
          <ChevronUp size={14} />
        </button>
        <div className="flex flex-col gap-2.5 py-1">
          {CHAPTERS.map((ch, idx) => (
            <button
              key={ch.id}
              type="button"
              onClick={() => scrollToChapter(idx)}
              aria-label={`Jump to ${ch.label}`}
              className={`w-2.5 h-2.5 rounded-full border transition-all ${
                activeIndex === idx
                  ? 'bg-[#F3CD75] border-[#F3CD75] scale-125 shadow-[0_0_10px_rgba(243,205,117,0.85)]'
                  : 'bg-transparent border-[#D4A63D]/55 hover:border-[#F3CD75]'
              }`}
            />
          ))}
        </div>
        <button
          type="button"
          onClick={() => scrollToChapter(activeIndex + 1)}
          disabled={activeIndex === CHAPTERS.length - 1}
          aria-label="Next section"
          className="p-1.5 text-[#F3CD75] disabled:opacity-25 hover:bg-[#710F1B]/70 border border-[#D4A63D]/40 rounded-full transition-all"
        >
          <ChevronDown size={14} />
        </button>
      </aside>

      {/* ==================== SCROLLABLE FIVE-CHAPTER FULL-SCREEN STORY ==================== */}
      <div
        ref={scrollContainerRef}
        className="relative z-10 flex-1 overflow-y-auto no-scrollbar scroll-smooth"
      >
        {/* ---------- SECTION 1: ABOUT THE FOUNDER ---------- */}
        <section
          ref={(el) => {
            sectionRefs.current[0] = el;
          }}
          data-story-index="0"
          className="min-h-[calc(100dvh-4.5rem)] flex items-center justify-center px-6 sm:px-12 lg:px-20 py-14 border-b border-[#D4A63D]/20"
        >
          <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-10 lg:gap-14 items-center">
            {/* Ornate Antique-Gold Founder Portrait Frame */}
            <motion.div {...reveal(0.05)} className="mx-auto lg:mx-0 w-full max-w-[320px]">
              <div className="relative p-1.5 bg-gradient-to-b from-[#F3CD75] via-[#D4A63D] to-[#6B4A14] shadow-[0_24px_60px_rgba(0,0,0,0.65)] rounded-sm">
                <div className="relative aspect-[3/4] overflow-hidden bg-gradient-to-b from-[#4A0D16] to-[#180609]">
                  {!founderImgFailed ? (
                    <img
                      src={resolvedFounderPhoto}
                      alt={`${OUR_STORY_CONTENT.founder.name} — ${OUR_STORY_CONTENT.founder.designation}`}
                      onError={() => setFounderImgFailed(true)}
                      className="w-full h-full object-cover object-top"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center">
                      <GoldenMandalaEmblem className="w-40 h-40 opacity-65 mb-4" />
                      <p className="font-display text-3xl text-[#F3CD75]">
                        {OUR_STORY_CONTENT.founder.name}
                      </p>
                      <p className="text-[13px] uppercase tracking-[0.06em] text-[#F5EBDD]/75 mt-2">
                        {OUR_STORY_CONTENT.founder.designation}
                      </p>
                    </div>
                  )}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#180609]/80 via-transparent to-transparent"
                  />
                </div>
              </div>
            </motion.div>

            {/* Founder Identity & Story Copy */}
            <motion.div {...reveal(0.14)} className="text-center lg:text-left">
              <p className="text-[13px] uppercase tracking-[0.06em] text-[#F3CD75] font-semibold">
                01 · {OUR_STORY_CONTENT.founder.eyebrow}
              </p>
              <h2 className="font-display text-4xl sm:text-6xl text-[#F5EBDD] mt-3 leading-[1.06]">
                {OUR_STORY_CONTENT.founder.name}
              </h2>
              <p className="mt-3 inline-block px-4 py-1.5 border border-[#D4A63D]/55 bg-[#4A0D16]/75 text-xs sm:text-sm uppercase tracking-[0.06em] text-[#F3CD75]">
                {OUR_STORY_CONTENT.founder.designation}
              </p>

              <div className="mt-7 space-y-5 text-base sm:text-lg text-[#F5EBDD]/[0.88] leading-relaxed max-w-2xl mx-auto lg:mx-0">
                {OUR_STORY_CONTENT.founder.paragraphs.map((para, idx) => (
                  <p key={idx}>{para}</p>
                ))}
              </div>

              <div className="mt-9 flex justify-center lg:justify-start">
                <button
                  type="button"
                  onClick={() => scrollToChapter(1)}
                  className="inline-flex items-center gap-2 text-[13px] uppercase tracking-[0.06em] text-[#F3CD75] hover:text-white transition-colors"
                >
                  <span>Continue to About Us</span>
                  <ChevronDown size={15} />
                </button>
              </div>
            </motion.div>
          </div>
        </section>

        {/* ---------- SECTION 2: ABOUT US ---------- */}
        <section
          ref={(el) => {
            sectionRefs.current[1] = el;
          }}
          data-story-index="1"
          className="relative min-h-[calc(100dvh-4.5rem)] flex items-center justify-center px-6 sm:px-12 lg:px-20 py-14 border-b border-[#D4A63D]/20 overflow-hidden"
        >
          <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-10 lg:gap-14 items-center">
            <motion.div {...reveal(0.06)} className="text-center lg:text-left">
              <p className="text-[13px] uppercase tracking-[0.06em] text-[#F3CD75] font-semibold">
                02 · {OUR_STORY_CONTENT.aboutUs.eyebrow}
              </p>
              <h2 className="font-display text-4xl sm:text-6xl text-[#F3CD75] mt-3 leading-[1.08]">
                {OUR_STORY_CONTENT.aboutUs.heading}
              </h2>
              <p className="font-display text-2xl sm:text-3xl text-[#F5EBDD] mt-5 leading-snug">
                {OUR_STORY_CONTENT.aboutUs.lead}
              </p>
              <div className="mt-6 space-y-5 text-base sm:text-lg text-[#F5EBDD]/[0.86] leading-relaxed max-w-2xl mx-auto lg:mx-0">
                {OUR_STORY_CONTENT.aboutUs.paragraphs.map((para, idx) => (
                  <p key={idx}>{para}</p>
                ))}
              </div>
            </motion.div>

            {/* Official Original SALASAR STUDIO Crest */}
            <motion.div {...reveal(0.16)} className="mx-auto flex flex-col items-center">
              <div className="p-1.5 bg-gradient-to-b from-[#F3CD75] via-[#D4A63D] to-[#6B4A14] shadow-[0_20px_50px_rgba(0,0,0,0.6)] rounded-sm">
                <div className="w-52 h-52 sm:w-60 sm:h-60 bg-[#4A0D16] flex items-center justify-center">
                  <img
                    src={resolvedLogo}
                    alt="SALASAR STUDIO"
                    className="w-full h-full object-contain select-none"
                  />
                </div>
              </div>
              <div className="mt-4 h-px w-32 bg-gradient-to-r from-transparent via-[#D4A63D] to-transparent" />
              <p className="mt-2.5 text-[13px] uppercase tracking-[0.06em] text-[#F3CD75]/85">
                SALASAR STUDIO
              </p>
            </motion.div>
          </div>
        </section>

        {/* ---------- SECTION 3: OUR BEGINNING (17 JULY 2026) ---------- */}
        <section
          ref={(el) => {
            sectionRefs.current[2] = el;
          }}
          data-story-index="2"
          className="relative min-h-[calc(100dvh-4.5rem)] flex items-center justify-center px-6 sm:px-12 lg:px-20 py-14 border-b border-[#D4A63D]/20 overflow-hidden"
        >
          {/* Ambient golden mandala backdrop behind establishment date */}
          <GoldenMandalaEmblem
            className={`pointer-events-none absolute w-[540px] h-[540px] sm:w-[680px] sm:h-[680px] opacity-35 ${
              reducedMotion ? '' : 'animate-[spin_90s_linear_infinite]'
            }`}
          />

          <div className="relative z-10 w-full max-w-4xl text-center">
            <motion.p
              {...reveal(0.04)}
              className="text-[13px] uppercase tracking-[0.06em] text-[#F3CD75] font-semibold"
            >
              03 · {OUR_STORY_CONTENT.beginning.eyebrow}
            </motion.p>
            <motion.h2
              {...reveal(0.1)}
              className="font-display text-3xl sm:text-5xl text-[#F5EBDD] mt-3"
            >
              {OUR_STORY_CONTENT.beginning.heading}
            </motion.h2>

            {/* Illuminated Golden Establishment Date Plaque */}
            <motion.div
              {...reveal(0.18)}
              className="mt-8 inline-block relative px-8 sm:px-14 py-7 sm:py-9 border border-[#F3CD75]/75 bg-gradient-to-b from-[#710F1B]/85 via-[#4A0D16]/[0.92] to-[#24060A]/95 shadow-[0_0_55px_rgba(212,166,61,0.3)] rounded-sm"
            >
              <span
                aria-hidden="true"
                className="absolute inset-2 border border-[#D4A63D]/35 pointer-events-none"
              />
              <p
                className="font-display text-5xl sm:text-7xl md:text-8xl font-semibold tracking-[0.08em] text-transparent bg-clip-text"
                style={{
                  backgroundImage:
                    'linear-gradient(180deg, #FFF3CC 0%, #F3CD75 45%, #D4A63D 82%, #A67921 100%)',
                }}
              >
                {OUR_STORY_CONTENT.beginning.date}
              </p>
              <p className="mt-3 text-xs sm:text-sm uppercase tracking-[0.06em] text-[#F5EBDD]/90">
                {OUR_STORY_CONTENT.beginning.dateSubtitle}
              </p>
            </motion.div>

            {/* Illuminated Milestone Timeline Bar */}
            <motion.div
              {...reveal(0.24)}
              className="mt-8 flex items-center justify-center gap-4 max-w-xl mx-auto"
            >
              <span className="h-px flex-1 bg-gradient-to-r from-transparent to-[#D4A63D]" />
              <span className="w-2.5 h-2.5 rotate-45 bg-[#F3CD75] shadow-[0_0_12px_rgba(243,205,117,0.9)]" />
              <span className="h-px flex-1 bg-gradient-to-l from-transparent to-[#D4A63D]" />
            </motion.div>

            <motion.p
              {...reveal(0.28)}
              className="mt-7 max-w-2xl mx-auto text-base sm:text-lg text-[#F5EBDD]/[0.88] leading-relaxed"
            >
              {OUR_STORY_CONTENT.beginning.statement}
            </motion.p>
          </div>
        </section>

        {/* ---------- SECTION 4: WHY SALASAR STUDIO WAS CREATED ---------- */}
        <section
          ref={(el) => {
            sectionRefs.current[3] = el;
          }}
          data-story-index="3"
          className="min-h-[calc(100dvh-4.5rem)] flex items-center justify-center px-6 sm:px-12 lg:px-20 py-14 border-b border-[#D4A63D]/20"
        >
          <div className="w-full max-w-5xl">
            <motion.div {...reveal(0.05)} className="text-center max-w-3xl mx-auto">
              <p className="text-[13px] uppercase tracking-[0.06em] text-[#F3CD75] font-semibold">
                04 · {OUR_STORY_CONTENT.purpose.eyebrow}
              </p>
              <h2 className="font-display text-3xl sm:text-5xl text-[#F3CD75] mt-3 leading-tight">
                {OUR_STORY_CONTENT.purpose.heading}
              </h2>
            </motion.div>

            {/* Three Sculptural Pillar Cards: Creativity, Technology, Strategy */}
            <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-5">
              {[
                {
                  icon: Sparkles,
                  title: 'Creativity',
                  body: OUR_STORY_CONTENT.purpose.paragraphs[0],
                },
                {
                  icon: Cpu,
                  title: 'Technology',
                  body: OUR_STORY_CONTENT.purpose.paragraphs[1],
                },
                {
                  icon: Compass,
                  title: 'Strategy',
                  body: OUR_STORY_CONTENT.purpose.paragraphs[2],
                },
              ].map((item, idx) => (
                <motion.article
                  key={item.title}
                  {...reveal(0.1 + idx * 0.1)}
                  className="relative p-6 sm:p-7 border border-[#D4A63D]/45 bg-gradient-to-b from-[#4A0D16]/75 via-[#2C070E]/[0.88] to-[#180609]/95 shadow-[0_16px_42px_rgba(0,0,0,0.48)] rounded-sm flex flex-col"
                >
                  <div className="w-11 h-11 rounded-sm border border-[#F3CD75]/60 bg-[#710F1B]/80 flex items-center justify-center text-[#F3CD75] shadow-[0_0_20px_rgba(212,166,61,0.22)] mb-5">
                    <item.icon size={20} />
                  </div>
                  <h3 className="font-display text-2xl text-[#F3CD75] mb-3">{item.title}</h3>
                  <p className="text-sm sm:text-base text-[#F5EBDD]/[0.86] leading-relaxed">
                    {item.body}
                  </p>
                </motion.article>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- SECTION 5: OUR VISION ---------- */}
        <section
          ref={(el) => {
            sectionRefs.current[4] = el;
          }}
          data-story-index="4"
          className="relative min-h-[calc(100dvh-4.5rem)] flex items-center justify-center px-6 sm:px-12 lg:px-20 py-16 overflow-hidden"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 50% 50%, rgba(212,166,61,0.18) 0%, rgba(113,15,27,0.34) 42%, rgba(24,6,9,0.92) 78%)',
            }}
          />
          <GoldenMandalaEmblem
            className={`pointer-events-none absolute w-[520px] h-[520px] sm:w-[700px] sm:h-[700px] opacity-40 ${
              reducedMotion ? '' : 'animate-[spin_110s_linear_infinite_reverse]'
            }`}
          />

          <div className="relative z-10 w-full max-w-4xl text-center">
            <motion.p
              {...reveal(0.05)}
              className="text-[13px] uppercase tracking-[0.06em] text-[#F3CD75] font-semibold"
            >
              05 · {OUR_STORY_CONTENT.vision.eyebrow}
            </motion.p>
            <motion.p
              {...reveal(0.1)}
              className="mt-2 text-xs uppercase tracking-[0.06em] text-[#F5EBDD]/70"
            >
              {OUR_STORY_CONTENT.vision.heading}
            </motion.p>

            <motion.h2
              {...reveal(0.16)}
              className="font-display text-3xl sm:text-5xl md:text-[3.5rem] font-semibold mt-5 leading-[1.15] text-transparent bg-clip-text"
              style={{
                backgroundImage:
                  'linear-gradient(180deg, #FFF5D6 0%, #F3CD75 48%, #D4A63D 100%)',
              }}
            >
              “{OUR_STORY_CONTENT.vision.headline}”
            </motion.h2>

            <motion.div
              {...reveal(0.22)}
              className="my-7 flex items-center justify-center gap-4 max-w-md mx-auto"
            >
              <span className="h-px flex-1 bg-gradient-to-r from-transparent to-[#D4A63D]" />
              <Sparkles size={16} className="text-[#F3CD75]" />
              <span className="h-px flex-1 bg-gradient-to-l from-transparent to-[#D4A63D]" />
            </motion.div>

            <motion.p
              {...reveal(0.26)}
              className="max-w-2xl mx-auto text-base sm:text-xl text-[#F5EBDD]/90 leading-relaxed"
            >
              {OUR_STORY_CONTENT.vision.supporting}
            </motion.p>

            <motion.div {...reveal(0.32)} className="mt-10 flex flex-wrap items-center justify-center gap-4">
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-2.5 px-7 py-3.5 text-xs uppercase tracking-[0.06em] font-semibold text-[#F3CD75] border border-[#F3CD75]/80 bg-gradient-to-b from-[#710F1B] to-[#4A0D16] hover:from-[#8A1423] hover:to-[#5C101C] shadow-[0_0_28px_rgba(212,166,61,0.32)] transition-all rounded-sm"
              >
                <ArrowLeft size={15} />
                <span>Return to The Studio</span>
              </button>
            </motion.div>
          </div>
        </section>
      </div>
    </motion.div>
  );
}
