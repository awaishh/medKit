"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { api } from "@/lib/api";
import ShopPanel from "@/components/ShopPanel";

export default function OneShop() {
  const { shopId } = useParams();
  const [shop, setShop] = useState(null);
  const [catalog, setCatalog] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    api(`/api/shops/${shopId}`).then(setShop).catch((e) => setError(e.message));
    api("/api/catalog").then(setCatalog).catch(() => {});
  }, [shopId]);

  return (
    <div className="single">
      {error && <div className="error">⚠️ {error}</div>}
      {shop && <ShopPanel initialShop={shop} catalog={catalog} showCatalog />}
    </div>
  );
}
