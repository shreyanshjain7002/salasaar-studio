import { OverlayShell } from '@/components/OverlayShell';
import { PROCESS_ISLANDS } from '@/containers/process/processContent';
import { useStudio } from '@/state/studioState';

export function ProcessStageOverlay() {
  const { overlay, openProcessStage } = useStudio();
  const stages = PROCESS_ISLANDS;

  const open = overlay.processStageId !== null;
  const stage = stages.find((s) => s.id === overlay.processStageId) ?? null;
  const number = stage?.stageNumber ?? 0;
  const total = stages.length || 5;

  return (
    <OverlayShell
      open={open}
      onClose={() => openProcessStage(null)}
      title={stage?.title ?? ''}
      eyebrow={`Zone ${String(number).padStart(2, '0')} of ${String(total).padStart(2, '0')}`}
    >
      <div className="flex items-center gap-2 mb-8" aria-label={`Stage ${number} of ${total}`}>
        {stages.map((s) => (
          <button
            key={s.id}
            onClick={() => openProcessStage(s.id)}
            className="flex-1 text-left focus:outline-none"
          >
            <div
              className={`h-1.5 transition-colors duration-300 ${
                s.stageNumber < number
                  ? 'bg-champagne/65'
                  : s.stageNumber === number
                    ? 'bg-champagne'
                    : 'bg-champagnecream'
              }`}
            />
            <p
              className={`text-[10px] mt-1.5 tracking-widest ${
                s.stageNumber === number ? 'text-champagneDeep font-semibold' : 'text-charcoalMuted'
              }`}
            >
              {String(s.stageNumber).padStart(2, '0')} · {s.title}
            </p>
          </button>
        ))}
      </div>

      {stage && (
        <div className="space-y-6">
          <p className="text-lg text-charcoal leading-relaxed">{stage.description}</p>
          {stage.imagePath && (
            <div className="aspect-video overflow-hidden border border-champagne/30 bg-ivory">
              <img
                src={stage.imagePath}
                alt={`${stage.title} visual`}
                className="w-full h-full object-contain"
                loading="lazy"
              />
            </div>
          )}
          <div className="border border-champagne/30 bg-champagnecream/45 p-6">
            <p className="text-[11px] uppercase tracking-[0.28em] text-champagneDeep mb-2">
              What happens at this stage
            </p>
            <p className="text-sm text-charcoal/80 leading-relaxed">
              During {stage.title}, SALASAR STUDIO aligns creative direction, technical delivery, and business intelligence to move your brand toward measurable outcomes.
            </p>
          </div>
        </div>
      )}
    </OverlayShell>
  );
}
