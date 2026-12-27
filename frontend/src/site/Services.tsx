import {
  SERVICE_DISPLAY_ASSETS,
  getServiceRowDescription,
} from '@/containers/services/serviceConfig';
import { STATIC_SERVICES, STATIC_SERVICE_CATEGORIES } from '@/containers/services/staticServices';

const LOOK = [
  { color: '#A3121D', alt: 'Open crimson container with a film camera, softbox and clapperboard inside' },
  { color: '#1D3F86', alt: 'Open blue container with a large website window and cursor inside' },
  { color: '#0F5F4C', alt: 'Open green container with a robot arm packing boxes on a conveyor' },
  { color: '#4A2A7A', alt: 'Open violet container with a golden chess king facing pawns' },
  { color: '#B0410F', alt: 'Open orange container with rising steps and a flag at the top' },
];

/** Five full-screen containers. Each one slides over the last as you scroll. */
export function Services() {
  return (
    <section id="services" className="services" aria-label="Services">
      {STATIC_SERVICE_CATEGORIES.map((category, i) => (
        <article key={category.id} className="service" style={{ backgroundColor: LOOK[i].color }}>
          <div className="service__text">
            <h2>{category.name}</h2>
            <p>{SERVICE_DISPLAY_ASSETS[i].categoryDescription}</p>
            <div className="service__list">
              {STATIC_SERVICES.filter((s) => s.category_id === category.id).map((s) => (
                <details key={s.id} name={category.id}>
                  <summary>{s.name}</summary>
                  <p>{getServiceRowDescription(s.name, s.description)}</p>
                </details>
              ))}
            </div>
          </div>
          <img
            className="service__shot"
            src={`/film/service-${i + 1}.webp`}
            alt={LOOK[i].alt}
            width="1300"
            height="1040"
            loading="lazy"
            decoding="async"
          />
        </article>
      ))}
    </section>
  );
}
