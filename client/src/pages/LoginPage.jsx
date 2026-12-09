import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AlertCircle } from "lucide-react";
import { LOGO_URL } from "../lib/logo";
import { BrandName } from "../components/BrandLogo";
import { useAuth } from "../context/AuthContext";
import { useUI } from "../context/UIContext";
import { api } from "../lib/api";

const HOME_BY_ROLE = { CUSTOMER: "/", DISPENSARY: "/dashboard/dispensary", DRIVER: "/dashboard/driver", ADMIN: "/dashboard/admin" };
// Only same-site paths — never follow ?next= off the site.
const safeNext = (v) => (typeof v === "string" && v.startsWith("/") && !v.startsWith("//") && !v.startsWith("/login") ? v : null);

export default function LoginPage() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get("next"));
  const { login, register } = useAuth();
  const { notify } = useUI();
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState("CUSTOMER");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [resetSent, setResetSent] = useState(false);

  // Shoppers go back to where they were (usually checkout, with their cart intact); partners go to their dashboard.
  const goAfterSignIn = (user) => {
    if (user.role === "CUSTOMER" && next) return nav(next, { replace: true });
    if (next && next.startsWith(HOME_BY_ROLE[user.role] || "/__none")) return nav(next, { replace: true });
    nav(HOME_BY_ROLE[user.role] || "/", { replace: true });
  };

  const sendResetLink = async () => {
    setError(null);
    if (!email.trim()) { setError("Enter the email address you signed up with"); return; }
    setLoading(true);
    const res = await api("POST", "/auth/forgot-password", { email: email.trim() });
    setLoading(false);
    if (res.ok) setResetSent(true);
    else setError(res.data?.error || "Couldn't send the reset link — please try again.");
  };

  const handleSubmit = async () => {
    setError(null);
    setLoading(true);
    if (mode === "login") {
      const res = await login(email, password, remember);
      if (res.ok) {
        notify(`Welcome back, ${res.user.firstName}!`);
        goAfterSignIn(res.user);
      } else {
        setError(res.error || "Invalid email or password");
      }
    } else {
      if (!firstName || !lastName) { setError("First and last name required"); setLoading(false); return; }
      const res = await register({ email, password, firstName, lastName, phone, role });
      if (res.ok) {
        notify(`Welcome to WeeDeliver, ${res.user.firstName}!`);
        goAfterSignIn(res.user);
      } else {
        setError(res.error || "Registration failed");
      }
    }
    setLoading(false);
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4" style={{ background: "linear-gradient(180deg, #f0fdf4, #fff)" }}>
      <div className="max-w-md w-full">
        <div className="text-center mb-6"><img src={LOGO_URL} alt="WeeDeliver" className="h-20 mx-auto mb-3 drop-shadow-lg" /><BrandName size="text-2xl" /><p className="text-gray-500 text-sm mt-1">{mode === "forgot" ? "Reset your password" : next === "/checkout" ? "Sign in or create an account to check out — your cart is saved" : mode === "login" ? "Sign in to your account" : "Create your account"}</p></div>
        {mode === "forgot" ? (
        <div className="bg-white rounded-2xl shadow-xl border p-5 space-y-3">
          {resetSent ? (
            <div className="text-center py-2">
              <p className="font-bold text-gray-900 mb-1">Check your email</p>
              <p className="text-sm text-gray-500">If an account exists for <b>{email}</b>, we've sent a link to reset your password. It works for 1 hour — check your spam folder too.</p>
            </div>
          ) : (
            <>
              <p className="text-sm text-gray-600">Enter your email and we'll send you a link to choose a new password.</p>
              <div><label className="block text-xs font-medium text-gray-600 mb-1.5">Email</label><input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@email.com" className="w-full px-3.5 h-12 rounded-xl border border-gray-200 text-[15px] outline-none focus:ring-2 focus:ring-green-500" onKeyDown={e => e.key === "Enter" && sendResetLink()} /></div>
              {error && <div className="bg-red-50 border border-red-200 rounded-lg p-2 text-xs text-red-700 flex items-center gap-1"><AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />{error}</div>}
              <button onClick={sendResetLink} disabled={loading} className="btn-primary w-full h-12 text-sm rounded-xl">{loading ? "Sending…" : "Send reset link"}</button>
            </>
          )}
          <button onClick={() => { setMode("login"); setResetSent(false); setError(null); }} className="w-full text-center text-sm font-semibold text-green-700 py-1">Back to sign in</button>
        </div>
        ) : (
        <div className="bg-white rounded-2xl shadow-xl border p-5 space-y-3">
          <div className="flex rounded-xl bg-gray-100 p-0.5">
            <button onClick={() => setMode("login")} className={`flex-1 py-2 rounded-lg text-sm font-bold transition ${mode === "login" ? "bg-white shadow text-green-700" : "text-gray-500"}`}>Sign In</button>
            <button onClick={() => setMode("register")} className={`flex-1 py-2 rounded-lg text-sm font-bold transition ${mode === "register" ? "bg-white shadow text-green-700" : "text-gray-500"}`}>Register</button>
          </div>
          {mode === "register" && <>
            <div className="grid grid-cols-2 gap-2">
              <div><label className="block text-xs font-medium text-gray-600 mb-1.5">First Name</label><input value={firstName} onChange={e => setFirstName(e.target.value)} placeholder="Thabo" className="w-full px-3.5 h-12 rounded-xl border border-gray-200 text-[15px] outline-none focus:ring-2 focus:ring-green-500" /></div>
              <div><label className="block text-xs font-medium text-gray-600 mb-1.5">Last Name</label><input value={lastName} onChange={e => setLastName(e.target.value)} placeholder="Mokoena" className="w-full px-3.5 h-12 rounded-xl border border-gray-200 text-[15px] outline-none focus:ring-2 focus:ring-green-500" /></div>
            </div>
            <div><label className="block text-xs font-medium text-gray-600 mb-1.5">Phone (optional)</label><input value={phone} onChange={e => setPhone(e.target.value)} placeholder="+27821234567" className="w-full px-3.5 h-12 rounded-xl border border-gray-200 text-[15px] outline-none focus:ring-2 focus:ring-green-500" /></div>
            <div><label className="block text-xs font-medium text-gray-600 mb-1.5">Account Type</label>
              <div className="grid grid-cols-3 gap-1">{[{r:"CUSTOMER",l:"Customer",i:"\u{1F464}"},{r:"DISPENSARY",l:"Dispensary",i:"\u{1FAA8}"},{r:"DRIVER",l:"Driver",i:"\u{1F6F5}"}].map(t => (
                <button key={t.r} onClick={() => setRole(t.r)} className={`py-2 rounded-lg border text-xs font-bold transition ${role===t.r?"border-green-500 bg-green-50 text-green-700":"border-gray-200 text-gray-500"}`}>{t.i} {t.l}</button>
              ))}</div>
            </div>
          </>}
          <div><label className="block text-xs font-medium text-gray-600 mb-1.5">Email</label><input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@email.com" className="w-full px-3.5 h-12 rounded-xl border border-gray-200 text-[15px] outline-none focus:ring-2 focus:ring-green-500" /></div>
          <div><label className="block text-xs font-medium text-gray-600 mb-1.5">Password</label><input type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={e => setPassword(e.target.value)} placeholder="Min 6 characters" className="w-full px-3.5 h-12 rounded-xl border border-gray-200 text-[15px] outline-none focus:ring-2 focus:ring-green-500" onKeyDown={e => e.key === "Enter" && handleSubmit()} /></div>
          {mode === "login" && (
            <label className="flex items-center gap-2 cursor-pointer select-none py-0.5">
              <input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} className="w-4 h-4 rounded border-gray-300 text-green-600 focus:ring-green-500 accent-green-600 cursor-pointer" />
              <span className="text-xs text-gray-600 font-medium">Keep me signed in</span>
            </label>
          )}
          {error && <div className="bg-red-50 border border-red-200 rounded-lg p-2 text-xs text-red-700 flex items-center gap-1"><AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />{error}</div>}
          <button onClick={handleSubmit} disabled={loading || !email || !password} className="btn-primary w-full h-12 text-sm rounded-xl">{loading ? "Please wait..." : mode === "login" ? "Sign In" : "Create Account"}</button>
          {mode === "login"
            ? <button onClick={() => { setMode("forgot"); setError(null); }} className="w-full text-center text-sm font-semibold text-green-700 py-1">Forgot your password?</button>
            : <div className="text-center text-[11px] text-gray-400 pt-1">You can also register as a Dispensary or Driver</div>}
        </div>
        )}
      </div>
    </div>
  );
}
