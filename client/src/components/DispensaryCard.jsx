import { Star, Clock, Truck, Leaf } from "lucide-react";
import { DISP_COLORS } from "../lib/constants";
import { formatZAR } from "../lib/formatters";
import { LeafIcon } from "./BrandLogo";

export const DispensaryCard = ({ d, onClick }) => {
  const fallbackColor = DISP_COLORS[d.id] || "#1A7A2E";
  return (
    <button onClick={onClick} className="tap group text-left rounded-2xl overflow-hidden bg-white border border-gray-100 shadow-[0_1px_2px_rgba(0,0,0,0.04)] hover:shadow-md transition-shadow">
      <div className="h-28 sm:h-32 relative overflow-hidden" style={{ background: d.bannerUrl ? undefined : fallbackColor }}>
        {d.bannerUrl
          ? <img src={d.bannerUrl} alt="" loading="lazy" className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300" />
          : <div className="absolute inset-0 opacity-20"><LeafIcon className="absolute text-white w-16 h-16 top-2 right-2 rotate-12" /><LeafIcon className="absolute text-white w-10 h-10 bottom-2 left-4 -rotate-45" /></div>}
        {d.openNow && <div className="absolute top-2 left-2 flex items-center gap-1 bg-white/95 text-green-700 text-[11px] font-bold px-2 py-0.5 rounded-full shadow-sm"><span className="w-1.5 h-1.5 rounded-full bg-green-500" />Open</div>}
        {!d.isApproved && <div className="absolute top-2 right-2 bg-yellow-500 text-white text-[11px] px-2 py-0.5 rounded-full font-semibold">Pending</div>}
        {d.featured && d.isApproved && <div className="absolute top-2 right-2 bg-amber-400 text-amber-900 text-[11px] font-bold px-2 py-0.5 rounded-full flex items-center gap-0.5"><Star className="w-3 h-3 fill-current" />Featured</div>}
      </div>
      <div className="flex items-center gap-3 p-3">
        <div className="w-11 h-11 rounded-xl border border-gray-100 flex-shrink-0 overflow-hidden" style={{ background: d.profileUrl ? undefined : fallbackColor }}>
          {d.profileUrl ? <img src={d.profileUrl} alt="" className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center"><Leaf className="w-5 h-5 text-white/80" /></div>}
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold text-gray-900 leading-tight truncate text-[15px]">{d.name}</h3>
          {d.tagline && <p className="text-xs text-gray-500 truncate mt-0.5">{d.tagline}</p>}
          <div className="flex items-center gap-2 text-xs text-gray-500 mt-1">
            <span className="flex items-center gap-0.5 font-semibold text-gray-800"><Star className="w-3 h-3 fill-amber-400 text-amber-400" />{d.rating}</span>
            {d.deliveryTime && <span className="flex items-center gap-0.5"><Clock className="w-3 h-3" />{d.deliveryTime}</span>}
            <span className="flex items-center gap-0.5"><Truck className="w-3 h-3" />{formatZAR(d.deliveryFee)}</span>
          </div>
        </div>
      </div>
    </button>
  );
};

export default DispensaryCard;
