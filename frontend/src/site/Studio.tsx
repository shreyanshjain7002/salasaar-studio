import { FOUNDER_PORTRAIT_PATH, OUR_STORY_CONTENT, STUDIO_MAIN_CONTENT } from '@/containers/studio/studioContent';

const { founder, purpose, vision } = OUR_STORY_CONTENT;

export function Studio() {
  return (
    <section id="studio" className="studio">
      <p className="studio__lead rise">{STUDIO_MAIN_CONTENT.description}</p>

      <div className="founder">
        <figure className="founder__photo">
          <img className="arch" src={FOUNDER_PORTRAIT_PATH} alt="Hardik Sharda" width="680" height="1024" loading="lazy" />
        </figure>
        <div className="founder__text">
          <h2 className="rise">{founder.name}</h2>
          <p className="founder__role">Founder, CEO and Creative Director</p>
          <p>{founder.paragraphs[0]}</p>
          <p>
            SALASAR Studio was established on <strong>17 July 2026</strong>. {purpose.paragraphs[1]}
          </p>
        </div>
      </div>

      <blockquote className="vision corrugated">
        <p className="rise">Our vision is {vision.headline.charAt(0).toLowerCase() + vision.headline.slice(1)}</p>
      </blockquote>
    </section>
  );
}
