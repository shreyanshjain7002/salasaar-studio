import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clapperboard,
  Film,
  Image as ImageIcon,
  Layers,
  Maximize2,
  Play,
  Video,
  X,
} from 'lucide-react';
import { EmbeddedMediaPlayer, MediaThumbnailSurface } from '@/components/EmbeddedMediaPlayer';
import {
  useClientProfile,
  type ClientProject,
  type ClientRow,
} from '@/lib/data';
import {
  getClientDeckLevel,
  getClientDisplayName,
  getClientMonogram,
  isBoxedBrand,
  resolveVerifiedClientLogo,
} from './workConfig';

type VideoDeliverableCategory = 'reels' | 'shoots';

interface VideoGalleryItem {
  id: string;
  title: string;
  category: VideoDeliverableCategory;
  categoryLabel: string;
  videoUrl: string | null;
  thumbnailUrl: string | null;
  platform: string | null;
  description: string | null;
  publishedAt: string | null;
}

interface VisualGalleryItem {
  id: string;
  title: string;
  subtitle: string | null;
  imageUrl: string | null;
  videoUrl: string | null;
}

/**
 * Classifies each published client project video into one of the two approved
 * Container 03 Video Deliverable categories:
 * - `'reels'`  -> Client Reels (short-form vertical reels & social media edits)
 * - `'shoots'` -> Video Shoots (on-location cinematography & production shoots)
 */
function classifyProjectVideo(proj: ClientProject): {
  category: VideoDeliverableCategory;
  label: string;
} {
  const hay = `${proj.project_name} ${proj.platform ?? ''} ${proj.project_description ?? ''}`.toLowerCase();
  if (
    hay.includes('reel') ||
    hay.includes('short') ||
    hay.includes('instagram') ||
    hay.includes('vertical') ||
    hay.includes('social edit')
  ) {
    return { category: 'reels', label: 'Client Reel' };
  }
  return { category: 'shoots', label: 'Video Shoot' };
}

function formatDisplayDate(raw: string | null | undefined): string | null {
  if (!raw?.trim()) return null;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

interface ClientShowcaseModalProps {
  client: ClientRow;
  clientIndex: number;
  reducedMotion: boolean;
  onClose: () => void;
}

/**
 * Full-Screen 25/75 SALASAR STUDIO Client Case Study Presentation (Container 03)
 * - Left 25% (lg:col-span-3): Client Media / Visual Gallery with lightbox & video playback.
 * - Right 75% (lg:col-span-9): Client identity, Brand Overview, Platforms & Services,
 *   Recorded Projects & Work Completed, and the two large Video Deliverables cards
 *   (Client Reels & Video Shoots) opening their respective published video galleries.
 */
export function ClientShowcaseModal({
  client,
  clientIndex,
  reducedMotion,
  onClose,
}: ClientShowcaseModalProps) {
  const { projects, loading } = useClientProfile(client.id);
  const [selectedDeliverable, setSelectedDeliverable] = useState<VideoDeliverableCategory | null>(
    null,
  );
  const [activeVideo, setActiveVideo] = useState<{
    url: string;
    title: string;
    poster: string | null;
  } | null>(null);
  const [lightboxImage, setLightboxImage] = useState<{ url: string; title: string } | null>(null);
  const [logoFailed, setLogoFailed] = useState(false);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const galleryRef = useRef<HTMLDivElement>(null);

  const boxed = isBoxedBrand(client.name, client.slug);
  const displayName = getClientDisplayName(client);
  const deckLevel = getClientDeckLevel(clientIndex);
  const monogram = getClientMonogram(displayName);
  const verifiedLogoUrl = useMemo(() => resolveVerifiedClientLogo(client), [client]);

  useEffect(() => {
    setLogoFailed(false);
    setActiveVideo(null);
    setLightboxImage(null);
    setSelectedDeliverable(null);
  }, [client.id]);

  // Escape hierarchy: close active video / lightbox first, then return to cargo ship
  useEffect(() => {
    closeBtnRef.current?.focus();
    const handleKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      e.preventDefault();
      if (lightboxImage) {
        setLightboxImage(null);
      } else if (activeVideo) {
        setActiveVideo(null);
      } else {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [onClose, activeVideo, lightboxImage]);

  // Build published video deliverables strictly from existing Neon / fallback client_projects records
  const videoItems: VideoGalleryItem[] = useMemo(() => {
    const items: VideoGalleryItem[] = [];
    projects.forEach((p) => {
      if (p.first_video_url || p.thumbnail_url) {
        const cls = classifyProjectVideo(p);
        items.push({
          id: p.id,
          title: p.project_name,
          category: cls.category,
          categoryLabel: cls.label,
          videoUrl: p.first_video_url,
          thumbnailUrl: p.thumbnail_url,
          platform: p.platform,
          description: p.project_description,
          publishedAt: p.published_at,
        });
      }
    });
    return items;
  }, [projects]);

  const reelVideos = useMemo(
    () => videoItems.filter((v) => v.category === 'reels'),
    [videoItems],
  );
  const shootVideos = useMemo(
    () => videoItems.filter((v) => v.category === 'shoots'),
    [videoItems],
  );

  // Build Left-25% Visual Media Gallery strictly from real available media
  const visualMediaItems: VisualGalleryItem[] = useMemo(() => {
    const media: VisualGalleryItem[] = [];
    const seen = new Set<string>();

    projects.forEach((p) => {
      if (p.thumbnail_url && !seen.has(p.thumbnail_url)) {
        seen.add(p.thumbnail_url);
        media.push({
          id: `media-${p.id}`,
          title: p.project_name,
          subtitle: p.platform || 'Project Deliverable',
          imageUrl: p.thumbnail_url,
          videoUrl: p.first_video_url,
        });
      } else if (!p.thumbnail_url && p.first_video_url) {
        media.push({
          id: `media-vid-${p.id}`,
          title: p.project_name,
          subtitle: p.platform || 'Video Preview',
          imageUrl: null,
          videoUrl: p.first_video_url,
        });
      }
    });

    return media;
  }, [projects]);

  const activeCategoryVideos = useMemo(() => {
    if (selectedDeliverable === 'reels') return reelVideos;
    if (selectedDeliverable === 'shoots') return shootVideos;
    return [];
  }, [selectedDeliverable, reelVideos, shootVideos]);

  const platformTags = useMemo(() => {
    const tags = new Set<string>();
    projects.forEach((p) => {
      if (p.platform?.trim()) tags.add(p.platform.trim());
    });
    return Array.from(tags);
  }, [projects]);

  const partnershipDate = formatDisplayDate(client.start_date);

  const deliverableCards = [
    {
      key: 'reels' as const,
      icon: Clapperboard,
      title: 'Client Reels',
      subtitle: 'Short-form vertical reels and social media edits.',
      count: reelVideos.length,
    },
    {
      key: 'shoots' as const,
      icon: Video,
      title: 'Video Shoots',
      subtitle: 'On-location cinematography and production shoots.',
      count: shootVideos.length,
    },
  ];

  const handleOpenDeliverable = (key: VideoDeliverableCategory) => {
    setActiveVideo(null);
    setSelectedDeliverable((prev) => (prev === key ? null : key));
    window.requestAnimationFrame(() => {
      galleryRef.current?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'nearest' });
    });
  };

  const showLogoImage = Boolean(verifiedLogoUrl) && !logoFailed;

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label={`${displayName} client showcase`}
      initial={reducedMotion ? { opacity: 1 } : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reducedMotion ? 0.05 : 0.3 }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[80] flex flex-col p-3 sm:p-5 lg:p-7 backdrop-blur-md bg-[#120407]/74"
    >
      <motion.div
        initial={reducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.97, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.98, y: 10 }}
        transition={{ duration: reducedMotion ? 0.05 : 0.36, ease: [0.22, 1, 0.36, 1] }}
        className="w-full h-full max-w-[1600px] mx-auto flex flex-col overflow-hidden border border-[#D4A63D]/60 shadow-[0_32px_100px_rgba(0,0,0,0.85)] text-[#F5EBDD] rounded-sm"
        style={{
          background:
            'linear-gradient(155deg, rgba(74, 13, 22, 0.96) 0%, rgba(36, 6, 12, 0.97) 42%, rgba(24, 6, 9, 0.98) 100%)',
        }}
      >
        {/* Top Royal Crimson & Antique Gold Navigation Header */}
        <header className="flex items-center justify-between gap-3 px-4 sm:px-6 lg:px-8 py-3.5 bg-[#180609]/95 border-b border-[#D4A63D]/40 flex-shrink-0">
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-2 px-4 py-2 text-[11px] uppercase tracking-[0.22em] font-semibold bg-gradient-to-b from-[#F3CD75] to-[#D4A63D] text-[#180609] hover:brightness-110 transition-all rounded-sm shadow-[0_4px_16px_rgba(212,166,61,0.3)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F3CD75]"
          >
            <ArrowLeft size={14} />
            <span>Back to Cargo Ship</span>
          </button>

          <div className="hidden md:flex items-center gap-2.5 text-[10px] uppercase tracking-[0.28em] text-[#F3CD75]">
            <span>03 / OUR WORK</span>
            <span className="text-[#D4A63D]/50">·</span>
            <span>
              Container {String(clientIndex + 1).padStart(2, '0')} of 10 (
              {deckLevel === 'upper' ? 'Upper Deck' : 'Lower Deck'})
            </span>
            <span className="text-[#D4A63D]/50">·</span>
            <span className="text-[#F5EBDD]">{displayName}</span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close client showcase and return to cargo ship"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#D4A63D]/55 bg-[#4A0D16]/85 text-[#F3CD75] hover:bg-[#710F1B] hover:border-[#F3CD75] transition-colors rounded-sm text-[10px] uppercase tracking-[0.2em]"
          >
            <span className="hidden sm:inline">Close</span>
            <X size={15} />
          </button>
        </header>

        {/* ==================== 25% LEFT / 75% RIGHT SHOWCASE BODY ==================== */}
        <div className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#D4A63D]/30">
          {/* ==================== LEFT 25% (3/12) — CLIENT MEDIA / VISUAL GALLERY ==================== */}
          <aside
            aria-label="Client Visual Media Gallery"
            className="lg:col-span-3 lg:h-full lg:overflow-y-auto no-scrollbar p-5 sm:p-6 bg-[#180609]/65 space-y-5"
          >
            <div className="pb-3 border-b border-[#D4A63D]/30">
              <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.28em] text-[#F3CD75] font-semibold">
                <ImageIcon size={13} />
                <span>Visual Gallery</span>
              </p>
              <h3 className="font-display text-2xl text-[#F5EBDD] mt-0.5">Client Media</h3>
              <p className="text-[11px] text-[#F5EBDD]/65 mt-1">
                {visualMediaItems.length > 0
                  ? `${visualMediaItems.length} published visual ${visualMediaItems.length === 1 ? 'asset' : 'assets'}`
                  : 'Curated visual archive'}
              </p>
            </div>

            {loading ? (
              <div className="space-y-3">
                {[0, 1].map((i) => (
                  <div
                    key={i}
                    className="aspect-[4/3] border border-[#D4A63D]/25 bg-[#4A0D16]/45 animate-pulse rounded-sm"
                  />
                ))}
              </div>
            ) : visualMediaItems.length > 0 ? (
              <div className="grid grid-cols-2 lg:grid-cols-1 gap-3.5">
                {visualMediaItems.map((item) => (
                  <article
                    key={item.id}
                    className="group border border-[#D4A63D]/40 bg-[#2A080E]/85 hover:border-[#F3CD75] transition-all overflow-hidden rounded-sm shadow-[0_10px_24px_rgba(0,0,0,0.4)]"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (item.videoUrl) {
                          setActiveVideo({
                            url: item.videoUrl,
                            title: item.title,
                            poster: item.imageUrl,
                          });
                        } else if (item.imageUrl) {
                          setLightboxImage({ url: item.imageUrl, title: item.title });
                        }
                      }}
                      className="w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F3CD75]"
                    >
                      <div className="relative aspect-[4/3] bg-[#180609] overflow-hidden border-b border-[#D4A63D]/25">
                        <MediaThumbnailSurface
                          videoUrl={item.videoUrl}
                          thumbnailUrl={item.imageUrl}
                          title={item.title}
                        />

                        <span className="absolute top-2 right-2 w-7 h-7 rounded-sm bg-[#180609]/85 border border-[#D4A63D]/60 text-[#F3CD75] flex items-center justify-center">
                          {item.videoUrl ? <Play size={12} fill="currentColor" /> : <Maximize2 size={12} />}
                        </span>
                      </div>
                      <div className="p-3">
                        <p className="text-xs font-medium text-[#F5EBDD] line-clamp-2">{item.title}</p>
                        {item.subtitle && (
                          <p className="text-[10px] uppercase tracking-[0.2em] text-[#D4A63D] mt-1">
                            {item.subtitle}
                          </p>
                        )}
                      </div>
                    </button>
                  </article>
                ))}
              </div>
            ) : (
              <div className="border border-dashed border-[#D4A63D]/35 bg-[#4A0D16]/30 p-5 rounded-sm text-center space-y-3">
                <div className="w-12 h-12 mx-auto rounded-full border border-[#D4A63D]/55 bg-[#180609]/85 flex items-center justify-center text-[#F3CD75]">
                  <ImageIcon size={20} />
                </div>
                <div>
                  <p className="font-display text-xl text-[#F5EBDD]">Visual Showcase</p>
                  <p className="text-xs text-[#F5EBDD]/70 mt-1.5 leading-relaxed">
                    Published project visuals for{' '}
                    <span className="text-[#F3CD75]">{displayName}</span> will appear here.
                  </p>
                </div>
              </div>
            )}
          </aside>

          {/* ==================== RIGHT 75% (9/12) — CASE STUDY SECTIONS ==================== */}
          <div className="lg:col-span-9 lg:h-full lg:overflow-y-auto no-scrollbar p-5 sm:p-7 lg:p-8 space-y-7">
            {/* 1. Client Identity Hero Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5 pb-6 border-b border-[#D4A63D]/35">
              <div className="flex items-center gap-4 min-w-0">
                {showLogoImage && verifiedLogoUrl ? (
                  <div className="w-16 h-16 sm:w-20 sm:h-20 border border-[#D4A63D]/60 bg-[#F5EBDD] p-1.5 flex items-center justify-center flex-shrink-0 rounded-sm shadow-lg overflow-hidden">
                    <img
                      src={verifiedLogoUrl}
                      alt={`${displayName} logo`}
                      onError={() => setLogoFailed(true)}
                      className="w-full h-full object-contain"
                    />
                  </div>
                ) : (
                  <div className="w-16 h-16 sm:w-20 sm:h-20 border border-[#D4A63D]/60 bg-gradient-to-br from-[#710F1B] to-[#180609] flex flex-col items-center justify-center flex-shrink-0 rounded-sm shadow-lg">
                    <span className="font-display text-2xl sm:text-3xl font-bold text-[#F3CD75] leading-none">
                      {boxed ? '15' : monogram}
                    </span>
                    <span className="text-[9px] uppercase tracking-[0.22em] text-[#D4A63D] mt-1">
                      {boxed ? 'AD' : `#${String(clientIndex + 1).padStart(2, '0')}`}
                    </span>
                  </div>
                )}

                <div className="min-w-0">
                  <p className="text-[10px] uppercase tracking-[0.3em] text-[#F3CD75] font-semibold">
                    SALASAR STUDIO · Client Case Study #{String(clientIndex + 1).padStart(2, '0')}
                  </p>
                  {boxed ? (
                    <div className="mt-2 inline-block px-4 py-1.5 border-2 border-[#F3CD75] bg-[#180609] shadow-[inset_0_0_0_2px_rgba(245,235,221,0.22)]">
                      <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-[0.14em] text-[#F5EBDD] leading-none">
                        15 AD
                      </h2>
                    </div>
                  ) : (
                    <h2
                      className="font-display text-3xl sm:text-5xl font-semibold mt-1 leading-tight text-transparent bg-clip-text"
                      style={{
                        backgroundImage: 'linear-gradient(180deg, #FFF5D6 0%, #F3CD75 55%, #D4A63D 100%)',
                      }}
                    >
                      {displayName}
                    </h2>
                  )}
                </div>
              </div>

              {/* Recorded Metadata Badges */}
              <div className="flex flex-wrap sm:flex-col items-start sm:items-end gap-2 flex-shrink-0">
                {client.industry?.trim() && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#D4A63D]/50 bg-[#4A0D16]/85 text-xs text-[#F5EBDD] rounded-sm">
                    <Building2 size={12} className="text-[#F3CD75]" />
                    <span>{client.industry}</span>
                  </span>
                )}
                {partnershipDate && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#D4A63D]/40 bg-[#180609]/85 text-xs text-[#F3CD75] rounded-sm">
                    <CalendarClock size={12} />
                    <span>Partner Since {partnershipDate}</span>
                  </span>
                )}
              </div>
            </div>

            {/* 2. Brand Overview & 3. Platforms & Services */}
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
              <section className="xl:col-span-2 border border-[#D4A63D]/35 bg-[#180609]/65 p-5 rounded-sm space-y-2">
                <h3 className="text-[10px] uppercase tracking-[0.28em] text-[#F3CD75] font-semibold">
                  Brand Overview
                </h3>
                {client.description?.trim() ? (
                  <p className="text-sm text-[#F5EBDD]/90 leading-relaxed">{client.description}</p>
                ) : (
                  <p className="text-xs sm:text-sm text-[#F5EBDD]/65 italic leading-relaxed">
                    Official brand introduction for {displayName} coming soon.
                  </p>
                )}
              </section>

              <section className="border border-[#D4A63D]/35 bg-[#180609]/65 p-5 rounded-sm space-y-2.5">
                <h3 className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.28em] text-[#F3CD75] font-semibold">
                  <Layers size={12} />
                  <span>Platforms &amp; Services</span>
                </h3>
                {platformTags.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {platformTags.map((tag) => (
                      <span
                        key={tag}
                        className="px-3 py-1 text-[11px] uppercase tracking-[0.16em] border border-[#D4A63D]/55 bg-[#4A0D16]/85 text-[#F3CD75] rounded-sm"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#F5EBDD]/65 leading-relaxed">
                    Active campaign platforms and creative services for {displayName}.
                  </p>
                )}
              </section>
            </div>

            {/* 4. Recorded Projects & Work Completed */}
            <section className="border border-[#D4A63D]/35 bg-[#180609]/65 p-5 rounded-sm space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.28em] text-[#F3CD75] font-semibold">
                  <CheckCircle2 size={13} />
                  <span>Recorded Projects &amp; Work Completed</span>
                </h3>
                {projects.length > 0 && (
                  <span className="text-[10px] uppercase tracking-[0.2em] text-[#D4A63D]">
                    {projects.length} Published {projects.length === 1 ? 'Project' : 'Projects'}
                  </span>
                )}
              </div>

              {loading ? (
                <p className="text-xs text-[#F5EBDD]/65">Loading published client projects…</p>
              ) : projects.length > 0 ? (
                <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {projects.map((proj) => (
                    <li
                      key={proj.id}
                      className="border border-[#D4A63D]/30 bg-[#4A0D16]/45 p-4 rounded-sm space-y-1.5"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="text-sm font-semibold text-[#F5EBDD]">{proj.project_name}</p>
                        {proj.published_at && (
                          <span className="text-[10px] uppercase tracking-[0.18em] text-[#D4A63D]">
                            {formatDisplayDate(proj.published_at)}
                          </span>
                        )}
                      </div>
                      {proj.platform && (
                        <span className="inline-block text-[10px] uppercase tracking-[0.18em] text-[#F3CD75] bg-[#180609]/70 border border-[#D4A63D]/35 px-2 py-0.5 rounded-sm">
                          {proj.platform}
                        </span>
                      )}
                      {proj.project_description && (
                        <p className="text-xs text-[#F5EBDD]/80 mt-1 leading-relaxed">
                          {proj.project_description}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="border border-dashed border-[#D4A63D]/30 bg-[#4A0D16]/25 p-4 rounded-sm text-xs text-[#F5EBDD]/70 leading-relaxed">
                  Published project records for {displayName} will be showcased here.
                </div>
              )}
            </section>

            {/* 5. Video Deliverables — Two Prominent Clickable Large Cards */}
            <section className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#D4A63D]/35">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.28em] text-[#F3CD75] font-semibold">
                    Video Deliverables
                  </p>
                  <h3 className="font-display text-2xl sm:text-3xl text-[#F5EBDD]">
                    Client Video Gallery
                  </h3>
                </div>
                {selectedDeliverable && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDeliverable(null);
                      setActiveVideo(null);
                    }}
                    className="px-3 py-1.5 text-[10px] uppercase tracking-[0.2em] border border-[#D4A63D]/50 bg-[#4A0D16]/80 text-[#F3CD75] hover:bg-[#710F1B] hover:border-[#F3CD75] transition-colors rounded-sm"
                  >
                    Close Gallery
                  </button>
                )}
              </div>

              {/* Large Deliverable Cards: ONLY Client Reels & Video Shoots */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                {deliverableCards.map((card) => {
                  const isSelected = selectedDeliverable === card.key;
                  const IconComponent = card.icon;
                  return (
                    <button
                      key={card.key}
                      type="button"
                      onClick={() => handleOpenDeliverable(card.key)}
                      aria-expanded={isSelected}
                      className={`group text-left p-6 sm:p-7 rounded-sm border transition-all duration-200 flex flex-col justify-between min-h-[188px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F3CD75] ${
                        isSelected
                          ? 'border-[#F3CD75] bg-gradient-to-br from-[#710F1B] via-[#4A0D16] to-[#26070B] shadow-[0_18px_40px_rgba(0,0,0,0.55),0_0_24px_rgba(212,166,61,0.22)]'
                          : 'border-[#D4A63D]/45 bg-gradient-to-br from-[#4A0D16]/85 via-[#2C080E]/90 to-[#180609]/95 hover:border-[#F3CD75] hover:shadow-[0_14px_34px_rgba(0,0,0,0.45)]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3 w-full">
                        <span
                          className={`w-12 h-12 rounded-sm flex items-center justify-center border transition-colors ${
                            isSelected
                              ? 'bg-[#D4A63D] border-[#F3CD75] text-[#180609]'
                              : 'bg-[#180609]/90 border-[#D4A63D]/60 text-[#F3CD75] group-hover:border-[#F3CD75]'
                          }`}
                        >
                          <IconComponent size={22} />
                        </span>

                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-sm border border-[#D4A63D]/50 bg-[#180609]/80 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#F3CD75]">
                          <span>
                            {card.count} {card.count === 1 ? 'Video' : 'Videos'}
                          </span>
                        </span>
                      </div>

                      <div className="mt-6 space-y-1.5">
                        <h4 className="font-display text-2xl sm:text-3xl text-[#F5EBDD] group-hover:text-[#F3CD75] transition-colors">
                          {card.title}
                        </h4>
                        <p className="text-xs sm:text-sm text-[#F5EBDD]/78 leading-relaxed">
                          {card.subtitle}
                        </p>
                      </div>

                      <div className="mt-5 pt-3 border-t border-[#D4A63D]/25 flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.22em] text-[#F3CD75]">
                        <span>{isSelected ? 'Viewing Gallery' : `Open ${card.title}`}</span>
                        <Play size={12} fill="currentColor" />
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Active Inline Video Player */}
              {activeVideo && (
                <div className="border border-[#F3CD75] bg-[#0C0305] p-3 space-y-2.5 rounded-sm shadow-2xl">
                  <div className="flex items-center justify-between gap-3 px-1">
                    <span className="text-[11px] uppercase tracking-[0.22em] text-[#F3CD75] font-semibold truncate">
                      Now Playing · {activeVideo.title}
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveVideo(null)}
                      className="text-[10px] uppercase tracking-[0.2em] text-[#F5EBDD]/80 hover:text-white border border-[#D4A63D]/45 px-2.5 py-1 rounded-sm"
                    >
                      Close Player ×
                    </button>
                  </div>
                  <EmbeddedMediaPlayer
                    url={activeVideo.url}
                    title={activeVideo.title}
                    poster={activeVideo.poster}
                    autoPlay
                  />
                </div>
              )}

              {/* Selected Deliverable Category Video Gallery */}
              {selectedDeliverable && (
                <div
                  ref={galleryRef}
                  className="border border-[#D4A63D]/40 bg-[#180609]/80 p-5 rounded-sm space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#D4A63D]/25">
                    <h4 className="font-display text-2xl text-[#F3CD75]">
                      {selectedDeliverable === 'reels' ? 'Client Reels' : 'Video Shoots'}
                    </h4>
                    <span className="text-[10px] uppercase tracking-[0.22em] text-[#D4A63D]">
                      {activeCategoryVideos.length} Published{' '}
                      {activeCategoryVideos.length === 1 ? 'Deliverable' : 'Deliverables'}
                    </span>
                  </div>

                  {activeCategoryVideos.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                      {activeCategoryVideos.map((vid) => (
                        <article
                          key={vid.id}
                          className="group border border-[#D4A63D]/45 bg-[#2A070C]/85 hover:border-[#F3CD75] transition-all overflow-hidden rounded-sm flex flex-col"
                        >
                          <button
                            type="button"
                            disabled={!vid.videoUrl}
                            onClick={() => {
                              if (!vid.videoUrl) return;
                              setActiveVideo({
                                url: vid.videoUrl,
                                title: vid.title,
                                poster: vid.thumbnailUrl,
                              });
                            }}
                            className="text-left w-full flex-1 flex flex-col disabled:cursor-default focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F3CD75]"
                          >
                            <div className="relative aspect-video w-full bg-[#0E0406] border-b border-[#D4A63D]/30 overflow-hidden">
                              <MediaThumbnailSurface
                                videoUrl={vid.videoUrl}
                                thumbnailUrl={vid.thumbnailUrl}
                                title={vid.title}
                                fallbackIcon={<Film size={26} className="text-[#D4A63D]/70" />}
                              />

                              {vid.videoUrl && (
                                <span className="absolute inset-0 flex items-center justify-center bg-[#180609]/30 group-hover:bg-[#180609]/50 transition-colors">
                                  <span className="w-11 h-11 rounded-full bg-gradient-to-b from-[#710F1B] to-[#4A0D16] border border-[#F3CD75] text-[#F3CD75] flex items-center justify-center shadow-[0_0_24px_rgba(212,166,61,0.45)] group-hover:scale-110 transition-transform">
                                    <Play size={16} fill="currentColor" className="ml-0.5" />
                                  </span>
                                </span>
                              )}
                            </div>

                            <div className="p-4 flex-1 flex flex-col justify-between gap-2">
                              <div>
                                <p className="text-[10px] uppercase tracking-[0.22em] text-[#F3CD75]">
                                  {vid.categoryLabel}
                                  {vid.platform ? ` · ${vid.platform}` : ''}
                                </p>
                                <h5 className="font-display text-xl text-[#F5EBDD] mt-0.5 leading-snug line-clamp-2">
                                  {vid.title}
                                </h5>
                                {vid.description && (
                                  <p className="text-xs text-[#F5EBDD]/75 mt-1 line-clamp-2">
                                    {vid.description}
                                  </p>
                                )}
                              </div>
                            </div>
                          </button>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <div className="border border-dashed border-[#D4A63D]/35 bg-[#4A0D16]/25 p-6 rounded-sm text-center space-y-1.5">
                      <p className="font-display text-xl text-[#F5EBDD]">
                        No Published{' '}
                        {selectedDeliverable === 'reels' ? 'Client Reels' : 'Video Shoots'} Yet
                      </p>
                      <p className="text-xs text-[#F5EBDD]/70">
                        Published{' '}
                        {selectedDeliverable === 'reels'
                          ? 'reels and short-form edits'
                          : 'cinematography and production shoots'}{' '}
                        for {displayName} will appear here.
                      </p>
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>
        </div>
      </motion.div>

      {/* Optional Enlarged Visual Lightbox */}
      {lightboxImage && (
        <div
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-[90] bg-black/90 backdrop-blur-md flex flex-col items-center justify-center p-6"
        >
          <div className="max-w-4xl w-full space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between text-xs uppercase tracking-[0.22em] text-[#F3CD75]">
              <span>{lightboxImage.title}</span>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                className="px-3 py-1 border border-[#D4A63D]/60 bg-[#4A0D16] text-[#F5EBDD] rounded-sm"
              >
                Close ×
              </button>
            </div>
            <img
              src={lightboxImage.url}
              alt={lightboxImage.title}
              className="w-full max-h-[78vh] object-contain border border-[#D4A63D]/50 bg-[#180609]"
            />
          </div>
        </div>
      )}
    </motion.div>
  );
}
