import { FOUNDER_PORTRAIT_PATH, OUR_STORY_CONTENT, STUDIO_MAIN_CONTENT } from '@/containers/studio/studioContent';

const { founder, beginning, purpose, vision } = OUR_STORY_CONTENT;
const PILLARS = ['Creativity', 'Technology', 'Strategy'];

/** Container 01. The full studio story, in five parts. */
export function Studio() {
  return (
    <section id="studio" className="studio">
      <h2 className="sr-only">The Studio</h2>
      <div className="studio__about">
        <p className="studio__lead rise">{STUDIO_MAIN_CONTENT.description}</p>
        <div className="studio__goal">
          <p>{STUDIO_MAIN_CONTENT.statement}</p>
          <ul>
            {STUDIO_MAIN_CONTENT.features.map((f) => (
              <li key={f} className="corrugated">
                {f}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="founder">
        <figure className="founder__photo">
          <img className="arch" src={FOUNDER_PORTRAIT_PATH} alt="Hardik Sharda" width="680" height="1024" loading="lazy" />
        </figure>
        <div className="founder__text">
          <h3 className="rise">{founder.name}</h3>
          <p className="founder__role">Founder, CEO and Creative Director</p>
          {founder.paragraphs.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </div>
      </div>

      <div className="beginning corrugated">
        <h3>The beginning of our journey</h3>
        <p className="beginning__date rise">
          <time dateTime="2026-07-17">17 July 2026</time>
        </p>
        <div className="beginning__text">
          <p>{beginning.dateSubtitle}</p>
          <p>{beginning.statement}</p>
        </div>
      </div>

      <div className="purpose">
        <h3>Why SALASAR Studio was created</h3>
        <dl>
          {PILLARS.map((name, i) => (
            <div key={name}>
              <dt className="rise">{name}</dt>
              <dd>{purpose.paragraphs[i]}</dd>
            </div>
          ))}
        </dl>
      </div>

      <blockquote className="vision corrugated">
        <p className="rise">Our vision is {vision.headline.charAt(0).toLowerCase() + vision.headline.slice(1)}</p>
        <p className="vision__more">{vision.supporting}</p>
      </blockquote>
    </section>
  );
}
