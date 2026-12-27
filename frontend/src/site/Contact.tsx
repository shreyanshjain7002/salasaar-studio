import { useMemo } from 'react';
import { useContactDetails, useSocialLinks } from '@/lib/data';
import {
  CONNECT_TYPOGRAPHY,
  resolveConnectBlocks,
  resolveConnectContact,
} from '@/containers/connect/connectConfig';

export function Contact({ onEnquire }: { onEnquire: () => void }) {
  const contact = resolveConnectContact(useContactDetails());
  const { data: links } = useSocialLinks();
  const social = useMemo(
    () => resolveConnectBlocks(links, contact).filter((b) => b.url && !b.isContact),
    [links, contact],
  );

  return (
    <section id="contact" className="contact">
      <picture>
        <source media="(max-aspect-ratio: 4/5)" srcSet="/film/closing-tall.webp" />
        <img src="/film/closing-wide.webp" alt="" loading="lazy" decoding="async" />
      </picture>
      <div className="contact__copy">
        <h2 className="rise">{CONNECT_TYPOGRAPHY.bottomHeadline}</h2>
        <button type="button" className="btn btn--gold btn--large" onClick={onEnquire}>
          Start a project
        </button>
        <p className="contact__direct">
          <a href={`tel:${contact.phone.replace(/[^+\d]/g, '')}`}>{contact.phone}</a>
          <a href={`mailto:${contact.email}`}>{contact.email}</a>
        </p>
      </div>
      <footer>
        <span>SALASAR Studio</span>
        <nav aria-label="Social">
          {social.map((s) => (
            <a key={s.id} href={s.url!} target="_blank" rel="noopener noreferrer">
              {s.label}
            </a>
          ))}
        </nav>
      </footer>
    </section>
  );
}
