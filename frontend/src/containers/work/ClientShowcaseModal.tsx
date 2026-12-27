import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  BarChart3,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clapperboard,
  Film,
  Image as ImageIcon,
  Layers,
  Maximize2,
  Play,
  Route,
  Sparkles,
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

type VideoCategoryFilter = 'all' | 'reels' | 'promos' | 'shoots';

interface VideoGalleryItem {
  id: string;
  title: string;
  category: 'reels' | 'promos' | 'shoots' | 'other';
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

function classifyProjectVideo(proj: ClientProject): {
  category: 'reels' | 'promos' | 'shoots' | 'other';
  label: string;
} {
  const hay = `${proj.project_name} ${proj.platform ?? ''} ${proj.project_description ?? ''}`.toLowerCase();
  if (hay.includes('reel') || hay.includes('short') || hay.includes('instagram')) {
    return { category: 'reels', label: 'Client Reel' };
  }
  if (hay.includes('promo') || hay.includes('campaign') || hay.includes('ad')) {
    return { category: 'promos', label: 'Promotional Video' };
  }
  if (hay.includes('shoot') || hay.includes('film') || hay.includes('cinema')) {
    return { category: 'shoots', label: 'Video Shoot' };
  }
  return { category: 'other', label: 'Brand Video' };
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
 * Full-Screen 25/75 SALASAR STUDIO Client Showcase Presentation
 * - Blurred & darkened cargo-ship environment remains visible behind the showcase.
 * - Left 25% (lg:col-span-3): Real client visual media gallery (thumbnails, project visuals, lightbox).
 * - Right 75% (lg:col-span-9): Client identity, verified logo, description, project info, work completed,
 *   timeline milestones, services/platforms, and full video deliverables gallery with inline playback.
 * - 100% Royal Crimson, Antique Gold, Champagne Gold & Warm Ivory brand palette.
 */
export function ClientShowcaseModal({
  client,
  clientIndex,
  reducedMotion,
  onClose,
}: ClientShowcaseModalProps) {
  const { profile, projects, timeline, loading } = useClientProfile(client.id);
  const [videoFilter, setVideoFilter] = useState<VideoCategoryFilter>('all');
  const [activeVideo, setActiveVideo] = useState<{ url: string; title: string; poster: string | null } | null>(null);
  const [lightboxImage, setLightboxImage] = useState<{ url: string; title: string } | null>(null);
  const [logoFailed, setLogoFailed] = useState(false);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  const boxed = isBoxedBrand(client.name, client.slug);
  const displayName = getClientDisplayName(client);
  const deckLevel = getClientDeckLevel(clientIndex);
  const monogram = getClientMonogram(displayName);
  const verifiedLogoUrl = useMemo(() => resolveVerifiedClientLogo(client), [client]);

  useEffect(() => {
    setLogoFailed(false);
    setActiveVideo(null);
    setLightboxImage(null);
    setVideoFilter('all');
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

  // Build real video deliverables strictly from local database / IndexedDB-resolved records
  const videoItems: VideoGalleryItem[] = useMemo(() => {
    const items: VideoGalleryItem[] = [];
    if (profile?.first_project_video_url || profile?.video_thumbnail_url) {
      items.push({
        id: 'primary-profile-video',
        title: `${displayName} — Featured Launch Film`,
        category: 'shoots',
        categoryLabel: 'Video Shoot',
        videoUrl: profile.first_project_video_url,
        thumbnailUrl: profile.video_thumbnail_url,
        platform: null,
        description: null,
        publishedAt: profile.onboarding_date,
      });
    }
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
  }, [profile, projects, displayName]);

  // Build Left-25% Visual Media Gallery strictly from real available media (zero fabricated photos)
  const visualMediaItems: VisualGalleryItem[] = useMemo(() => {
    const media: VisualGalleryItem[] = [];
    const seen = new Set<string>();

    if (profile?.video_thumbnail_url) {
      seen.add(profile.video_thumbnail_url);
      media.push({
        id: 'profile-thumb',
        title: `${displayName} — Featured Visual`,
        subtitle: 'Primary Campaign Preview',
        imageUrl: profile.video_thumbnail_url,
        videoUrl: profile.first_project_video_url,
      });
    }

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
          subtitle: p.platform || 'Video Frame Preview',
          imageUrl: null,
          videoUrl: p.first_video_url,
        });
      }
    });

    return media;
  }, [profile, projects, displayName]);

  const filteredVideos = useMemo(() => {
    if (videoFilter === 'all') return videoItems;
    return videoItems.filter((v) => v.category === videoFilter);
  }, [videoItems, videoFilter]);

  const platformTags = useMemo(() => {
    const tags = new Set<string>();
    projects.forEach((p) => {
      if (p.platform?.trim()) tags.add(p.platform.trim());
    });
    return Array.from(tags);
  }, [projects]);

  const socialStatsEntries = useMemo(
    () => (profile?.social_stats ? Object.entries(profile.social_stats) : []),
    [profile],
  );

  const partnershipDate = formatDisplayDate(client.start_date || profile?.onboarding_date);

  const videoSlotGuides = [
    { key: 'reels', icon: Clapperboard, title: 'Client Reels', note: 'Short-form vertical reels & social edits' },
    { key: 'promos', icon: Sparkles, title: 'Promotional Videos', note: 'Brand campaigns & commercial promos' },
    { key: 'shoots', icon: Video, title: 'Video Shoots', note: 'On-location cinematography & production shoots' },
    { key: 'other', icon: Film, title: 'Brand Video Content', note: 'Additional published video deliverables' },
  ];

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
          {/* ==================== LEFT 25% (3/12) — CLIENT VISUAL MEDIA GALLERY ==================== */}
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
                  ? `${visualMediaItems.length} recorded visual ${visualMediaItems.length === 1 ? 'asset' : 'assets'}`
                  : 'Curated media archive'}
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
              <div className="border border-dashed border-[#D4A63D]/40 bg-[#4A0D16]/35 p-5 rounded-sm text-center space-y-3">
                <div className="w-12 h-12 mx-auto rounded-full border border-[#D4A63D]/55 bg-[#180609]/85 flex items-center justify-center text-[#F3CD75]">
                  <ImageIcon size={20} />
                </div>
                <div>
                  <p className="font-display text-xl text-[#F5EBDD]">Visual Gallery Ready</p>
                  <p className="text-xs text-[#F5EBDD]/70 mt-1.5 leading-relaxed">
                    No project images or video thumbnails are currently uploaded for{' '}
                    <span className="text-[#F3CD75]">{displayName}</span>. Add project visuals or
                    video thumbnails via Studio Admin to populate this gallery.
                  </p>
                </div>
              </div>
            )}
          </aside>

          {/* ==================== RIGHT 75% (9/12) — CLIENT DETAILS, PROJECTS & VIDEOS ==================== */}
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

              {/* Recorded Metadata Badges (Industry & Partnership Date) */}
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

            {/* 2. Client Overview & Recorded Services/Platforms */}
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
              <section className="xl:col-span-2 border border-[#D4A63D]/35 bg-[#180609]/65 p-5 rounded-sm space-y-2">
                <h3 className="text-[10px] uppercase tracking-[0.28em] text-[#F3CD75] font-semibold">
                  Brand Overview
                </h3>
                {client.description?.trim() ? (
                  <p className="text-sm text-[#F5EBDD]/90 leading-relaxed">{client.description}</p>
                ) : (
                  <p className="text-xs sm:text-sm text-[#F5EBDD]/65 italic leading-relaxed">
                    Brand overview for {displayName} has not been added yet. Update client details in
                    Studio Admin to display the official partner description here.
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
                    Recorded project platforms and deliverables will appear here once linked in
                    Studio Admin.
                  </p>
                )}
              </section>
            </div>

            {/* 3. Work Completed, Project Records & Timeline */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
              <section className="border border-[#D4A63D]/35 bg-[#180609]/65 p-5 rounded-sm space-y-3">
                <h3 className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.28em] text-[#F3CD75] font-semibold">
                  <CheckCircle2 size={13} />
                  <span>Recorded Projects &amp; Work Completed</span>
                </h3>
                {loading ? (
                  <p className="text-xs text-[#F5EBDD]/65">Loading local client records…</p>
                ) : projects.length > 0 ? (
                  <ul className="space-y-2.5">
                    {projects.map((proj) => (
                      <li
                        key={proj.id}
                        className="border border-[#D4A63D]/25 bg-[#4A0D16]/45 p-3.5 rounded-sm"
                      >
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <p className="text-sm font-medium text-[#F5EBDD]">{proj.project_name}</p>
                          {proj.published_at && (
                            <span className="text-[10px] uppercase tracking-[0.18em] text-[#D4A63D]">
                              {formatDisplayDate(proj.published_at)}
                            </span>
                          )}
                        </div>
                        {proj.project_description && (
                          <p className="text-xs text-[#F5EBDD]/75 mt-1 leading-relaxed">
                            {proj.project_description}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="border border-dashed border-[#D4A63D]/35 bg-[#4A0D16]/25 p-4 rounded-sm text-xs text-[#F5EBDD]/70 leading-relaxed">
                    No client projects have been recorded for {displayName} yet. Add projects under
                    Studio Admin → Client Projects to showcase completed deliverables.
                  </div>
                )}
              </section>

              <section className="border border-[#D4A63D]/35 bg-[#180609]/65 p-5 rounded-sm space-y-3">
                <h3 className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.28em] text-[#F3CD75] font-semibold">
                  <Route size={13} />
                  <span>Partnership Timeline</span>
                </h3>
                {timeline.length > 0 ? (
                  <ol className="space-y-2.5 border-l border-[#D4A63D]/40 pl-4">
                    {timeline.map((step) => (
                      <li key={step.id} className="relative">
                        <span className="absolute -left-[21px] top-1.5 w-2.5 h-2.5 rounded-full bg-[#D4A63D] border border-[#180609]" />
                        <p className="text-sm font-medium text-[#F5EBDD]">{step.title}</p>
                        {step.milestone_date && (
                          <p className="text-[10px] uppercase tracking-[0.2em] text-[#F3CD75] mt-0.5">
                            {formatDisplayDate(step.milestone_date)}
                          </p>
                        )}
                        {step.description && (
                          <p className="text-xs text-[#F5EBDD]/75 mt-1">{step.description}</p>
                        )}
                      </li>
                    ))}
                  </ol>
                ) : (
                  <div className="border border-dashed border-[#D4A63D]/35 bg-[#4A0D16]/25 p-4 rounded-sm text-xs text-[#F5EBDD]/70 leading-relaxed">
                    Partnership milestones for {displayName} will display here once entered in
                    Studio Admin → Clients (Journey JSON).
                  </div>
                )}

                {socialStatsEntries.length > 0 && (
                  <div className="pt-3 border-t border-[#D4A63D]/25 space-y-2">
                    <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.24em] text-[#F3CD75]">
                      <BarChart3 size={12} /> Recorded Social Metrics
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {socialStatsEntries.map(([k, v]) => (
                        <div
                          key={k}
                          className="border border-[#D4A63D]/30 bg-[#4A0D16]/50 px-3 py-2 rounded-sm"
                        >
                          <p className="text-[10px] uppercase tracking-[0.16em] text-[#D4A63D] truncate">
                            {k}
                          </p>
                          <p className="font-display text-xl text-[#F5EBDD]">{String(v)}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            </div>

            {/* 4. Client Video Deliverables Gallery */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#D4A63D]/35">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.28em] text-[#F3CD75] font-semibold">
                    Video Deliverables
                  </p>
                  <h3 className="font-display text-2xl sm:text-3xl text-[#F5EBDD]">
                    Client Video Gallery
                  </h3>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'reels', label: 'Reels' },
                      { id: 'promos', label: 'Promos' },
                      { id: 'shoots', label: 'Shoots' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setVideoFilter(tab.id)}
                      className={`px-3 py-1.5 text-[10px] uppercase tracking-[0.2em] border transition-colors rounded-sm ${
                        videoFilter === tab.id
                          ? 'bg-[#D4A63D] text-[#180609] border-[#F3CD75] font-semibold'
                          : 'bg-[#180609]/85 text-[#F5EBDD]/80 border-[#D4A63D]/40 hover:border-[#F3CD75] hover:text-[#F5EBDD]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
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
                      onClick={() => {
                        setActiveVideo(null);
                      }}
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

              {filteredVideos.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                  {filteredVideos.map((vid) => (
                    <article
                      key={vid.id}
                      className="group border border-[#D4A63D]/45 bg-[#180609]/85 hover:border-[#F3CD75] transition-all overflow-hidden rounded-sm flex flex-col"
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
                            <h4 className="font-display text-xl text-[#F5EBDD] mt-0.5 leading-snug line-clamp-2">
                              {vid.title}
                            </h4>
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
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
                    {videoSlotGuides
                      .filter((slot) => videoFilter === 'all' || slot.key === videoFilter)
                      .map((slot) => (
                        <div
                          key={slot.key}
                          className="border border-dashed border-[#D4A63D]/40 bg-[#4A0D16]/35 p-4 rounded-sm flex flex-col justify-between min-h-[132px]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="w-8 h-8 rounded-sm flex items-center justify-center bg-[#180609]/90 border border-[#D4A63D]/55 text-[#F3CD75]">
                              <slot.icon size={15} />
                            </span>
                            <span className="text-[9px] uppercase tracking-[0.22em] text-[#D4A63D]">
                              Upload Ready
                            </span>
                          </div>
                          <div className="mt-3">
                            <p className="font-display text-lg text-[#F5EBDD]">{slot.title}</p>
                            <p className="text-[11px] text-[#F5EBDD]/70 mt-0.5 leading-snug">
                              {slot.note}
                            </p>
                          </div>
                        </div>
                      ))}
                  </div>
                  <p className="text-xs text-[#F5EBDD]/70 border border-[#D4A63D]/25 bg-[#180609]/70 px-4 py-2.5 rounded-sm">
                    Client reels, promotional films, and shoot deliverables for{' '}
                    <strong className="text-[#F3CD75]">{displayName}</strong> are ready for upload
                    through Studio Admin → Client Projects.
                  </p>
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
