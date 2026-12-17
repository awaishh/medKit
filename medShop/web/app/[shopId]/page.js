"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { api } from "@/lib/api";
import ShopApp from "@/components/ShopApp";

export default function StorePage() {
  const { shopId } = useParams();
  const [shop, setShop] = useState(null);
  const [catalog, setCatalog] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    api(`/api/shops/${shopId}`).then(setShop).catch((e) => setError(e.message));
    api("/api/catalog").then(setCatalog).catch(() => {});
  }, [shopId]);

  if (error) return <div className="serr page">{error}</div>;
  if (!shop) return <div className="sloading">Loading store…</div>;
  return <ShopApp initialShop={shop} catalog={catalog} />;
}
