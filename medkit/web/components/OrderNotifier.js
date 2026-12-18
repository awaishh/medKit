"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bike, CheckCircle2, Store, XCircle, X, Package } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { getSocket, joinRoom } from "@/lib/socket";
import { loadChats } from "@/lib/chats";
import { speak } from "@/lib/voice";

// Order moments worth interrupting for when the patient is not on the Chat page
const SHOW = {
  CONFIRMED: Store,
  ASSIGNED: Bike,
  ON_THE_WAY: Bike,
  DELIVERED: CheckCircle2,
  FAILED: XCircle,
};

/**
 * Order updates on every page: the Chat page shows them in its tracker, so here we only
 * pop up (and say) the key moments while the patient is somewhere else in the app.
 */
export default function OrderNotifier() {
  const { user } = useAuth();
  const path = usePathname();
  const pathRef = useRef(path);
  const [toasts, setToasts] = useState([]);
  pathRef.current = path;

  useEffect(() => {
    const s = getSocket();
    joinRoom(`user:${user.userId}`);
    const onUpdate = (u) => {
      if (pathRef.current === "/chat" || !SHOW[u.status]) return;
      // the chat that holds this order, so "Track order" opens the right one
      const chat = loadChats(user.userId).find((c) => c.orders?.[u.orderId] || c.messages?.some((m) => m.orderId === u.orderId));
      const id = `${u.orderId}:${u.status}`;
      setToasts((t) => [...t.filter((x) => x.id !== id), { id, status: u.status, message: u.message, href: chat ? `/chat?c=${chat.id}` : "/chat" }].slice(-3));
      setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 12000);
      speak(u.message, user.language === "hi-IN" ? "hi-IN" : "en-IN");
    };
    s.on("order:update", onUpdate);
    return () => s.off("order:update", onUpdate);
  }, [user.userId, user.language]);

  if (!toasts.length) return null;
  return (
    <div className="fixed right-4 top-4 z-[90] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2" aria-live="polite">
      {toasts.map((t) => {
        const Icon = SHOW[t.status] || Package;
        return (
          <div key={t.id} data-testid="order-toast" className="toast-in flex gap-3 rounded-xl border border-white/10 bg-[#161616] p-3.5 shadow-2xl shadow-black/60">
            <span className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${t.status === "FAILED" ? "bg-destructive/15 text-destructive" : "bg-coral/15 text-coral"}`}><Icon className="size-4" /></span>
            <div className="min-w-0 flex-1">
              <p className="text-sm leading-snug text-white/85">{t.message}</p>
              <Link href={t.href} onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))} className="mt-1.5 inline-block text-xs font-semibold text-coral hover:underline">Track order</Link>
            </div>
            <button onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))} className="self-start rounded p-0.5 text-white/35 hover:text-white" aria-label="Dismiss"><X className="size-3.5" /></button>
          </div>
        );
      })}
    </div>
  );
}
