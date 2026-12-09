import { Leaf, Plus } from "lucide-react";
import { CATEGORY_LABELS } from "../lib/constants";
import { formatZAR } from "../lib/formatters";

const STRAIN_STYLES = { SATIVA: "text-amber-700 bg-amber-50", INDICA: "text-indigo-700 bg-indigo-50", HYBRID: "text-emerald-700 bg-emerald-50", CBD: "text-sky-700 bg-sky-50" };

/** Menu row in the style of delivery apps: details on the left, photo with an add button on the right. */
export const ProductCard = ({ p, onAdd, onClick }) => (
  <div className="tap flex items-start gap-3 p-4 cursor-pointer hover:bg-gray-50/70 transition-colors" onClick={onClick}>
    <div className="flex-1 min-w-0">
      <h4 className="font-semibold text-gray-900 text-[15px] leading-snug">{p.name}</h4>
      <p className="text-[15px] font-medium text-gray-900 mt-1">{formatZAR(p.price)}{p.unit && <span className="text-gray-500 font-normal text-sm"> · {p.unit}</span>}</p>
      {p.description && <p className="text-sm text-gray-500 mt-1 line-clamp-2 leading-snug">{p.description}</p>}
      <div className="flex flex-wrap items-center gap-1.5 mt-2">
        {p.strainType && <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${STRAIN_STYLES[p.strainType] || "bg-gray-100 text-gray-700"}`}>{p.strainType.charAt(0) + p.strainType.slice(1).toLowerCase()}</span>}
        <span className="text-xs text-gray-500">
          {CATEGORY_LABELS[p.category] || "Product"}
          {p.thcPercent != null && <> · THC {p.thcPercent}%</>}
          {p.cbdPercent != null && p.cbdPercent > 1 && <> · CBD {p.cbdPercent}%</>}
        </span>
      </div>
    </div>
    <div className="relative w-28 h-28 flex-shrink-0">
      <div className="w-full h-full rounded-2xl overflow-hidden bg-gray-100">
        {p.imageUrl
          ? <img src={p.imageUrl} alt={p.name} loading="lazy" className="w-full h-full object-cover" />
          : <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-gray-50 to-gray-100"><Leaf className="w-9 h-9 text-gray-300" /></div>}
      </div>
      <button
        onClick={(e) => { e.stopPropagation(); onAdd(p); }}
        aria-label={`Add ${p.name} to cart`}
        className="tap absolute -bottom-2 -right-2 w-10 h-10 rounded-full bg-white text-gray-900 shadow-lg border border-gray-100 flex items-center justify-center hover:bg-gray-50"
      >
        <Plus className="w-5 h-5" strokeWidth={2.5} />
      </button>
    </div>
  </div>
);

export default ProductCard;
