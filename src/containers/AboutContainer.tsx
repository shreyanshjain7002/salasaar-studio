import { Camera, Building2, Globe, CalendarDays, Sparkles, Compass, Target, Layers, TrendingUp } from 'lucide-react';
import { OverlayShell } from '@/components/OverlayShell';
import { useStudioProfile } from '@/lib/data';
import { useStudio } from '@/state/studioState';

/**
 * Container 03 — About Us
 * Editorial warm-ivory interior with the 7 required brand narrative sections
 * and verified studio identity details (no invented metrics or team members).
 */
export function AboutContainer() {
  const { revealed, setActive } = useStudio();
  const { data: profileRows } = useStudioProfile();

  const open = revealed === 'about';
  const p = profileRows[0];

  const blocks = [
    {
      num: '01',
      title: 'About SALASAR STUDIO',
      body:
        p?.about_content ||
        'SALASAAR STUDIO is a creative and digital growth agency built to help ambitious businesses establish a cohesive, unmistakable digital presence.',
      bg: 'bg-pearl/90',
    },
    {
      num: '02',
      title: 'Our Story',
      body:
        p?.story ||
        'Founded with a focus on bridging high-craft visual storytelling with practical business systems, SALASAAR STUDIO brings cinematography, web engineering, automation, and strategic consulting under one roof.',
      bg: 'bg-champagnecream/45',
    },
    {
      num: '03',
      title: 'Our Vision',
      body:
        p?.vision ||
        'To become the trusted creative and digital growth partner for modern businesses looking to scale with clarity and distinction.',
      bg: 'bg-powderblue/40',
    },
    {
      num: '04',
      title: 'Our Mission',
      body:
        p?.mission ||
        'Deliver thoughtful creative production, custom digital solutions, and structured growth systems tailored to each client’s real business goals.',
      bg: 'bg-sagemint/40',
    },
    {
      num: '05',
      title: 'What Makes Our Approach Different',
      body:
        p?.approach_difference ||
        'Rather than treating design, content, technology, and business consulting as separate silos, we align every deliverable to measurable commercial growth.',
      bg: 'bg-dustypeach/40',
    },
    {
      num: '06',
      title: 'Our Creative Philosophy',
      body:
        p?.philosophy ||
        'Combining creativity, innovation and business intelligence.',
      bg: 'bg-lavender/40',
    },
    {
      num: '07',
      title: 'Our Commitment to Business Growth',
      body:
        p?.growth_commitment ||
        'Every partnership is structured around continuous refinement — reviewing real performance, sharpening positioning, and helping brands grow sustainably.',
      bg: 'bg-softbutter/50',
    },
  ];

  const facts = [
    { icon: Sparkles, label: 'Experience', value: p?.experience || '5+ Years Experience' },
    { icon: CalendarDays, label: 'Established', value: p?.established || '17 July 2026' },
    { icon: Globe, label: 'Our Reach', value: p?.reach || 'PAN-India' },
  ];

  return (
    <OverlayShell
      open={open}
      onClose={() => setActive(null)}
      title="About Us"
      eyebrow="03 / ABOUT US"
      wide
    >
      <div className="space-y-8">
        {/* Founder & verified studio identity card */}
        <div className="border border-champagne/35 bg-pearl p-6 grid grid-cols-1 md:grid-cols-[auto_1fr] gap-6 items-center">
          <div className="mx-auto md:mx-0 w-36 h-44 flex-shrink-0 relative overflow-hidden border border-champagne/45 bg-champagnecream/50">
            {p?.founder_photo_url ? (
              <img
                src={p.founder_photo_url}
                alt={`${p.founder_name}, founder of SALASAR STUDIO`}
                className="w-full h-full object-cover"
                loading="lazy"
              />
            ) : (
              <div
                className="w-full h-full flex flex-col items-center justify-center text-center p-3"
                data-founder-placeholder
              >
                <Camera size={24} className="text-champagneDeep mb-2" />
                <p className="text-[10px] uppercase tracking-[0.22em] text-charcoal/70">Founder Photo</p>
                <p className="text-[10px] text-charcoalMuted mt-1">Upload via Admin</p>
              </div>
            )}
          </div>

          <div className="text-center md:text-left">
            <p className="text-[10px] uppercase tracking-[0.3em] text-champagneDeep flex items-center justify-center md:justify-start gap-1.5">
              <Building2 size={13} /> Founder · {p?.studio_name || 'SALASAAR STUDIO'}
            </p>
            <h3 className="font-display text-3xl text-charcoal mt-1">{p?.founder_name || 'Hardik Sharda'}</h3>
            <p className="text-sm text-charcoal/80 mt-2 max-w-2xl leading-relaxed">
              {p?.intro ||
                'We combine creativity, strategy and digital innovation to help businesses build their digital presence, connect with audiences and grow.'}
            </p>
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
              {facts.map((f) => (
                <div key={f.label} className="border border-champagne/30 bg-ivory px-4 py-3">
                  <p className="flex items-center justify-center md:justify-start gap-1.5 text-[10px] uppercase tracking-[0.22em] text-champagneDeep">
                    <f.icon size={12} /> {f.label}
                  </p>
                  <p className="text-sm font-medium text-charcoal mt-1">{f.value}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* 7 Editorial Narrative Sections */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {blocks.map((b, i) => (
            <article
              key={b.num}
              className={`${b.bg} border border-champagne/30 p-6 ${i === 0 ? 'md:col-span-2' : ''}`}
            >
              <div className="flex items-center gap-2.5 text-[10px] uppercase tracking-[0.28em] text-champagneDeep mb-2">
                {i === 2 && <Compass size={13} />}
                {i === 3 && <Target size={13} />}
                {i === 4 && <Layers size={13} />}
                {i === 6 && <TrendingUp size={13} />}
                <span>Section {b.num}</span>
              </div>
              <h4 className="font-display text-2xl text-charcoal">{b.title}</h4>
              <p className="text-sm text-charcoal/85 mt-2.5 leading-relaxed">{b.body}</p>
            </article>
          ))}
        </div>
      </div>
    </OverlayShell>
  );
}
