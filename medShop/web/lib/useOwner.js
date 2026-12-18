"use client";
import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { api, getSession, clearSession, getSocket } from "@/lib/api";

// The signed-in pharmacy is loaded ONCE by the owner layout and shared with every owner page,
// so switching between Orders and Inventory never refetches it or re-renders the header.
const OwnerContext = createContext(null);
const CACHE = "medshop_shop"; // last known pharmacy record for this tab: the header paints instantly

const readCache = (token) => {
  try {
    const c = JSON.parse(sessionStorage.getItem(CACHE) || "null");
    return c && c.token === token ? c.shop : null;
  } catch {
    return null;
  }
};

export function OwnerProvider({ children }) {
  const router = useRouter();
  const [shop, setShopState] = useState(null);
  const [email, setEmail] = useState("");

  // keep the tab cache in step with every change
  const setShop = useCallback((next) => {
    setShopState((cur) => {
      const v = typeof next === "function" ? next(cur) : next;
      const token = getSession()?.token;
      if (v && token) sessionStorage.setItem(CACHE, JSON.stringify({ token, shop: v }));
      return v;
    });
  }, []);

  const end = useCallback((reason) => {
    clearSession();
    sessionStorage.removeItem(CACHE);
    router.replace(reason ? `/?ended=${reason}` : "/");
  }, [router]);

  const reload = useCallback(async () => {
    try {
      setShop(await api("/api/owner/me"));
    } catch (e) {
      if (e.status === 401) end("expired");
    }
  }, [end, setShop]);

  useEffect(() => {
    const s = getSession();
    if (!s) { router.replace("/"); return; }
    setEmail(s.email);
    const cached = readCache(s.token);
    if (cached) setShopState(cached);
    reload();
    // stock and activity changes for this pharmacy, for every owner page at once
    const sock = getSocket();
    const onShop = (x) => setShop((cur) => (cur && x.shopId === cur.shopId ? x : cur));
    sock.on("shop:update", onShop);
    return () => sock.off("shop:update", onShop);
  }, [router, reload, setShop]);

  const signOut = useCallback(async () => {
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    end("signout");
  }, [end]);

  const value = useMemo(() => ({ shop, setShop, reload, signOut, end, email }), [shop, setShop, reload, signOut, end, email]);
  return createElement(OwnerContext.Provider, { value }, children);
}

/** The signed-in pharmacy, from the owner layout. */
export function useOwner() {
  const ctx = useContext(OwnerContext);
  if (!ctx) throw new Error("useOwner must be used inside the owner layout");
  return ctx;
}
