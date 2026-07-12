import {
  HelpCircle,
  Home,
  MessageCircle,
  Shield,
  Sparkles,
  Workflow,
} from "lucide-react";
import { useMemo } from "react";

import { Dock, DockIcon, DockItem, DockLabel } from "@/components/ui/dock";

type IwuloMenuDockProps = {
  whatsappUrl: string;
};

function navigate(href: string, external?: boolean) {
  if (external) {
    window.open(href, "_blank", "noopener,noreferrer");
    return;
  }
  const id = href.replace(/^#/, "");
  const el = document.getElementById(id);
  if (el) {
    el.scrollIntoView({ behavior: "smooth" });
    return;
  }
  window.location.hash = href;
}

export function IwuloMenuDock({ whatsappUrl }: IwuloMenuDockProps) {
  const menuItems = useMemo(
    () =>
      [
        {
          title: "Home",
          icon: (
            <Home className="h-full w-full text-neutral-600 dark:text-neutral-300" />
          ),
          href: "#top",
        },
        {
          title: "Features",
          icon: (
            <Sparkles className="h-full w-full text-neutral-600 dark:text-neutral-300" />
          ),
          href: "#features",
        },
        {
          title: "How it works",
          icon: (
            <Workflow className="h-full w-full text-neutral-600 dark:text-neutral-300" />
          ),
          href: "#how-it-works",
        },
        {
          title: "Security",
          icon: (
            <Shield className="h-full w-full text-neutral-600 dark:text-neutral-300" />
          ),
          href: "#security",
        },
        {
          title: "FAQ",
          icon: (
            <HelpCircle className="h-full w-full text-neutral-600 dark:text-neutral-300" />
          ),
          href: "#faq",
        },
        {
          title: "WhatsApp",
          icon: (
            <MessageCircle className="h-full w-full text-[#25d366]" />
          ),
          href: whatsappUrl,
          external: true,
        },
      ] as const,
    [whatsappUrl]
  );

  return (
    <div
      className="iwulo-dock-shell pointer-events-none fixed inset-x-0 top-[calc(var(--nav-h,4.5rem)+0.5rem)] z-50 flex justify-center px-4"
      aria-label="Section navigation"
    >
      <div className="pointer-events-auto w-full max-w-2xl">
        <Dock className="items-end border border-white/10 bg-white/90 pb-3 shadow-lg backdrop-blur-md dark:bg-neutral-900/90">
          {menuItems.map((item) => (
            <DockItem
              key={item.title}
              className="aspect-square rounded-full bg-gray-200 dark:bg-neutral-800"
              onClick={() =>
                navigate(item.href, "external" in item ? item.external : false)
              }
            >
              <DockLabel>{item.title}</DockLabel>
              <DockIcon>{item.icon}</DockIcon>
            </DockItem>
          ))}
        </Dock>
      </div>
    </div>
  );
}
