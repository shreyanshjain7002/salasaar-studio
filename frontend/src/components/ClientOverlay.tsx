import { CalendarClock, Film, Route, BarChart3, Info, FolderKanban } from 'lucide-react';
import { EmbeddedMediaPlayer } from '@/components/EmbeddedMediaPlayer';
import { OverlayShell } from '@/components/OverlayShell';
import { useClients, useClientProfile, type ClientRow } from '@/lib/data';
import { resolveVerifiedClientLogo } from '@/containers/work/workConfig';
import { useStudio } from '@/state/studioState';

const TIMELINE_TYPE_LABELS: Record<string, string> = {
  milestone: 'Milestone',
  launch: 'Product & Launch Update',
  campaign: 'Campaign Update',
  reel: 'Completed Deliverable',
  case_study: 'Case Study',
  award: 'Recognition',
  other: 'Project Progress',
};

function formatDate(d: string | null | undefined): string {
  if (!d) return 'Not yet recorded';
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return d;
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
}

function isImageMediaUrl(url: string): boolean {
  return /\.(jpe?g|png|webp|gif)(\?.*)?$/i.test(url);
}

/**
 * Container 05 — Individual Client Profile Overlay
 * Retains strictly the 5 approved sections:
 * 1. Client logo and client name
 * 2. Joined / Started date
 * 3. Project Timeline (milestones, product/campaign updates, deliverables & optional media)
 * 4. Social Media Dashboard (verified studio-entered statistics only)
 * 5. First Published Project Video (separate featured video selected from published projects)
 */
export function ClientOverlay() {
  const { overlay, openClient } = useStudio();
  const { data: clients } = useClients();
  const open = overlay.clientId !== null;
  const client: ClientRow | undefined = clients.find((c) => c.id === overlay.clientId);
  const { featuredProject, timeline, socialStats, error, loading } = useClientProfile(
    overlay.clientId,
  );

  const socialEntries = socialStats?.stats ? Object.entries(socialStats.stats) : [];
  const startDate = client?.start_date || null;
  const primaryVideoUrl = featuredProject?.first_video_url || null;
  const primaryThumbUrl = featuredProject?.thumbnail_url || null;
  const clientLogo = client ? resolveVerifiedClientLogo(client) : null;

  return (
    <OverlayShell
      open={open}
      onClose={() => openClient(null, 'journey')}
      title={client?.name ?? ''}
      eyebrow={client?.industry ? `Our Clients · ${client.industry}` : 'Our Clients'}
      wide
      variant="crimson"
    >
      {loading && <p className="text-[#F5EBDD]/65 text-sm mb-4">Loading client profile…</p>}
      {error && (
        <p className="text-[#F3CD75] text-sm mb-4">Could not load client profile: {error}</p>
      )}

      {client && (
        <div className="space-y-8">
          {/* 1. Client Logo & Name + 2. Joined / Started Date */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-[#D4A63D]/40 bg-[#4A0D16]/55 p-5 rounded-sm">
            <div className="flex items-center gap-4">
              {clientLogo ? (
                <img
                  src={clientLogo}
                  alt={`${client.name} official logo`}
                  className="w-16 h-16 object-contain border border-[#D4A63D]/45 bg-[#F5EBDD] p-1.5 rounded-sm"
                  loading="lazy"
                />
              ) : (
                <div className="w-16 h-16 border border-[#D4A63D]/50 bg-[#710F1B] flex items-center justify-center text-sm font-display font-bold uppercase tracking-widest text-[#F3CD75] text-center px-1 rounded-sm">
                  {client.name.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div>
                <h3 className="font-display text-2xl sm:text-3xl text-[#F5EBDD]">{client.name}</h3>
                {client.industry && (
                  <p className="text-[11px] uppercase tracking-[0.22em] text-[#F3CD75] mt-0.5">
                    {client.industry}
                  </p>
                )}
              </div>
            </div>
            <div className="border border-[#D4A63D]/45 bg-[#710F1B] px-4 py-3 flex-shrink-0 rounded-sm">
              <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.22em] text-[#F3CD75]">
                <CalendarClock size={12} /> Joined / Started
              </p>
              <p className="text-sm font-medium text-[#F5EBDD] mt-1">{formatDate(startDate)}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* LEFT — 3. Project Timeline & 4. Social Media Dashboard */}
            <div className="space-y-7">
              <div>
                <h4 className="flex items-center gap-2 text-[11px] uppercase tracking-[0.28em] text-[#F3CD75] mb-3">
                  <Route size={13} /> Project Timeline
                </h4>
                {timeline.length === 0 ? (
                  <p className="text-sm text-[#F5EBDD]/65 italic border border-[#D4A63D]/25 bg-[#4A0D16]/45 p-4 rounded-sm">
                    Published project milestones, product updates, and deliverables will appear here.
                  </p>
                ) : (
                  <ol className="relative border-l border-[#D4A63D]/55 space-y-5 pl-5">
                    {timeline.map((m) => {
                      const typeLabel =
                        (m.highlight_type && TIMELINE_TYPE_LABELS[m.highlight_type]) || 'Milestone';
                      const showImageAttachment =
                        Boolean(m.media_url) &&
                        (isImageMediaUrl(m.media_url || '') ||
                          (m.media_source_type === 'r2_upload' && !m.thumbnail_url && !/\.mp4$/i.test(m.media_url || '')));

                      return (
                        <li
                          key={m.id}
                          className="relative border border-[#D4A63D]/25 bg-[#4A0D16]/40 p-3.5 rounded-sm space-y-1.5"
                        >
                          <span className="absolute -left-[26px] top-4 w-2.5 h-2.5 rounded-full bg-[#D4A63D] border border-[#180609]" />
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] text-[#F3CD75]">
                              {formatDate(m.milestone_date)}
                            </span>
                            <span className="text-[9px] uppercase tracking-[0.2em] px-2 py-0.5 rounded-sm border border-[#D4A63D]/45 bg-[#710F1B]/80 text-[#F3CD75]">
                              {typeLabel}
                            </span>
                          </div>
                          <p className="text-[#F5EBDD] font-medium text-sm sm:text-base">
                            {m.title}
                          </p>
                          {m.project_name && (
                            <p className="inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.18em] text-[#D4A63D]">
                              <FolderKanban size={11} />
                              <span>{m.project_name}</span>
                            </p>
                          )}
                          {m.description && (
                            <p className="text-xs sm:text-sm text-[#F5EBDD]/80 leading-relaxed">
                              {m.description}
                            </p>
                          )}
                          {m.media_url && (
                            <div className="pt-2">
                              {showImageAttachment ? (
                                <img
                                  src={m.media_url}
                                  alt={m.title}
                                  loading="lazy"
                                  className="w-full max-h-52 object-cover border border-[#D4A63D]/40 bg-[#180609] rounded-sm"
                                />
                              ) : (
                                <EmbeddedMediaPlayer
                                  url={m.media_url}
                                  title={m.title}
                                  poster={m.thumbnail_url}
                                  compact
                                />
                              )}
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h4 className="flex items-center gap-2 text-[11px] uppercase tracking-[0.28em] text-[#F3CD75]">
                    <BarChart3 size={13} /> Social Media Dashboard
                  </h4>
                  <span className="inline-flex items-center gap-1 text-[10px] text-[#F5EBDD]/65">
                    <Info size={11} /> Verified studio figures
                  </span>
                </div>
                {socialEntries.length === 0 ? (
                  <p className="text-sm text-[#F5EBDD]/65 italic border border-[#D4A63D]/25 bg-[#4A0D16]/45 p-4 rounded-sm">
                    Verified social performance figures will appear here once published.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {socialEntries.map(([k, v]) => (
                      <div
                        key={k}
                        className="border border-[#D4A63D]/35 bg-[#710F1B]/65 px-4 py-3 rounded-sm"
                      >
                        <p className="text-[10px] uppercase tracking-[0.18em] text-[#F3CD75]/85">
                          {k}
                        </p>
                        <p className="text-lg text-[#F5EBDD] font-semibold mt-0.5">{String(v)}</p>
                      </div>
                    ))}
                  </div>
                )}
                {socialStats?.updatedAt && (
                  <p className="text-[10px] text-[#F5EBDD]/65 mt-2">
                    Last updated {formatDate(socialStats.updatedAt)}
                  </p>
                )}
              </div>
            </div>

            {/* RIGHT — 5. First Published Project Video (Dedicated Featured Video Section) */}
            <div>
              <h4 className="flex items-center gap-2 text-[11px] uppercase tracking-[0.28em] text-[#F3CD75] mb-3">
                <Film size={13} /> First Published Project Video
              </h4>
              <div className="relative bg-[#180609] border border-[#D4A63D]/45 overflow-hidden p-3 space-y-3 rounded-sm">
                {primaryVideoUrl ? (
                  <>
                    <EmbeddedMediaPlayer
                      url={primaryVideoUrl}
                      title={featuredProject?.project_name || `${client.name} Featured Video`}
                      poster={primaryThumbUrl}
                      compact
                    />
                    {featuredProject && (
                      <div className="border-t border-[#D4A63D]/25 pt-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="font-display text-lg text-[#F5EBDD]">
                            {featuredProject.project_name}
                          </p>
                          {featuredProject.project_description && (
                            <p className="text-xs text-[#F5EBDD]/75 mt-0.5 line-clamp-2">
                              {featuredProject.project_description}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.18em] text-[#F3CD75]">
                          {featuredProject.platform && (
                            <span className="border border-[#D4A63D]/45 bg-[#4A0D16] px-2 py-0.5 rounded-sm">
                              {featuredProject.platform}
                            </span>
                          )}
                          {featuredProject.published_at && (
                            <span>{formatDate(featuredProject.published_at)}</span>
                          )}
                        </div>
                      </div>
                    )}
                  </>
                ) : primaryThumbUrl ? (
                  <div className="relative aspect-video">
                    <img
                      src={primaryThumbUrl}
                      alt={`${client.name} project thumbnail`}
                      className="w-full h-full object-cover"
                      loading="lazy"
                    />
                    <span className="absolute inset-0 flex items-center justify-center text-[#F5EBDD] text-xs uppercase tracking-widest bg-[#180609]/80">
                      Featured video coming soon
                    </span>
                  </div>
                ) : (
                  <div className="aspect-video w-full flex flex-col items-center justify-center text-center p-6">
                    <Film size={28} className="text-[#F3CD75] mb-2" />
                    <p className="text-sm text-[#F5EBDD]/65">
                      Featured project video for {client.name} will be showcased here once published.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </OverlayShell>
  );
}
