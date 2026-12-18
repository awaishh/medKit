"use client";
import { memo } from "react";
import { usePathname } from "next/navigation";
import RxHeader from "@/components/RxHeader";
import { OwnerProvider, useOwner } from "@/lib/useOwner";

// One header for all owner pages: it stays mounted while you move between Orders and Inventory.
const Header = memo(function Header() {
  const { shop, email, signOut } = useOwner();
  const path = usePathname();
  return <RxHeader shop={shop} email={email} active={path.startsWith("/inventory") ? "inventory" : "orders"} onSignOut={signOut} />;
});

export default function OwnerLayout({ children }) {
  return (
    <OwnerProvider>
      <div className="flex min-h-screen flex-col">
        <Header />
        {children}
      </div>
    </OwnerProvider>
  );
}
