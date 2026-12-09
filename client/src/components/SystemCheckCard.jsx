import { useEffect, useState } from "react";
import { CheckCircle, AlertTriangle, XCircle, Mail } from "lucide-react";
import { api } from "../lib/api";
import { useUI } from "../context/UIContext";

function Row({ level, title, detail }) {
  const Icon = level === "ok" ? CheckCircle : level === "warn" ? AlertTriangle : XCircle;
  const color = level === "ok" ? "text-green-600" : level === "warn" ? "text-amber-500" : "text-red-600";
  return (
    <div className="flex items-start gap-2.5 py-2">
      <Icon className={`w-4 h-4 mt-0.5 flex-shrink-0 ${color}`} />
      <div className="min-w-0"><p className="text-sm font-semibold text-gray-900">{title}</p>{detail && <p className="text-xs text-gray-500 break-words">{detail}</p>}</div>
    </div>
  );
}

/** "Is the business ready to take orders?" — email delivery, payments mode and approved partners. */
export default function SystemCheckCard() {
  const { notify } = useUI();
  const [check, setCheck] = useState(null);
  const [failed, setFailed] = useState(false);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    api("GET", "/admin/system-check").then(res => {
      if (res.ok && res.data) setCheck(res.data);
      else setFailed(true);
    });
  }, []);

  const sendTest = async () => {
    setSending(true);
    const res = await api("POST", "/admin/system-check/email");
    setSending(false);
    if (res.ok) notify(`Test email sent to ${res.data.sentTo} — check your inbox (and spam).`);
    else notify(res.data?.error || "The test email could not be sent.", "error");
  };

  if (failed) return null;
  if (!check) return <div className="bg-white rounded-2xl border p-4 mb-4 text-xs text-gray-400">Checking launch readiness…</div>;

  const { email, payments, counts } = check;
  const emailLevel = !email.configured || email.usingTestSender ? "bad" : "ok";
  const emailDetail = !email.configured
    ? "RESEND_API_KEY is missing on Render — no emails are being sent."
    : email.usingTestSender
      ? `Sending from ${email.sender}. Resend's test sender only reaches your own Resend account, so customers get nothing. Verify your domain in Resend and set EMAIL_FROM (e.g. WeeDeliver <orders@weedeliver.online>).`
      : `Sending from ${email.sender}`;

  return (
    <div className="bg-white rounded-2xl border p-4 mb-4">
      <div className="flex items-center justify-between mb-1">
        <h2 className="font-bold text-sm">Launch readiness</h2>
        <button onClick={sendTest} disabled={sending || !email.configured} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-green-600 text-white text-xs font-bold disabled:opacity-50"><Mail className="w-3.5 h-3.5" />{sending ? "Sending…" : "Send test email"}</button>
      </div>
      <div className="divide-y divide-gray-100">
        <Row level={emailLevel} title="Emails to customers & partners" detail={emailDetail} />
        <Row
          level={!payments.stitch ? "bad" : payments.stitchMode === "TEST" ? "warn" : "ok"}
          title={`Card payments (Stitch)${payments.stitchMode ? ` — ${payments.stitchMode} mode` : ""}`}
          detail={!payments.stitch ? "Stitch keys are missing on Render — customers can't pay." : payments.stitchMode === "TEST" ? "Test keys: no real money moves. Swap in live keys before running ads." : "Live payments are on."}
        />
        <Row
          level={counts.approvedDispensaries > 0 ? "ok" : "bad"}
          title={`${counts.approvedDispensaries} live dispensar${counts.approvedDispensaries === 1 ? "y" : "ies"}`}
          detail={counts.pendingDispensaries > 0 ? `${counts.pendingDispensaries} waiting for your approval` : null}
        />
        <Row
          level={counts.approvedDrivers > 0 ? "ok" : "warn"}
          title={`${counts.approvedDrivers} approved driver${counts.approvedDrivers === 1 ? "" : "s"}`}
          detail={counts.approvedDrivers === 0 ? "Delivery orders can't be delivered until at least one driver is approved (pickup still works)." : counts.pendingDrivers > 0 ? `${counts.pendingDrivers} waiting for your approval` : null}
        />
      </div>
    </div>
  );
}
