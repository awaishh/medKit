"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, MessageCircleHeart, Activity, FileText, UserRound } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import Logo from "@/components/Logo";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/", label: "Assistant", icon: MessageCircleHeart },
  { href: "/body", label: "Where it hurts", icon: Activity },
  { href: "/caregiver", label: "Prescriptions", icon: FileText },
  { href: "/profile", label: "Profile", icon: UserRound },
];

export default function AppHeader() {
  const { user, logout } = useAuth() || {};
  const path = usePathname();
  if (!user || path?.startsWith("/p/")) return null; // login/signup and the public card have their own layout

  return (
    <header className="sticky top-0 z-40 border-b bg-white/80 backdrop-blur-lg">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-6">
        <Link href="/"><Logo /></Link>
        <nav className="hidden flex-1 items-center gap-1 md:flex">
          {LINKS.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className={cn(
                "relative flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground",
                path === href && "bg-secondary text-secondary-foreground"
              )}
            >
              <Icon className="size-4" />
              {label}
              {href === "/profile" && !user.profileComplete && <span className="absolute right-1 top-1.5 size-2 rounded-full bg-warning" />}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-3">
          <div className="hidden text-right sm:block">
            <div className="text-sm font-semibold leading-tight">{user.name}</div>
            <div className="text-xs text-muted-foreground">+91 {user.phone}</div>
          </div>
          <Avatar className="size-9">
            <AvatarFallback className="bg-secondary font-semibold text-secondary-foreground">
              {user.name.split(" ").map((w) => w[0]).slice(0, 2).join("")}
            </AvatarFallback>
          </Avatar>
          <Button variant="ghost" size="icon" onClick={logout} title="Log out"><LogOut className="size-4" /></Button>
        </div>
      </div>
      <nav className="flex gap-1 overflow-x-auto border-t px-4 py-2 md:hidden">
        {LINKS.map(({ href, label }) => (
          <Link key={href} href={href} className={cn("whitespace-nowrap rounded-md px-3 py-1.5 text-sm", path === href ? "bg-secondary text-secondary-foreground" : "text-muted-foreground")}>{label}</Link>
        ))}
      </nav>
    </header>
  );
}
