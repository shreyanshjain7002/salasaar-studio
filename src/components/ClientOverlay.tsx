import { CalendarClock, Film, Route, BarChart3, ExternalLink, Briefcase, Info } from 'lucide-react';
import { OverlayShell } from '@/components/OverlayShell';
import { useClients, useClientProfile, type ClientRow } from '@/lib/data';
import { useStudio } from '@/state/studioState';

function formatDate(d: string | null | undefined): string {
  if (!d) return 'Not yet recorded';
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return d;
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
}

/** Individual client brand case study view. */
export function ClientOverlay() {
  const { overlay, openClient } = useStudio();
  const { data: clients } = useClients();
  const open = overlay.clientId !== null;
  const client: ClientRow | undefined = clients.find((c) => c.id === overlay.clientId);
  const { profile, projects, timeline, error, loading } = useClientProfile(overlay.clientId);

  const socialEntries = profile?.social_stats ? Object.entries(profile.social_stats) : [];
  const startDate = client?.start_date || profile?.onboarding_date || null;
  const primaryProject = projects[0] ?? null;
  const primaryVideoUrl = profile?.first_project_video_url || primaryProject?.first_video_url || null;
  const primaryThumbUrl = profile?.video_thumbnail_url || primaryProject?.thumbnail_url || null;

  return (
    <OverlayShell
      open={open}
      onClose={() => openClient(null, 'journey')}
      title={client?.name ?? ''}
      eyebrow={client?.industry ? `Client Journey · ${client.industry}` : 'Client Case Study'}
      wide
    >
      {loading && <p className="text-charcoalMuted text-sm mb-4">Loading client profile…</p>}
      {error && <p className="text-red-700 text-sm mb-4">Could not load client profile: {error}</p>}

      {client && (
        <div className="space-y-8">
          {/* Client header with logo + start date */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-champagne/30 bg-pearl p-5">
            <div className="flex items-center gap-4">
              {client.logo_url ? (
                <img
                  src={client.logo_url}
                  alt={`${client.name} official logo`}
                  className="w-16 h-16 object-contain border border-champagne/30 bg-ivory p-1.5"
                  loading="lazy"
                />
              ) : (
                <div className="w-16 h-16 border border-champagne/35 bg-champagnecream/60 flex items-center justify-center text-[10px] uppercase tracking-widest text-champagneDeep text-center px-1">
                  Logo Pending
                </div>
              )}
              <div>
                <h3 className="font-display text-2xl text-charcoal">{client.name}</h3>
                {client.description && (
                  <p className="text-xs text-charcoal/80 mt-1 max-w-xl">{client.description}</p>
                )}
              </div>
            </div>
            <div className="border border-champagne/25 bg-ivory px-4 py-3 flex-shrink-0">
              <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.22em] text-champagneDeep">
                <CalendarClock size={12} /> Joined / Started
              </p>
              <p className="text-sm font-medium text-charcoal mt-1">{formatDate(startDate)}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* LEFT — Timeline & Social Media Dashboard */}
            <div className="space-y-6">
              <div>
                <h4 className="flex items-center gap-2 text-[11px] uppercase tracking-[0.28em] text-champagneDeep mb-3">
                  <Route size={13} /> Project Timeline
                </h4>
                {timeline.length === 0 ? (
                  <p className="text-sm text-charcoalMuted italic border border-champagne/20 bg-pearl p-4">
                    Project milestones will appear here once added in Studio Admin.
                  </p>
                ) : (
                  <ol className="relative border-l border-champagne/45 space-y-5 pl-5">
                    {timeline.map((m) => (
                      <li key={m.id} className="relative">
                        <span className="absolute -left-[25px] top-1 w-2.5 h-2.5 rounded-full bg-champagne" />
                        <p className="text-xs text-champagneDeep">{formatDate(m.milestone_date)}</p>
                        <p className="text-charcoal font-medium">{m.title}</p>
                        {m.description && <p className="text-sm text-charcoal/75 mt-0.5">{m.description}</p>}
                      </li>
                    ))}
                  </ol>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h4 className="flex items-center gap-2 text-[11px] uppercase tracking-[0.28em] text-champagneDeep">
                    <BarChart3 size={13} /> Social Media Dashboard
                  </h4>
                  <span className="inline-flex items-center gap-1 text-[10px] text-charcoalMuted">
                    <Info size={11} /> Manually updated by studio
                  </span>
                </div>
                {socialEntries.length === 0 ? (
                  <p className="text-sm text-charcoalMuted italic border border-champagne/20 bg-pearl p-4">
                    No social statistics recorded yet. Verified figures appear only when supplied by the studio.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {socialEntries.map(([k, v]) => (
                      <div key={k} className="border border-champagne/30 bg-softbutter/45 px-4 py-3">
                        <p className="text-[10px] uppercase tracking-[0.18em] text-charcoalMuted">{k}</p>
                        <p className="text-lg text-charcoal font-semibold mt-0.5">{String(v)}</p>
                      </div>
                    ))}
                  </div>
                )}
                {profile?.social_stats_updated_at && (
                  <p className="text-[10px] text-charcoalMuted mt-2">
                    Last updated {formatDate(profile.social_stats_updated_at)}
                  </p>
                )}
              </div>
            </div>

            {/* RIGHT — First Published Video & Portfolio Projects */}
            <div className="space-y-5">
              <div>
                <h4 className="flex items-center gap-2 text-[11px] uppercase tracking-[0.28em] text-champagneDeep mb-3">
                  <Film size={13} /> First Published Project Video
                </h4>
                <div className="relative aspect-video bg-champagnecream/45 border border-champagne/35 overflow-hidden">
                  {primaryVideoUrl ? (
                    <video
                      className="w-full h-full object-cover"
                      controls
                      preload="metadata"
                      poster={primaryThumbUrl ?? undefined}
                      src={primaryVideoUrl}
                    />
                  ) : primaryThumbUrl ? (
                    <>
                      <img
                        src={primaryThumbUrl}
                        alt={`${client.name} project thumbnail`}
                        className="w-full h-full object-cover"
                        loading="lazy"
                      />
                      <span className="absolute inset-0 flex items-center justify-center text-charcoal text-xs uppercase tracking-widest bg-ivory/75">
                        Video pending upload
                      </span>
                    </>
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-center p-6">
                      <Film size={28} className="text-champagneDeep mb-2" />
                      <p className="text-sm text-charcoalMuted">
                        First published project video will appear here once uploaded via Studio Admin.
                      </p>
                    </div>
                  )}
                </div>
                {primaryVideoUrl && (
                  <a
                    href={primaryVideoUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-flex items-center gap-1.5 text-xs uppercase tracking-widest text-champagneDeep hover:text-charcoal transition-colors"
                  >
                    <ExternalLink size={12} /> Open video in new tab
                  </a>
                )}
              </div>

              {projects.length > 0 && (
                <div>
                  <h4 className="flex items-center gap-2 text-[11px] uppercase tracking-[0.28em] text-champagneDeep mb-3">
                    <Briefcase size={13} /> Portfolio Work ({projects.length})
                  </h4>
                  <div className="space-y-2.5">
                    {projects.map((proj) => (
                      <div key={proj.id} className="border border-champagne/25 bg-pearl p-4">
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-medium text-charcoal text-sm">{proj.project_name}</p>
                          {proj.platform && (
                            <span className="text-[10px] uppercase tracking-widest text-champagneDeep">
                              {proj.platform}
                            </span>
                          )}
                        </div>
                        {proj.project_description && (
                          <p className="text-xs text-charcoal/75 mt-1">{proj.project_description}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </OverlayShell>
  );
}
