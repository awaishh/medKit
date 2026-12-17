"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { api } from "@/lib/api";
import ShopApp from "@/components/ShopApp";
import { Alert, AlertDescription } from "@/components/ui/alert";

export default function StorePage() {
  const { shopId } = useParams();
  const [shop, setShop] = useState(null);
  const [catalog, setCatalog] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    api(`/api/shops/${shopId}`).then(setShop).catch((e) => setError(e.message));
    api("/api/catalog").then(setCatalog).catch(() => {});
  }, [shopId]);

  if (error) return <div className="p-10"><Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert></div>;
  if (!shop) return <div className="flex min-h-screen items-center justify-center"><span className="size-6 animate-spin rounded-full border-2 border-primary border-t-transparent" /></div>;
  return <ShopApp initialShop={shop} catalog={catalog} />;
}
