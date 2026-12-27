import { CalendarClock, Film, Route, BarChart3, Briefcase, Info } from 'lucide-react';
import { EmbeddedMediaPlayer } from '@/components/EmbeddedMediaPlayer';
import { OverlayShell } from '@/components/OverlayShell';
import { useClients, useClientProfile, type ClientRow } from '@/lib/data';
import { useStudio } from '@/state/studioState';


// Permanent client logos are stored locally in public/assets/clients.
// Match by client name so the logo mapping does not depend on database row order.
const CLIENT_LOGOS: Record<string, string> = {
  kalyanmedicare: '/assets/clients/client-01-logo.jpeg',
  guptaindustry: '/assets/clients/client-02-logo.jpeg',
  diyaenterprises: '/assets/clients/client-03-logo.jpeg',
  arghadesigners: '/assets/clients/client-04-logo.jpeg',
  arghadesigner: '/assets/clients/client-04-logo.jpeg',
  shreeduggar: '/assets/clients/client-05-logo.jpeg',
  osiyabybafnas: '/assets/clients/client-06-logo.jpeg',
  oriyabybafnas: '/assets/clients/client-06-logo.jpeg',
  rajgharana: '/assets/clients/client-07-logo.jpeg',
  rajgarana: '/assets/clients/client-07-logo.jpeg',
  rajgharna: '/assets/clients/client-07-logo.jpeg',
  salasarweddingdecor: '/assets/clients/client-08-logo.jpeg',
  nakhralirestaurent: '/assets/clients/client-09-logo.jpeg',
  '15ad': '/assets/clients/client-10-logo.jpeg',
  isad: '/assets/clients/client-10-logo.jpeg',
};

function getClientLogo(name: string, databaseLogo?: string | null): string | null {
  const key = name.toLowerCase().replace(/[^a-z0-9]/g, '');
  return CLIENT_LOGOS[key] ?? databaseLogo ?? null;
}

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
  const clientLogo = client ? getClientLogo(client.name, client.logo_url) : null;

  return (
    <OverlayShell
      open={open}
      onClose={() => openClient(null, 'journey')}
      title={client?.name ?? ''}
      eyebrow={client?.industry ? `Client Journey · ${client.industry}` : 'Client Case Study'}
      wide
      variant="crimson"
    >
      {loading && <p className="text-[#F5EBDD]/65 text-sm mb-4">Loading client profile…</p>}
      {error && <p className="text-[#F3CD75] text-sm mb-4">Could not load client profile: {error}</p>}

      {client && (
        <div className="space-y-8">
          {/* Client header with logo + start date */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-[#D4A63D]/40 bg-[#4A0D16]/55 p-5">
            <div className="flex items-center gap-4">
              {clientLogo ? (
                <img
                  src={clientLogo}
                  alt={`${client.name} official logo`}
                  className="w-16 h-16 object-contain border border-[#D4A63D]/45 bg-[#F5EBDD] p-1.5"
                  loading="lazy"
                />
              ) : (
                <div className="w-16 h-16 border border-[#D4A63D]/50 bg-[#710F1B] flex items-center justify-center text-[10px] uppercase tracking-widest text-[#F3CD75] text-center px-1">
                  Logo Pending
                </div>
              )}
              <div>
                <h3 className="font-display text-2xl text-[#F5EBDD]">{client.name}</h3>
                {client.description && (
                  <p className="text-xs text-[#F5EBDD]/75 mt-1 max-w-xl">{client.description}</p>
                )}
              </div>
            </div>
            <div className="border border-[#D4A63D]/45 bg-[#710F1B] px-4 py-3 flex-shrink-0">
              <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.22em] text-[#F3CD75]">
                <CalendarClock size={12} /> Joined / Started
              </p>
              <p className="text-sm font-medium text-[#F5EBDD] mt-1">{formatDate(startDate)}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* LEFT — Timeline & Social Media Dashboard */}
            <div className="space-y-6">
              <div>
                <h4 className="flex items-center gap-2 text-[11px] uppercase tracking-[0.28em] text-[#F3CD75] mb-3">
                  <Route size={13} /> Project Timeline
                </h4>
                {timeline.length === 0 ? (
                  <p className="text-sm text-[#F5EBDD]/65 italic border border-[#D4A63D]/25 bg-[#4A0D16]/45 p-4">
                    Project milestones will appear here once added in Studio Admin.
                  </p>
                ) : (
                  <ol className="relative border-l border-[#D4A63D]/55 space-y-5 pl-5">
                    {timeline.map((m) => (
                      <li key={m.id} className="relative">
                        <span className="absolute -left-[25px] top-1 w-2.5 h-2.5 rounded-full bg-[#D4A63D]" />
                        <p className="text-xs text-[#F3CD75]">{formatDate(m.milestone_date)}</p>
                        <p className="text-[#F5EBDD] font-medium">{m.title}</p>
                        {m.description && <p className="text-sm text-[#F5EBDD]/70 mt-0.5">{m.description}</p>}
                      </li>
                    ))}
                  </ol>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h4 className="flex items-center gap-2 text-[11px] uppercase tracking-[0.28em] text-[#F3CD75]">
                    <BarChart3 size={13} /> Social Media Dashboard
                  </h4>
                  <span className="inline-flex items-center gap-1 text-[10px] text-[#F5EBDD]/65">
                    <Info size={11} /> Manually updated by studio
                  </span>
                </div>
                {socialEntries.length === 0 ? (
                  <p className="text-sm text-[#F5EBDD]/65 italic border border-[#D4A63D]/25 bg-[#4A0D16]/45 p-4">
                    No social statistics recorded yet. Verified figures appear only when supplied by the studio.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {socialEntries.map(([k, v]) => (
                      <div key={k} className="border border-[#D4A63D]/35 bg-[#710F1B]/65 px-4 py-3">
                        <p className="text-[10px] uppercase tracking-[0.18em] text-[#F5EBDD]/65">{k}</p>
                        <p className="text-lg text-[#F5EBDD] font-semibold mt-0.5">{String(v)}</p>
                      </div>
                    ))}
                  </div>
                )}
                {profile?.social_stats_updated_at && (
                  <p className="text-[10px] text-[#F5EBDD]/65 mt-2">
                    Last updated {formatDate(profile.social_stats_updated_at)}
                  </p>
                )}
              </div>
            </div>

            {/* RIGHT — First Published Video & Portfolio Projects */}
            <div className="space-y-5">
              <div>
                <h4 className="flex items-center gap-2 text-[11px] uppercase tracking-[0.28em] text-[#F3CD75] mb-3">
                  <Film size={13} /> First Published Project Video
                </h4>
                <div className="relative bg-[#180609] border border-[#D4A63D]/45 overflow-hidden p-2 sm:p-3">
                  {primaryVideoUrl ? (
                    <EmbeddedMediaPlayer
                      url={primaryVideoUrl}
                      title={primaryProject?.project_name || `${client.name} Project Video`}
                      poster={primaryThumbUrl}
                      compact
                    />
                  ) : primaryThumbUrl ? (
                    <div className="relative aspect-video">
                      <img
                        src={primaryThumbUrl}
                        alt={`${client.name} project thumbnail`}
                        className="w-full h-full object-cover"
                        loading="lazy"
                      />
                      <span className="absolute inset-0 flex items-center justify-center text-[#F5EBDD] text-xs uppercase tracking-widest bg-[#180609]/80">
                        Video pending upload
                      </span>
                    </div>
                  ) : (
                    <div className="aspect-video w-full flex flex-col items-center justify-center text-center p-6">
                      <Film size={28} className="text-[#F3CD75] mb-2" />
                      <p className="text-sm text-[#F5EBDD]/65">
                        First published project video will appear here once uploaded via Studio Admin.
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {projects.length > 0 && (
                <div>
                  <h4 className="flex items-center gap-2 text-[11px] uppercase tracking-[0.28em] text-[#F3CD75] mb-3">
                    <Briefcase size={13} /> Portfolio Work ({projects.length})
                  </h4>
                  <div className="space-y-2.5">
                    {projects.map((proj) => (
                      <div key={proj.id} className="border border-[#D4A63D]/30 bg-[#4A0D16]/50 p-4">
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-medium text-[#F5EBDD] text-sm">{proj.project_name}</p>
                          {proj.platform && (
                            <span className="text-[10px] uppercase tracking-widest text-[#F3CD75]">
                              {proj.platform}
                            </span>
                          )}
                        </div>
                        {proj.project_description && (
                          <p className="text-xs text-[#F5EBDD]/70 mt-1">{proj.project_description}</p>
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