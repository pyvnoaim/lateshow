import { Suspense } from "react";
import { Footer } from "@/components/Footer";
import { NavPending } from "@/components/NavPending";
import { TopBar } from "@/components/TopBar";

// The page grows to fill the screen, so the footer sits at the bottom even when a page is short.
export default function MainLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar />
      <div className="nav-dim flex-1">{children}</div>
      <Suspense fallback={null}>
        <NavPending />
      </Suspense>
      <Footer />
    </div>
  );
}
