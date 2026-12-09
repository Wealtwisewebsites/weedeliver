import { Leaf, Plus } from "lucide-react";
import { CATEGORY_LABELS } from "../lib/constants";
import { formatZAR } from "../lib/formatters";

const STRAIN_STYLES = { SATIVA: "text-amber-700 bg-amber-50", INDICA: "text-indigo-700 bg-indigo-50", HYBRID: "text-emerald-700 bg-emerald-50" };

export const ProductCard = ({ p, onAdd, onClick }) => (
  <div className="tap group bg-white rounded-2xl overflow-hidden border border-gray-100 shadow-[0_1px_2px_rgba(0,0,0,0.04)] hover:shadow-md transition-shadow cursor-pointer" onClick={onClick}>
    <div className="aspect-[4/3] relative overflow-hidden bg-gray-100">
      {p.imageUrl
        ? <img src={p.imageUrl} alt={p.name} loading="lazy" className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300" />
        : <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-gray-50 to-gray-100"><Leaf className="w-10 h-10 text-gray-300" /></div>}
      {p.strainType && <span className={`absolute top-2 left-2 text-[10px] font-bold tracking-wide px-2 py-0.5 rounded-full ${STRAIN_STYLES[p.strainType] || "bg-white text-gray-700"}`}>{p.strainType}</span>}
      <button
        onClick={(e) => { e.stopPropagation(); onAdd(p); }}
        aria-label={`Add ${p.name} to cart`}
        className="tap absolute bottom-2 right-2 w-9 h-9 rounded-full bg-white text-gray-900 shadow-md flex items-center justify-center hover:bg-gray-50"
      >
        <Plus className="w-5 h-5" strokeWidth={2.5} />
      </button>
    </div>
    <div className="p-3">
      <h4 className="font-semibold text-gray-900 text-sm leading-snug truncate">{p.name}</h4>
      <p className="text-xs text-gray-500 mt-0.5 truncate">
        {CATEGORY_LABELS[p.category] || "Product"}
        {p.thcPercent != null && <> · THC {p.thcPercent}%</>}
        {p.cbdPercent != null && p.cbdPercent > 1 && <> · CBD {p.cbdPercent}%</>}
      </p>
      <p className="text-sm font-bold text-gray-900 mt-1.5">{formatZAR(p.price)}</p>
    </div>
  </div>
);

export default ProductCard;
