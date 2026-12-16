"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect } from "react";

// While a navigation waits on the server, the page dims (CSS: [data-nav-pending] .nav-dim, after a short delay so a
// fast one shows nothing). Set by a tap on an in-app link, or by markNavPending() before a router.push, cleared when
// the URL changes. ponytail: a push that never changes the URL clears after MAX_MS.
const MAX_MS = 10_000;
// taps that never change the URL, so they'd sit dimmed until MAX_MS: a file (the .xpi install, Firefox only shows a
// prompt) and /u/me, which redirects to your profile and so lands on the same URL when you're already there
export const QUIET = /\.\w+$|^\/u\/me$/;
let timer: ReturnType<typeof setTimeout> | undefined;

const clear = () => {
  clearTimeout(timer);
  delete document.documentElement.dataset.navPending;
};

export function markNavPending() {
  document.documentElement.dataset.navPending = "";
  clearTimeout(timer);
  timer = setTimeout(clear, MAX_MS);
}

export function NavPending() {
  const path = usePathname();
  const search = useSearchParams().toString();
  useEffect(clear, [path, search]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      // the nearest control: a button inside a poster's link (list, +) isn't a navigation
      const a = (e.target as Element).closest("a, button");
      if (!(a instanceof HTMLAnchorElement) || a.target === "_blank" || a.hasAttribute("download")) return;
      const to = new URL(a.href, location.href);
      if (to.origin !== location.origin || QUIET.test(to.pathname)) return;
      if (to.pathname + to.search === location.pathname + location.search) return;
      markNavPending();
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);
  return null;
}
