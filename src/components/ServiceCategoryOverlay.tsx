import { useMemo } from 'react';
import { OverlayShell } from '@/components/OverlayShell';
import { useServiceCategories, useServices, type Service } from '@/lib/data';
import { useStudio } from '@/state/studioState';

export function ServiceCategoryOverlay() {
  const { overlay, openServiceCategory } = useStudio();
  const { data: categories } = useServiceCategories();
  const { data: services } = useServices();

  const open = overlay.serviceCategoryId !== null;
  const category = categories.find((c) => c.id === overlay.serviceCategoryId) ?? null;
  const list = useMemo(
    () => services.filter((s: Service) => s.category_id === overlay.serviceCategoryId),
    [services, overlay.serviceCategoryId],
  );

  return (
    <OverlayShell
      open={open}
      onClose={() => openServiceCategory(null)}
      title={category?.name ?? ''}
      eyebrow="Service Category"
      wide
    >
      <p className="text-sm text-charcoal/80 mb-6">
        {list.length} services in this category. Each is delivered end-to-end by SALASAAR STUDIO.
      </p>
      <ol className="space-y-4">
        {list.map((s, i) => (
          <li
            key={s.id}
            className="group border border-champagne/30 bg-pearl p-5 transition-colors duration-300 hover:border-champagne hover:bg-champagnecream/45"
          >
            <div className="flex items-start gap-4">
              <span className="font-display text-2xl text-champagne group-hover:text-champagneDeep transition-colors leading-none">
                {String(i + 1).padStart(2, '0')}
              </span>
              <div>
                <h3 className="text-charcoal font-medium tracking-wide">{s.name}</h3>
                <p className="text-sm text-charcoal/75 mt-1 leading-relaxed">
                  {s.description || 'Editable service description in Studio Admin.'}
                </p>
              </div>
            </div>
          </li>
        ))}
      </ol>
    </OverlayShell>
  );
}
