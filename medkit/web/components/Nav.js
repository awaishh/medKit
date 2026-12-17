"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth";

const LINKS = [
  ["/", "Assistant"],
  ["/body", "Where it hurts"],
  ["/caregiver", "Prescriptions"],
  ["/profile", "Profile"],
];

export default function Nav() {
  const { user, logout } = useAuth() || {};
  const path = usePathname();
  if (!user) return null;
  return (
    <nav>
      {LINKS.map(([href, label]) => (
        <Link key={href} href={href} className={path === href ? "on" : ""}>
          {label}
          {href === "/profile" && !user.profileComplete && <span className="dot-warn" title="Profile incomplete" />}
        </Link>
      ))}
      <span className="navuser">{user.name.split(" ")[0]}</span>
      <button className="navbtn" onClick={logout}>Log out</button>
    </nav>
  );
}
