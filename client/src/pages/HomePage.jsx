import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  ChevronRight, ShieldCheck, Truck, Lock, Store, Users,
  Search, BadgeCheck, Sparkles, ArrowRight, MapPin,
} from "lucide-react";
import { LOGO_URL } from "../lib/logo";
import { LeafIcon } from "../components/BrandLogo";
import { DispensaryCard } from "../components/DispensaryCard";
import { api } from "../lib/api";
import { DISPENSARIES } from "../lib/mockData";

const ux = (id, w = 900) => `https://images.unsplash.com/${id}?w=${w}&q=70&auto=format&fit=crop`;
const HERO_IMG = "photo-1603909223429-69bb7101f420";

// Category tiles — local product imagery. Every tile opens the dispensary browser.
const CATEGORIES = [
  { src: "/gallery/premium-flower.jpg", label: "Flower" },
  { src: "/gallery/pre-rolls.jpg", label: "Pre-rolls" },
  { src: "/gallery/edibles.jpg", label: "Edibles" },
  { src: "/gallery/concentrates.jpg", label: "Concentrates" },
  { src: "/gallery/wellness-cbd.jpg", label: "Wellness & CBD" },
  { src: "/gallery/accessories.jpg", label: "Accessories" },
];

const STEPS = [
  { icon: Search, title: "Pick a dispensary", body: "Browse verified stores near you and their full menus." },
  { icon: BadgeCheck, title: "Join and order", body: "Become a member in seconds, then check out securely." },
  { icon: Truck, title: "Track to your door", body: "Follow your driver live until your order arrives." },
];

const FEATURES = [
  { icon: ShieldCheck, title: "Verified stores", body: "Every dispensary is reviewed before it can trade." },
  { icon: Lock, title: "Secure checkout", body: "Card, Apple Pay, Google Pay and Capitec Pay via Stitch." },
  { icon: Truck, title: "Live tracking", body: "See each step, from confirmed to on its way." },
  { icon: Sparkles, title: "Discreet delivery", body: "Private, unmarked packaging. Strictly 18+." },
];

const PAYMENT_METHODS = ["Visa", "Mastercard", "Apple Pay", "Google Pay", "Capitec Pay"];

// Background photo with a guaranteed gradient fallback — never shows a broken image.
function Bg({ id, overlay }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="absolute inset-0 overflow-hidden" aria-hidden="true">
      {!failed && <img src={ux(id)} alt="" onError={() => setFailed(true)} className="absolute inset-0 w-full h-full object-cover" />}
      <div className="absolute inset-0" style={{ background: overlay }} />
    </div>
  );
}

// Scroll-reveal wrapper — compositor-friendly, respects reduced motion.
function Reveal({ children, delay = 0, className = "" }) {
  const ref = useRef(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) { setShown(true); return; }
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setShown(true); io.disconnect(); } }, { threshold: 0.1 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={className} style={{
      opacity: shown ? 1 : 0,
      transform: shown ? "none" : "translateY(16px)",
      transition: "opacity .5s ease, transform .5s cubic-bezier(0.16,1,0.3,1)",
      transitionDelay: `${delay}ms`,
    }}>{children}</div>
  );
}

function CategoryTile({ src, label, onClick }) {
  const [failed, setFailed] = useState(false);
  return (
    <button onClick={onClick} className="tap flex-shrink-0 w-28 sm:w-36 text-left group">
      <div className="aspect-square rounded-2xl overflow-hidden bg-green-900 mb-2">
        {!failed
          ? <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
          : <div className="w-full h-full flex items-center justify-center"><LeafIcon className="w-8 h-8 text-white/40" /></div>}
      </div>
      <span className="text-sm font-semibold text-gray-900">{label}</span>
    </button>
  );
}

function SectionHeading({ title, action, onAction }) {
  return (
    <div className="flex items-end justify-between mb-4">
      <h2 className="text-xl sm:text-2xl font-extrabold text-gray-900 tracking-tight">{title}</h2>
      {action && <button onClick={onAction} className="tap h-9 px-3 -mr-3 rounded-full text-sm font-semibold text-gray-700 hover:bg-gray-100 flex items-center gap-0.5">{action}<ChevronRight className="w-4 h-4" /></button>}
    </div>
  );
}

export default function HomePage() {
  const nav = useNavigate();
  const [dispensaries, setDispensaries] = useState([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    api("GET", "/dispensaries").then(res => {
      if (res.ok && Array.isArray(res.data)) setDispensaries(res.data);
      else setDispensaries(DISPENSARIES);
      setLoaded(true);
    });
  }, []);

  const approved = dispensaries.filter(d => d.isApproved);
  const browse = () => nav("/browse");

  return (
    <div className="bg-white">
      {/* ─── HERO ─────────────────────────────────────────── */}
      <section className="relative overflow-hidden">
        <Bg id={HERO_IMG} overlay="linear-gradient(135deg, rgba(6,34,13,0.95), rgba(10,46,18,0.93) 40%, rgba(22,101,52,0.9) 100%)" />
        <LeafIcon className="absolute -right-10 -top-10 w-72 h-72 text-white/[0.04] rotate-12" />
        <div className="max-w-6xl mx-auto px-4 pt-10 pb-12 sm:pt-16 sm:pb-20 relative">
          <div className="flex flex-col md:flex-row items-center gap-6 md:gap-12">
            <div className="flex-1 w-full">
              <Reveal>
                <h1 className="text-[2.1rem] leading-[1.1] sm:text-5xl md:text-6xl font-extrabold text-white tracking-tight mb-4">
                  Premium cannabis,<br /><span className="text-green-300">delivered</span> to your door.
                </h1>
              </Reveal>
              <Reveal delay={80}>
                <p className="text-green-50/80 text-base sm:text-lg mb-7 max-w-lg leading-relaxed">
                  Shop verified South African dispensaries, pay securely and track your order live.
                </p>
              </Reveal>
              <Reveal delay={140}>
                <button onClick={browse} className="tap w-full max-w-lg h-14 sm:h-16 pl-5 pr-2 rounded-full bg-white shadow-2xl shadow-black/20 flex items-center gap-3 text-left">
                  <MapPin className="w-5 h-5 text-gray-900 flex-shrink-0" />
                  <span className="flex-1 text-gray-500 text-[15px] sm:text-base truncate"><span className="sm:hidden">Find a dispensary</span><span className="hidden sm:inline">Find a dispensary near you</span></span>
                  <span className="btn-primary h-10 sm:h-12 px-5 sm:px-6 text-sm sm:text-base">Browse</span>
                </button>
              </Reveal>
              <Reveal delay={200}>
                <div className="flex flex-wrap gap-x-5 gap-y-2 mt-5 text-green-50/85 text-sm font-medium">
                  {["18+ verified", "Secure checkout", "Live tracking"].map(t => (
                    <span key={t} className="inline-flex items-center gap-1.5"><BadgeCheck className="w-4 h-4 text-green-300" />{t}</span>
                  ))}
                </div>
              </Reveal>
            </div>
            <Reveal delay={160} className="flex-shrink-0">
              <img src={LOGO_URL} alt="WeeDeliver mascot" className="h-36 sm:h-52 md:h-72" style={{ filter: "drop-shadow(0 24px 48px rgba(0,0,0,0.4))" }} />
            </Reveal>
          </div>
        </div>
      </section>

      {/* ─── SHOP BY CATEGORY ─────────────────────────────── */}
      <section className="max-w-6xl mx-auto px-4 pt-8 sm:pt-12">
        <SectionHeading title="Shop by category" action="See all" onAction={browse} />
        <div className="flex gap-3 sm:gap-4 overflow-x-auto scrollbar-hide -mx-4 px-4 pb-1">
          {CATEGORIES.map(c => <CategoryTile key={c.label} {...c} onClick={browse} />)}
        </div>
      </section>

      {/* ─── DISPENSARIES ─────────────────────────────────── */}
      <section className="max-w-6xl mx-auto px-4 pt-10 sm:pt-14">
        <SectionHeading title="Dispensaries near you" action={approved.length > 0 ? "View all" : null} onAction={browse} />
        {approved.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {approved.slice(0, 4).map(d => <DispensaryCard key={d.id} d={d} onClick={() => nav(`/dispensary/${d.slug}`)} />)}
          </div>
        ) : (
          <div className="rounded-2xl bg-gray-50 py-12 px-6 text-center">
            <div className="w-14 h-14 rounded-full bg-white text-green-700 flex items-center justify-center mx-auto mb-4 shadow-sm"><Store className="w-7 h-7" /></div>
            <h3 className="font-bold text-gray-900 text-lg">Dispensaries launching soon</h3>
            <p className="text-gray-500 text-sm mt-1.5 max-w-sm mx-auto">{loaded ? "We're onboarding verified dispensaries right now. Create an account to be first in line." : "Loading dispensaries…"}</p>
            <button onClick={() => nav("/login")} className="btn-primary mt-5 h-12 px-6 text-sm">Create an account</button>
          </div>
        )}
      </section>

      {/* ─── HOW IT WORKS ─────────────────────────────────── */}
      <section id="how-it-works" className="max-w-6xl mx-auto px-4 pt-12 sm:pt-16 scroll-mt-20">
        <SectionHeading title="How it works" />
        <div className="grid sm:grid-cols-3 gap-3 sm:gap-4">
          {STEPS.map((s, i) => (
            <Reveal key={s.title} delay={i * 80}>
              <div className="h-full rounded-2xl bg-gray-50 p-5 flex sm:flex-col items-start gap-4">
                <div className="relative flex-shrink-0">
                  <div className="w-12 h-12 rounded-2xl bg-green-700 text-white flex items-center justify-center"><s.icon className="w-6 h-6" /></div>
                  <span className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full bg-white text-gray-900 text-xs font-bold flex items-center justify-center shadow">{i + 1}</span>
                </div>
                <div>
                  <h3 className="font-bold text-gray-900">{s.title}</h3>
                  <p className="text-gray-600 text-sm mt-1 leading-relaxed">{s.body}</p>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ─── WHY WEEDELIVER ───────────────────────────────── */}
      <section className="max-w-6xl mx-auto px-4 pt-12 sm:pt-16">
        <Reveal>
          <div className="rounded-3xl bg-gray-900 text-white p-6 sm:p-10 relative overflow-hidden">
            <LeafIcon className="absolute -right-8 -bottom-10 w-56 h-56 text-white/[0.05]" />
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight max-w-md relative">Built for trust, made to be easy.</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mt-7 relative">
              {FEATURES.map(f => (
                <div key={f.title} className="flex sm:flex-col gap-3">
                  <div className="w-11 h-11 rounded-xl bg-white/10 text-green-300 flex items-center justify-center flex-shrink-0"><f.icon className="w-5 h-5" /></div>
                  <div>
                    <h3 className="font-bold">{f.title}</h3>
                    <p className="text-sm text-gray-400 mt-0.5 leading-relaxed">{f.body}</p>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-8 pt-6 border-t border-white/10 flex flex-wrap items-center gap-2 relative">
              <span className="text-xs font-semibold text-gray-400 mr-1">Pay with</span>
              {PAYMENT_METHODS.map(m => <span key={m} className="h-8 px-3 rounded-full bg-white/10 text-xs font-semibold flex items-center">{m}</span>)}
            </div>
          </div>
        </Reveal>
      </section>

      {/* ─── PARTNER (dispensaries + drivers) ─────────────── */}
      <section className="max-w-6xl mx-auto px-4 py-12 sm:py-16">
        <div className="grid md:grid-cols-2 gap-3 sm:gap-4">
          {[
            { icon: Store, title: "Grow your dispensary", body: "List your menu, reach new members, and manage orders and payouts in one place.", cta: "Partner with us" },
            { icon: Users, title: "Drive with WeeDeliver", body: "Accept nearby deliveries and earn on your own schedule.", cta: "Become a driver" },
          ].map((c, i) => (
            <Reveal key={c.title} delay={i * 80}>
              <button onClick={() => nav("/login")} className="tap w-full h-full text-left rounded-2xl border border-gray-200 p-5 sm:p-6 flex items-center gap-4 hover:border-gray-300 hover:shadow-sm transition-all">
                <div className="w-12 h-12 rounded-2xl bg-green-50 text-green-700 flex items-center justify-center flex-shrink-0"><c.icon className="w-6 h-6" /></div>
                <div className="flex-1 min-w-0">
                  <h3 className="font-bold text-gray-900">{c.title}</h3>
                  <p className="text-gray-600 text-sm mt-0.5 leading-relaxed">{c.body}</p>
                  <span className="inline-flex items-center gap-1 text-green-700 font-semibold text-sm mt-2">{c.cta}<ArrowRight className="w-4 h-4" /></span>
                </div>
              </button>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ─── FOOTER ───────────────────────────────────────── */}
      <footer className="bg-gray-900 text-gray-400">
        <div className="max-w-6xl mx-auto px-4 py-12 grid sm:grid-cols-2 md:grid-cols-4 gap-8">
          <div className="sm:col-span-2 md:col-span-1">
            <div className="flex items-center gap-2 mb-3">
              <img src={LOGO_URL} alt="" className="h-9" />
              <span className="font-extrabold text-lg"><span className="text-green-400">WEE</span><span style={{ background: "linear-gradient(90deg, #4ade80 50%, #ffffff 50%)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text" }}>D</span><span className="text-white">eliver</span></span>
            </div>
            <p className="text-sm leading-relaxed text-gray-500">Cannabis delivery from verified South African dispensaries, with live tracking and secure local payments.</p>
          </div>
          <div>
            <h4 className="text-white font-bold text-sm mb-3">Explore</h4>
            <ul className="space-y-2 text-sm">
              <li><button onClick={browse} className="hover:text-green-400 transition-colors">Browse dispensaries</button></li>
              <li><a href="#how-it-works" className="hover:text-green-400 transition-colors">How it works</a></li>
              <li><button onClick={() => nav("/login")} className="hover:text-green-400 transition-colors">Sign in</button></li>
            </ul>
          </div>
          <div>
            <h4 className="text-white font-bold text-sm mb-3">Partner</h4>
            <ul className="space-y-2 text-sm">
              <li><button onClick={() => nav("/login")} className="hover:text-green-400 transition-colors">List your dispensary</button></li>
              <li><button onClick={() => nav("/login")} className="hover:text-green-400 transition-colors">Drive with us</button></li>
            </ul>
          </div>
          <div>
            <h4 className="text-white font-bold text-sm mb-3">Compliance</h4>
            <p className="text-sm text-gray-500 leading-relaxed">Strictly for adults 18 years and older. Cannabis products carry age and membership requirements under South African law.</p>
          </div>
        </div>
        <div className="border-t border-white/10">
          <div className="max-w-6xl mx-auto px-4 py-5 pb-24 sm:pb-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-gray-500">
            <p>&copy; 2026 WeeDeliver. All rights reserved. · Website by <a href="https://www.wealthwisemedia.com" target="_blank" rel="noopener" className="underline">WealthWise Media</a></p>
            <p className="flex items-center gap-1.5"><LeafIcon className="w-3.5 h-3.5 text-green-500" /> For adults 18+ only. Consume responsibly.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
