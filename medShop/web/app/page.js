"use client";
import { useEffect, useState } from "react";
import { Timer, Package, ArrowRight, MapPin } from "lucide-react";
import { api } from "@/lib/api";
import Logo from "@/components/Logo";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";

export default function StorePicker() {
  const [shops, setShops] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/api/shops").then(setShops).catch((e) => setError(e.message));
  }, []);

  return (
    <div className="min-h-screen bg-gradient-to-b from-brand-yellow/40 to-background">
      <div className="mx-auto max-w-4xl px-6 py-14">
        <Logo />
        <h1 className="mt-8 text-4xl font-bold tracking-tight">Partner dashboard</h1>
        <p className="mt-2 text-lg text-muted-foreground">Choose your store to start receiving medicine orders from medKit.</p>
        {error && <Alert variant="destructive" className="mt-6"><AlertDescription>{error}</AlertDescription></Alert>}
        <div className="mt-8 grid gap-5 sm:grid-cols-2">
          {shops.map((s) => (
            <a key={s.shopId} href={`/${s.shopId}`} className="group">
              <Card className="gap-0 overflow-hidden rounded-3xl py-0 transition group-hover:-translate-y-1 group-hover:shadow-xl">
                <div className="h-2 bg-gradient-to-r from-primary to-brand-yellow" />
                <CardContent className="p-6">
                  <div className="flex items-start justify-between">
                    <div className="text-xl font-bold">{s.name}</div>
                    <Badge variant="secondary">Store #{s.priority}</Badge>
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-muted-foreground"><MapPin className="size-4" />{s.address}</div>
                  <div className="mt-5 flex flex-wrap gap-2 text-sm">
                    <Badge variant="outline" className="gap-1"><Timer className="size-3.5" /> {s.prepMins + 10} min delivery</Badge>
                    <Badge variant="outline" className="gap-1"><Package className="size-3.5" /> {Object.values(s.inventory || {}).filter((q) => q > 0).length} in stock</Badge>
                  </div>
                  <div className="mt-6 flex items-center gap-1 font-semibold text-primary">Open dashboard <ArrowRight className="size-4 transition group-hover:translate-x-1" /></div>
                </CardContent>
              </Card>
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}
