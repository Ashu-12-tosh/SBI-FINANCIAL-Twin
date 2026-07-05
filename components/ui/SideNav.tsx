"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  MessageCircle,
  Target,
  Sparkles,
  Newspaper,
} from "lucide-react";
import { cn } from "@/lib/utils/cn";

const navItems = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/chat", label: "Ask Twin", icon: MessageCircle },
  { href: "/goals", label: "Goals", icon: Target },
  { href: "/adoption", label: "Opportunities", icon: Sparkles },
  { href: "/feed", label: "Feed", icon: Newspaper },
];

export default function SideNav() {
  const pathname = usePathname();

  return (
    <nav className="w-16 lg:w-56 border-r border-border bg-surface/50 shrink-0 flex flex-col">
      <div className="h-16 flex items-center justify-center lg:justify-start lg:px-5 border-b border-border">
        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary to-accent flex items-center justify-center text-white font-bold text-sm shrink-0">
          T
        </div>
        <span className="hidden lg:inline ml-2.5 font-semibold text-sm">
          Financial Twin
        </span>
      </div>
      <div className="flex-1 py-4 px-2 lg:px-3 space-y-1">
        {navItems.map((item) => {
          const active = pathname?.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center justify-center lg:justify-start gap-3 rounded-xl px-0 lg:px-3 py-2.5 text-sm font-medium transition-colors",
                active
                  ? "bg-primary/15 text-primary"
                  : "text-muted hover:text-foreground hover:bg-surface2/60"
              )}
            >
              <Icon size={18} className="shrink-0" />
              <span className="hidden lg:inline">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
