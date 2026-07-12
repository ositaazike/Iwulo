import { IwuloMenuDock } from "@/components/iwulo-menu-dock";

/** Optional local preview for dock development only — not used on the live landing. */
export default function App() {
  return (
    <div className="min-h-dvh bg-gradient-to-b from-iwulo-navy via-[#062a52] to-[#064a9e] text-white">
      <header className="flex h-[var(--nav-h,4.5rem)] items-center px-6">
        <span className="font-bold">iwulo dock preview</span>
      </header>
      <main className="mx-auto flex min-h-[50vh] max-w-3xl flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="text-white/70">Dev-only shell. Production dock mounts from mount-dock.tsx.</p>
      </main>
      <IwuloMenuDock whatsappUrl="#how-it-works" />
    </div>
  );
}
