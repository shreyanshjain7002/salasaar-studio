import { CONTAINERS, useStudio } from '@/state/studioState';

/** Says what the studio does and how to use the yard. Fades out while the crane is working. */
export function HomeHero() {
  const { active, isTransitioning, setActive } = useStudio();
  const hidden = active !== null || isTransitioning;

  return (
    <div
      className={`pointer-events-none fixed inset-x-0 bottom-0 z-30 bg-gradient-to-t from-[#180609] via-[#180609]/85 to-transparent pb-5 pt-24 transition-opacity duration-300 sm:pb-8 ${
        hidden ? 'invisible opacity-0' : 'opacity-100'
      }`}
    >
      <div className="flex flex-col gap-5 px-5 sm:px-8 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <h1 className="font-display text-3xl font-semibold leading-tight text-[#F5EBDD] sm:text-4xl lg:text-5xl">
            Creative &amp; digital growth studio
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#F5EBDD]/85 sm:text-base">
            Film, design, websites and automation for growing brands. Open a container to look inside.
          </p>
        </div>
        <div className="pointer-events-auto flex flex-shrink-0 gap-3">
          <button type="button" onClick={() => setActive('work')} className="btn-brand focus-ring flex-1 lg:flex-none">
            See our work
          </button>
          <button
            type="button"
            onClick={() => setActive('connect')}
            className="btn-brand-outline focus-ring flex-1 lg:flex-none"
          >
            Contact us
          </button>
        </div>
      </div>

      {/* Container labels are too small to read on phones, so give them tappable names */}
      <nav
        aria-label="Containers"
        className="pointer-events-auto no-scrollbar mt-4 flex gap-2 overflow-x-auto px-5 sm:px-8 lg:hidden"
      >
        {CONTAINERS.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setActive(c.id)}
            className="focus-ring flex h-11 flex-shrink-0 items-center gap-2.5 rounded-sm border border-[#D4A63D]/35 bg-[#2B070E] px-3.5 text-sm text-[#F5EBDD]"
          >
            <span className="h-4 w-1 rounded-sm" style={{ backgroundColor: c.color }} aria-hidden="true" />
            {c.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
