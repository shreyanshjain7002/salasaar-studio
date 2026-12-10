import { useEffect, useState } from 'react';
import { Phone, Mail, Instagram, Youtube, Facebook, MessageCircle } from 'lucide-react';
import { useSocialLinks, useContactDetails } from '@/lib/data';
import { useStudio } from '@/state/studioState';
import { OverlayShell } from '@/components/OverlayShell';
import { ConnectScene } from '@/containers/ConnectContainer';

const icons: Record<string, typeof Instagram> = {
  instagram: Instagram,
  whatsapp: MessageCircle,
  facebook: Facebook,
  youtube: Youtube,
};

/**
 * Container 07 — Connect With Us
 * Light Warm Ivory environment with subtle animated wave, 4 falling/bouncing 3D social blocks,
 * and a separate telephone-inspired direct contact block (no inquiry form).
 */
export function ConnectModal() {
  const { revealed, setActive } = useStudio();
  const { data: links } = useSocialLinks();
  const contact = useContactDetails();
  const [dropped, setDropped] = useState(false);

  const open = revealed === 'connect';

  useEffect(() => {
    if (open) {
      setDropped(false);
      const t = window.setTimeout(() => setDropped(true), 280);
      return () => window.clearTimeout(t);
    }
  }, [open]);

  return (
    <OverlayShell
      open={open}
      onClose={() => setActive(null)}
      title="Connect With Us"
      eyebrow="07 / CONNECT WITH US"
      wide
    >
      <div className="relative overflow-hidden bg-ivory border border-champagne/30">
        {/* Subtle animated wave in background */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1200 180"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-32 w-[106%] -left-[3%] opacity-45 animate-wave-slow"
        >
          <path
            d="M0,96 C240,148 480,36 720,92 C960,148 1080,60 1200,88 L1200,180 L0,180 Z"
            fill="#E9E1D2"
          />
        </svg>

        <div className="relative z-10">
          {/* 3D pastel cushion with 4 falling social blocks */}
          <div className="h-[280px] sm:h-[360px] relative">
            <ConnectScene dropped={dropped} />
            {!dropped && (
              <p className="absolute bottom-2 inset-x-0 text-center text-[10px] uppercase tracking-[0.28em] text-charcoalMuted">
                Preparing social blocks…
              </p>
            )}
          </div>

          {/* Accessible fallback links (never fabricated URLs) */}
          <div className="flex flex-wrap justify-center gap-3 px-6 pb-4">
            {links.map((l) => {
              const Icon = icons[l.platform] ?? Instagram;
              return (
                <a
                  key={l.platform}
                  href={l.url ?? '#'}
                  target={l.url ? '_blank' : undefined}
                  rel={l.url ? 'noopener noreferrer' : undefined}
                  aria-disabled={!l.url}
                  onClick={(e) => {
                    if (!l.url) e.preventDefault();
                  }}
                  className={`inline-flex items-center gap-2 px-4 py-2 text-xs uppercase tracking-[0.18em] border transition-colors ${
                    l.url
                      ? 'border-champagne/50 bg-pearl text-charcoal hover:bg-champagne hover:text-pearl'
                      : 'border-champagne/20 bg-pearl/50 text-charcoalMuted cursor-not-allowed'
                  }`}
                >
                  <Icon size={14} /> {l.label}
                  {!l.url && <span className="text-[9px] text-charcoalMuted">(URL pending)</span>}
                </a>
              );
            })}
          </div>

          {/* Separate telephone-inspired contact block — NO inquiry form */}
          <div className="mx-4 sm:mx-8 my-6 border border-champagne/40 bg-pearl/95 p-6 sm:p-8 shadow-sm">
            <div className="flex flex-col sm:flex-row items-center gap-6">
              <div className="w-16 h-16 rounded-full bg-softbutter border border-champagne/60 flex items-center justify-center flex-shrink-0 shadow-sm">
                <Phone size={24} className="text-champagneDeep" />
              </div>
              <div className="text-center sm:text-left flex-1">
                <p className="text-[10px] uppercase tracking-[0.3em] text-champagneDeep">
                  Direct Telephone &amp; Email
                </p>
                <p className="font-display text-2xl sm:text-3xl text-charcoal mt-1">
                  {contact.contact_name || 'Hardik Sharda'}
                </p>
                <div className="mt-3 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-6 text-sm">
                  <span className="text-charcoal flex items-center justify-center sm:justify-start gap-2">
                    <Phone size={13} className="text-champagneDeep" />
                    {contact.phone ? (
                      contact.phone
                    ) : (
                      <span className="text-charcoalMuted italic">Phone number pending (add in Studio Admin)</span>
                    )}
                  </span>
                  <span className="text-charcoal flex items-center justify-center sm:justify-start gap-2">
                    <Mail size={13} className="text-champagneDeep" />
                    {contact.email ? (
                      contact.email
                    ) : (
                      <span className="text-charcoalMuted italic">Email pending (add in Studio Admin)</span>
                    )}
                  </span>
                </div>
              </div>
              <div className="flex flex-col gap-2.5 w-full sm:w-auto">
                <a
                  href={contact.phone ? `tel:${contact.phone.replace(/\s+/g, '')}` : undefined}
                  onClick={(e) => !contact.phone && e.preventDefault()}
                  className={`btn-gold justify-center ${!contact.phone ? 'opacity-45 cursor-not-allowed' : ''}`}
                  aria-disabled={!contact.phone}
                >
                  <Phone size={14} /> Call Now
                </a>
                <a
                  href={contact.email ? `mailto:${contact.email}` : undefined}
                  onClick={(e) => !contact.email && e.preventDefault()}
                  className={`btn-ghost justify-center ${!contact.email ? 'opacity-45 cursor-not-allowed' : ''}`}
                  aria-disabled={!contact.email}
                >
                  <Mail size={14} /> Email Us
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </OverlayShell>
  );
}
