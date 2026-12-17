"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import ShopPanel from "@/components/ShopPanel";

export default function AllShops() {
  const [shops, setShops] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/api/shops").then(setShops).catch((e) => setError(e.message));
  }, []);

  return (
    <>
      <h1>Partner pharmacies</h1>
      <p className="sub">
        Open one shop per window:{" "}
        {shops.map((s) => <a key={s.shopId} href={`/${s.shopId}`} className="chip">{s.name}</a>)}
      </p>
      {error && <div className="error">⚠️ {error}</div>}
      <div className="grid">
        {shops.map((s) => <ShopPanel key={s.shopId} initialShop={s} />)}
      </div>
    </>
  );
}
