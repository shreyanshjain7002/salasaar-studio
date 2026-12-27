import { ArrowRight } from 'lucide-react';
import type { ServiceCategory } from './staticServices';
import { getServiceDisplayAsset } from './serviceConfig';

/** Phone layout of the exhibition: every category visible by scrolling, no 3D. */
export function ServicesList({
  categories,
  onSelect,
}: {
  categories: ServiceCategory[];
  onSelect: (id: string) => void;
}) {
  return (
    <ul className="no-scrollbar h-full space-y-4 overflow-y-auto px-4 py-5">
      {categories.map((category, i) => {
        const asset = getServiceDisplayAsset(i);
        return (
          <li key={category.id}>
            <button
              type="button"
              onClick={() => onSelect(category.id)}
              className="focus-ring flex w-full items-stretch overflow-hidden rounded-sm border border-[#D4A63D]/45 bg-[#2B070E] text-left"
            >
              <img src={asset.imagePath} alt="" loading="lazy" className="w-28 flex-shrink-0 object-cover" />
              <span className="flex flex-1 flex-col justify-center gap-1.5 p-4">
                <span className="font-display text-2xl leading-tight text-[#F3CD75]">{category.name}</span>
                <span className="line-clamp-3 text-sm leading-relaxed text-[#F5EBDD]/85">
                  {asset.categoryDescription}
                </span>
                <span className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-[#F5EBDD]">
                  View services <ArrowRight size={15} aria-hidden="true" />
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
