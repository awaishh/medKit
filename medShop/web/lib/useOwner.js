"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, getSession, clearSession } from "@/lib/api";

/** Signed-in pharmacy for owner pages. Sends you to sign-in when the session is missing or ended. */
export function useOwner() {
  const router = useRouter();
  const [shop, setShop] = useState(null);
  const [email, setEmail] = useState("");

  const end = useCallback((reason) => {
    clearSession();
    router.replace(reason ? `/?ended=${reason}` : "/");
  }, [router]);

  const reload = useCallback(async () => {
    try {
      setShop(await api("/api/owner/me"));
    } catch (e) {
      if (e.status === 401) end("expired");
    }
  }, [end]);

  useEffect(() => {
    const s = getSession();
    if (!s) { router.replace("/"); return; }
    setEmail(s.email);
    reload();
  }, [router, reload]);

  const signOut = useCallback(async () => {
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    end("signout");
  }, [end]);

  return { shop, setShop, reload, signOut, end, email };
}
