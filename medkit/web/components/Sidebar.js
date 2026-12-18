"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { SquarePen, MessageSquare, FileText, PersonStanding, UserRound, LogOut, Trash2, PanelLeftClose, PanelLeftOpen, Menu, Siren, Stethoscope } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { loadChats, deleteChat, newChatId, CHATS_EVENT } from "@/lib/chats";
import Logo from "@/components/Logo";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/chat", label: "Chat", icon: MessageSquare },
  { href: "/prescriptions", label: "Prescriptions", icon: FileText },
  { href: "/body", label: "Body check", icon: PersonStanding },
  { href: "/appointments", label: "Doctor appointment", icon: Stethoscope },
  { href: "/profile", label: "Profile & QR card", icon: UserRound },
  { href: "/emergency", label: "Emergency", icon: Siren, danger: true },
];

export default function Sidebar() {
  const { user, logout } = useAuth();
  const path = usePathname();
  const params = useSearchParams();
  const router = useRouter();
  const [chats, setChats] = useState([]);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const activeChat = params.get("c");

  useEffect(() => {
    const load = () => setChats(loadChats(user.userId));
    load();
    window.addEventListener(CHATS_EVENT, load);
    return () => window.removeEventListener(CHATS_EVENT, load);
  }, [user.userId]);

  useEffect(() => setMobileOpen(false), [path, activeChat]);

  const newChat = () => router.push(`/chat?c=${newChatId()}`);
  const initials = user.name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();

  const body = (
    <div className="flex h-full flex-col">
      <div className="flex h-14 items-center justify-between px-3">
        <Link href="/" className={cn(collapsed && "mx-auto")}><Logo size={24} wordmark={!collapsed} /></Link>
        {!collapsed && (
          <button onClick={() => setCollapsed(true)} className="hidden rounded-md p-1.5 text-white/40 hover:bg-white/5 hover:text-white md:block" title="Collapse">
            <PanelLeftClose className="size-4" />
          </button>
        )}
      </div>

      <div className="px-2">
        <button onClick={newChat} title="New chat"
          className={cn("flex w-full items-center gap-2.5 rounded-lg border border-white/10 px-3 py-2 text-sm font-medium text-white/85 transition hover:border-white/20 hover:bg-white/[0.04]", collapsed && "justify-center px-0")}>
          <SquarePen className="size-4" /> {!collapsed && "New chat"}
        </button>
      </div>

      <nav className="mt-3 space-y-0.5 px-2">
        {NAV.map(({ href, label, icon: Icon, danger }) => (
          <Link key={href} href={href} title={label}
            className={cn("flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition",
              path === href ? "bg-white/[0.07] text-white" : "text-white/55 hover:bg-white/[0.04] hover:text-white",
              collapsed && "justify-center px-0")}>
            <Icon className={cn("size-4", danger && "text-destructive")} /> {!collapsed && label}
          </Link>
        ))}
      </nav>

      {!collapsed && (
        <div className="mt-6 min-h-0 flex-1 overflow-y-auto px-2">
          <div className="px-3 pb-2 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-white/30">Recent</div>
          {chats.length === 0 && <div className="px-3 text-sm text-white/30">No chats yet</div>}
          {chats.map((c) => (
            <div key={c.id} className={cn("group flex items-center rounded-lg", activeChat === c.id && path === "/chat" ? "bg-white/[0.07]" : "hover:bg-white/[0.04]")}>
              <Link href={`/chat?c=${c.id}`} className="min-w-0 flex-1 truncate px-3 py-2 text-sm text-white/70">{c.title || "New chat"}</Link>
              <button onClick={() => { deleteChat(user.userId, c.id); if (activeChat === c.id) newChat(); }}
                className="mr-1 hidden rounded p-1 text-white/30 hover:text-white group-hover:block" title="Delete chat">
                <Trash2 className="size-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
      {collapsed && <div className="flex-1" />}

      <div className="border-t border-white/[0.06] p-2">
        {collapsed && (
          <button onClick={() => setCollapsed(false)} className="mb-1 flex w-full justify-center rounded-md p-2 text-white/40 hover:bg-white/5 hover:text-white" title="Expand">
            <PanelLeftOpen className="size-4" />
          </button>
        )}
        <div className={cn("flex items-center gap-2.5 rounded-lg px-2 py-2", collapsed && "justify-center")}>
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-coral/15 text-xs font-bold text-coral">{initials}</span>
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium text-white">{user.name}</div>
              <div className="truncate text-xs text-white/40">{user.email}</div>
            </div>
          )}
          {!collapsed && (
            <button onClick={logout} className="rounded-md p-1.5 text-white/40 hover:bg-white/5 hover:text-white" title="Log out"><LogOut className="size-4" /></button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      <button onClick={() => setMobileOpen(true)} className="fixed left-3 top-3 z-50 rounded-md border border-white/10 bg-background p-2 md:hidden" aria-label="Menu">
        <Menu className="size-4" />
      </button>
      {mobileOpen && <div className="fixed inset-0 z-40 bg-black/60 md:hidden" onClick={() => setMobileOpen(false)} />}
      <aside className={cn(
        "fixed inset-y-0 left-0 z-50 w-64 border-r border-white/[0.06] bg-[#0e0e0e] transition-transform md:static md:translate-x-0",
        mobileOpen ? "translate-x-0" : "-translate-x-full",
        collapsed ? "md:w-16" : "md:w-64"
      )}>
        {body}
      </aside>
    </>
  );
}
