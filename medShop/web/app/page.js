"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

export default function StorePicker() {
  const [shops, setShops] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/api/shops").then(setShops).catch((e) => setError(e.message));
  }, []);

  return (
    <div className="picker">
      <div className="pickhead">
        <img src="/logo.svg" alt="" />
        <div>
          <h1>med<b>Shop</b> Partner</h1>
          <p>Choose your store to receive medicine orders from medKit.</p>
        </div>
      </div>
      {error && <div className="serr">{error}</div>}
      <div className="picklist">
        {shops.map((s) => (
          <a key={s.shopId} href={`/${s.shopId}`} className="pickcard">
            <div className="pickname">{s.name}</div>
            <div className="pickaddr">{s.address}</div>
            <div className="pickmeta">
              <span>⏱ {s.prepMins + 10} min delivery</span>
              <span>{Object.values(s.inventory || {}).filter((q) => q > 0).length} products in stock</span>
            </div>
            <div className="pickgo">Open store dashboard →</div>
          </a>
        ))}
      </div>
    </div>
  );
}
