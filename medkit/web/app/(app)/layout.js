import { Suspense } from "react";
import Sidebar from "@/components/Sidebar";
import OrderNotifier from "@/components/OrderNotifier";
import { LocationSync } from "@/lib/location";

export default function AppLayout({ children }) {
  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Suspense fallback={<div className="w-64 border-r border-white/[0.06] bg-[#0e0e0e]" />}>
        <Sidebar />
      </Suspense>
      <main className="min-w-0 flex-1 overflow-y-auto">{children}</main>
      <OrderNotifier />
      <LocationSync />
    </div>
  );
}
