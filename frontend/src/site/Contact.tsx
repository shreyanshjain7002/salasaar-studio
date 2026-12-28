import { useMemo, useRef, useState } from 'react';
import { Facebook, Instagram, MessageCircle, Youtube } from 'lucide-react';
import { useContactDetails, useSocialLinks } from '@/lib/data';
import {
  CONNECT_TYPOGRAPHY,
  resolveConnectBlocks,
  resolveConnectContact,
} from '@/containers/connect/connectConfig';
import { Doors, doorsAt } from './Doors';
import { FILM_TALL, FILM_WIDE } from './film';
import { prefersReducedMotion, useEasedProgress } from './scroll';
import { useFilm } from './useFilm';

const ICONS = { instagram: Instagram, whatsapp: MessageCircle, facebook: Facebook, youtube: Youtube } as const;

/** Container 07. The opening film runs backwards: out of the container and back to the whole yard. */
export function Contact({ onEnquire }: { onEnquire: () => void }) {
  const contact = resolveConnectContact(useContactDetails());
  const { data: links } = useSocialLinks();
  const social = useMemo(
    () => resolveConnectBlocks(links, contact).filter((b) => b.url && !b.isContact),
    [links, contact],
  );
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [calm] = useState(prefersReducedMotion);
  const { seek, ready } = useFilm(canvas, FILM_WIDE, FILM_TALL);

  useEasedProgress(
    section,
    (p) => {
      stage.current?.style.setProperty('--open', doorsAt(p, 0.35));
      const out = Math.min(1, Math.max(0, (p - 0.2) / 0.75));
      seek(0.56 - 0.54 * out);
      stage.current?.style.setProperty('--words', String(Math.min(1, Math.max(0, (p - 0.55) / 0.3))));
    },
    { enabled: !calm },
  );

  return (
    <section ref={section} id="contact" className="contact" data-land="2.4">
      <div ref={stage} className="gate__stage contact__stage">
        <picture>
          <source media="(max-aspect-ratio: 4/5)" srcSet="/film/closing-tall.webp" />
          <img className="hero__shot" src="/film/closing-wide.webp" alt="" loading="lazy" decoding="async" />
        </picture>
        {!calm && <canvas ref={canvas} className="hero__shot" style={{ opacity: ready ? 1 : 0 }} aria-hidden="true" />}
        <div className="contact__shade" />
        <div className="contact__copy">
          <h3>{CONNECT_TYPOGRAPHY.bottomHeadline}</h3>
          <p className="contact__sub">{CONNECT_TYPOGRAPHY.bottomSubtext}</p>
          <div className="contact__actions">
            <button type="button" className="btn btn--gold btn--large" onClick={onEnquire}>
              Start a project
            </button>
            <address>
              <strong>{contact.contact_name}</strong>
              <a href={`tel:${contact.phone.replace(/[^+\d]/g, '')}`}>{contact.phone}</a>
              <a href={`mailto:${contact.email}`}>{contact.email}</a>
            </address>
          </div>
          <nav className="contact__social" aria-label="Social">
            {social.map((s) => {
              const Icon = ICONS[s.id as keyof typeof ICONS];
              return (
                <a key={s.id} href={s.url!} target="_blank" rel="noopener noreferrer" className="corrugated">
                  {Icon && <Icon size={22} aria-hidden="true" />}
                  {s.label}
                </a>
              );
            })}
          </nav>
        </div>
        <Doors id="contact" />
      </div>
    </section>
  );
}
