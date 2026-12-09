import { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Star, Clock, MapPin, Truck, Leaf, Eye, Heart, Phone, Shield, Search } from "lucide-react";
import { CATEGORY_LABELS, DISP_COLORS } from "../lib/constants";
import { formatZAR, timeAgo } from "../lib/formatters";
import { api } from "../lib/api";
import { LeafIcon } from "../components/BrandLogo";
import { ProductCard } from "../components/ProductCard";
import { useCart } from "../context/CartContext";

export default function DispensaryPage() {
  const nav = useNavigate();
  const { slug } = useParams();
  const { addToCart } = useCart();
  const [d, setD] = useState(null);
  const [dispProducts, setDispProducts] = useState([]);
  const [cat, setCat] = useState("ALL");
  const [search, setSearch] = useState("");
  const [showAbout, setShowAbout] = useState(false);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api("GET", `/dispensaries/${slug}`).then(res => {
      if (res.ok && res.data) {
        setD(res.data);
        setDispProducts(res.data.products || []);
        setReviews(res.data.reviews || []);
      }
      setLoading(false);
    });
  }, [slug]);

  if (loading) return <div className="p-8 text-center text-gray-500">Loading...</div>;
  if (!d) return <div className="p-8 text-center text-gray-500">Not found</div>;

  const cats = ["ALL", ...new Set(dispProducts.map(p => p.category))];
  const filtered = dispProducts.filter(p => (cat === "ALL" || p.category === cat) && p.name.toLowerCase().includes(search.toLowerCase()));
  const fallbackColor = DISP_COLORS[d.id] || "#1A7A2E";

  return (
    <div className="bg-gray-50 min-h-screen">
      {/* Cover banner */}
      <div className="relative h-40 sm:h-56 overflow-hidden" style={{ background: d.bannerUrl ? undefined : fallbackColor }}>
        {d.bannerUrl ? <img src={d.bannerUrl} alt="" className="absolute inset-0 w-full h-full object-cover" /> : <div className="absolute inset-0 opacity-15"><LeafIcon className="absolute text-white w-24 h-24 top-4 right-8 rotate-12" /><LeafIcon className="absolute text-white w-16 h-16 bottom-10 left-12 -rotate-30" /><LeafIcon className="absolute text-white w-10 h-10 top-8 left-1/3 rotate-45" /></div>}
        <div className="absolute inset-0 bg-gradient-to-b from-black/25 to-transparent" />
        <button onClick={() => nav("/")} aria-label="Back" className="tap absolute top-3 left-3 w-11 h-11 flex items-center justify-center bg-white text-gray-900 rounded-full shadow-md z-10"><ArrowLeft className="w-5 h-5" /></button>
      </div>

      {/* Store details card */}
      <div className="max-w-4xl mx-auto px-3 sm:px-4 -mt-10 relative z-10">
        <div className="bg-white rounded-3xl shadow-[0_4px_24px_rgba(0,0,0,0.08)] p-4 sm:p-5">
          <div className="flex items-start gap-3 sm:gap-4">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border border-gray-100 flex-shrink-0 overflow-hidden -mt-10 shadow-md" style={{ background: d.profileUrl ? undefined : fallbackColor }}>
              {d.profileUrl ? <img src={d.profileUrl} alt="" className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center"><Leaf className="w-8 h-8 text-white/80" /></div>}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-900 tracking-tight leading-tight truncate">{d.name}</h1>
                {d.openNow && <span className="flex-shrink-0 flex items-center gap-1 bg-green-50 text-green-700 text-xs font-bold px-2 py-1 rounded-full"><span className="w-1.5 h-1.5 rounded-full bg-green-500" />Open</span>}
              </div>
              {d.tagline && <p className="text-sm text-gray-500 mt-0.5 truncate">{d.tagline}</p>}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-4 text-sm text-gray-700">
            <span className="flex items-center gap-1 font-semibold text-gray-900"><Star className="w-4 h-4 fill-amber-400 text-amber-400" />{d.rating}</span>
            {d.deliveryTime && <span className="flex items-center gap-1"><Clock className="w-4 h-4 text-gray-400" />{d.deliveryTime}</span>}
            <span className="flex items-center gap-1"><Truck className="w-4 h-4 text-gray-400" />{formatZAR(d.deliveryFee)} delivery</span>
            {d.city && <span className="flex items-center gap-1"><MapPin className="w-4 h-4 text-gray-400" />{d.city}</span>}
          </div>
          <button onClick={() => setShowAbout(!showAbout)} className="tap mt-4 h-10 px-4 rounded-full bg-gray-100 hover:bg-gray-200 text-sm font-semibold text-gray-900 flex items-center gap-1.5"><Eye className="w-4 h-4" />{showAbout ? "Hide store info" : "Store info"}</button>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-3 sm:px-4 pt-4">
        {showAbout && (
          <div className="bg-white rounded-xl sm:rounded-2xl border border-gray-100 p-4 sm:p-5 mb-4 sm:mb-5 shadow-sm">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
              <div>
                <h3 className="font-bold text-sm mb-2">About</h3>
                <p className="text-sm text-gray-600 leading-relaxed">{d.bio}</p>
                {d.socialLinks && <div className="mt-3 flex flex-wrap gap-2">
                  {d.socialLinks.instagram && <span className="inline-flex items-center gap-1 text-xs bg-pink-50 text-pink-700 px-2.5 py-1 rounded-full font-medium"><Heart className="w-3 h-3" />{d.socialLinks.instagram}</span>}
                  {d.socialLinks.whatsapp && <span className="inline-flex items-center gap-1 text-xs bg-green-50 text-green-700 px-2.5 py-1 rounded-full font-medium"><Phone className="w-3 h-3" />{d.socialLinks.whatsapp}</span>}
                </div>}
              </div>
              <div>
                <h3 className="font-bold text-sm mb-2">Store Info</h3>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between"><span className="text-gray-500">Address</span><span className="font-medium text-right">{d.address}</span></div>
                  <div className="flex justify-between"><span className="text-gray-500">Delivery Radius</span><span className="font-medium">{d.deliveryRadius} km</span></div>
                  <div className="flex justify-between"><span className="text-gray-500">Min Order</span><span className="font-medium">{formatZAR(d.minimumOrder)}</span></div>
                  <div className="flex justify-between"><span className="text-gray-500">Membership</span><span className="font-medium">{d.membershipType === "FREE" ? "Free" : formatZAR(d.membershipPrice)}</span></div>
                </div>
              </div>
            </div>
          </div>
        )}

        <p className="text-xs text-gray-500 mb-3 flex items-center gap-1.5"><Shield className="w-3.5 h-3.5 flex-shrink-0" />Products are for adults 18+ only.</p>

        {/* Search + categories stay pinned under the header while scrolling the menu */}
        <div className="sticky z-30 -mx-3 sm:-mx-4 px-3 sm:px-4 pt-2 pb-3 mb-3 bg-gray-50/95 backdrop-blur" style={{ top: "calc(3.5rem + env(safe-area-inset-top, 0px))" }}>
          <div className="relative mb-2"><Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" /><input value={search} onChange={e => setSearch(e.target.value)} placeholder={`Search ${d.name}`} className="w-full pl-10 pr-4 h-12 rounded-full border-0 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.06)] text-[15px] focus:ring-2 focus:ring-green-600 outline-none" /></div>
          <div className="flex gap-2 overflow-x-auto scrollbar-hide">{cats.map(c => <button key={c} onClick={() => setCat(c)} className={`tap h-10 px-4 rounded-full text-sm font-semibold whitespace-nowrap transition-colors ${cat === c ? "bg-gray-900 text-white" : "bg-white text-gray-700 border border-gray-200"}`}>{c === "ALL" ? "All" : CATEGORY_LABELS[c] || c}</button>)}</div>
        </div>

        <h2 className="text-lg font-extrabold text-gray-900 tracking-tight mb-2">{cat === "ALL" ? "Menu" : CATEGORY_LABELS[cat] || cat}</h2>
        {filtered.length > 0 && <div className="bg-white rounded-3xl border border-gray-100 divide-y divide-gray-100 overflow-hidden mb-8 sm:mb-12 md:grid md:grid-cols-2 md:divide-y-0">{filtered.map(p => <ProductCard key={p.id} p={p} onAdd={addToCart} onClick={() => nav(`/product/${d.slug}/${p.id}`)} />)}</div>}
        {filtered.length === 0 && <p className="text-center text-gray-400 py-10 text-sm">No products found</p>}

        {reviews.length > 0 && (() => {
          const avg = reviews.reduce((s, r) => s + r.rating, 0) / reviews.length;
          return (
            <div className="mt-4 mb-10">
              <div className="flex items-center gap-3 mb-3">
                <h2 className="font-black text-base" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>Customer Reviews</h2>
                <span className="flex items-center gap-1 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-full text-sm font-bold text-amber-700"><Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />{avg.toFixed(1)} <span className="text-[11px] font-normal text-amber-600">({reviews.length})</span></span>
              </div>
              <div className="space-y-3">
                {reviews.slice(0, 8).map(r => (
                  <div key={r.id} className="bg-white rounded-xl border p-4 shadow-sm">
                    <div className="flex items-start justify-between gap-2 mb-1.5">
                      <div>
                        <p className="font-semibold text-sm">{r.customerName || "Customer"}</p>
                        <div className="flex gap-0.5 mt-0.5">{[1,2,3,4,5].map(s => <Star key={s} className={`w-3 h-3 ${s <= r.rating ? "fill-amber-400 text-amber-400" : "text-gray-200"}`} />)}</div>
                      </div>
                      <span className="text-[10px] text-gray-400 flex-shrink-0">{timeAgo(r.createdAt)}</span>
                    </div>
                    {r.comment && <p className="text-sm text-gray-600 leading-relaxed">{r.comment}</p>}
                  </div>
                ))}
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
}
