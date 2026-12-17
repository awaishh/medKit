"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth";

export default function Nav() {
  const { user, logout } = useAuth() || {};
  const path = usePathname();
  const on = (p) => (path === p ? "on" : "");
  if (!user) return null;
  return (
    <nav>
      <Link href="/" className={on("/")}>👵 Assistant</Link>
      <Link href="/body" className={on("/body")}>🦴 Where it hurts</Link>
      <Link href="/caregiver" className={on("/caregiver")}>🧑‍⚕️ Prescriptions</Link>
      <Link href="/profile" className={on("/profile")}>
        👤 Profile{!user.profileComplete && <span className="dot-warn" title="Profile incomplete" />}
      </Link>
      <button className="navbtn" onClick={logout}>Log out</button>
    </nav>
  );
}
