import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AlertCircle } from "lucide-react";
import { LOGO_URL } from "../lib/logo";
import { BrandName } from "../components/BrandLogo";
import { useAuth } from "../context/AuthContext";
import { useUI } from "../context/UIContext";

const MIN_PASSWORD = 6;
const HOME_BY_ROLE = { CUSTOMER: "/", DISPENSARY: "/dashboard/dispensary", DRIVER: "/dashboard/driver", ADMIN: "/dashboard/admin" };

// Opened from the "Reset your password" email: /reset-password?token=...
export default function ResetPasswordPage() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const { resetPassword } = useAuth();
  const { notify } = useUI();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(token ? null : "This reset link is incomplete. Please request a new one from the sign-in page.");

  const submit = async () => {
    setError(null);
    if (password.length < MIN_PASSWORD) { setError(`Password must be at least ${MIN_PASSWORD} characters`); return; }
    if (password !== confirm) { setError("The two passwords don't match"); return; }
    setSaving(true);
    const res = await resetPassword(token, password);
    setSaving(false);
    if (!res.ok) { setError(res.error); return; }
    notify("Password updated — you're signed in");
    nav(HOME_BY_ROLE[res.user.role] || "/", { replace: true });
  };

  const input = "w-full px-3.5 h-12 rounded-xl border border-gray-200 text-[15px] outline-none focus:ring-2 focus:ring-green-500";

  return (
    <div className="min-h-screen flex items-center justify-center p-4" style={{ background: "linear-gradient(180deg, #f0fdf4, #fff)" }}>
      <div className="max-w-md w-full">
        <div className="text-center mb-6"><img src={LOGO_URL} alt="WeeDeliver" className="h-20 mx-auto mb-3 drop-shadow-lg" /><BrandName size="text-2xl" /><p className="text-gray-500 text-sm mt-1">Choose a new password</p></div>
        <div className="bg-white rounded-2xl shadow-xl border p-5 space-y-3">
          <div><label className="block text-xs font-medium text-gray-600 mb-1.5">New password</label><input type="password" autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} placeholder={`At least ${MIN_PASSWORD} characters`} className={input} disabled={!token} /></div>
          <div><label className="block text-xs font-medium text-gray-600 mb-1.5">Confirm new password</label><input type="password" autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} className={input} disabled={!token} onKeyDown={e => e.key === "Enter" && submit()} /></div>
          {error && <div className="bg-red-50 border border-red-200 rounded-lg p-2 text-xs text-red-700 flex items-center gap-1"><AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />{error}</div>}
          <button onClick={submit} disabled={saving || !token || !password} className="btn-primary w-full h-12 text-sm rounded-xl">{saving ? "Saving…" : "Save new password"}</button>
          <button onClick={() => nav("/login")} className="w-full text-center text-sm font-semibold text-green-700 py-1">Back to sign in</button>
        </div>
      </div>
    </div>
  );
}
