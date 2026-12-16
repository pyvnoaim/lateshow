"use client";

import { Check, ChevronDown, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { markNavPending } from "@/components/NavPending";
import { fieldInputStyles } from "@/components/ui/field";

/** `yours`: one of your services, listed under Yours (the list comes yours first). */
type Option = { value: string; label: string; href: string; yours?: boolean };

const group = "flex h-9 items-end px-3.5 pb-1.5 text-caption font-semibold text-muted";

/**
 * Browse · the page's heading is the service picker ("HBO Max ⌄"): every service in the country (a long list), so
 * the menu opens with a search field on top, yours first. Arrows move, Enter picks, Esc closes. Each pick is a link
 * (the URL holds it). Radix Select can't take a field (its typeahead eats the keys), hence this combobox of its own.
 */
export function ServicePicker({
  options,
  value,
  heading,
  country,
  big = false,
}: {
  options: Option[];
  value: string;
  /** what the heading says, "Comedy on HBO Max" */
  heading: string;
  country: string;
  /** on a backdrop: hero size */
  big?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const id = useId();

  const q = query.trim().toLowerCase();
  const shown = q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options;

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  useEffect(() => {
    list.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const show = () => {
    setQuery("");
    setActive(
      Math.max(
        0,
        options.findIndex((o) => o.value === value),
      ),
    );
    setOpen(true);
  };
  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };
  const pick = (o: Option) => {
    close();
    if (o.value !== value) {
      markNavPending();
      router.push(o.href, { scroll: false });
    }
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") setActive((i) => Math.min(shown.length - 1, i + 1));
    else if (e.key === "ArrowUp") setActive((i) => Math.max(0, i - 1));
    else if (e.key === "Enter" && shown[active]) pick(shown[active]);
    else if (e.key === "Escape") close();
    else return;
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div ref={root} className="relative w-fit max-w-full">
      <h1
        className={`font-extrabold text-balance ${big ? "text-hero leading-display tracking-display max-sm:text-page" : "text-page leading-display tracking-display max-sm:text-section"}`}
      >
        <button
          ref={trigger}
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          data-tip="Pick a service"
          onClick={() => (open ? close() : show())}
          className="group inline-flex press items-center gap-4 rounded-thumb text-left outline-none focus-visible:ring-1 focus-visible:ring-fg/40 max-sm:gap-3"
        >
          {heading}
          <span
            className={`flex size-11 shrink-0 items-center justify-center rounded-full glass transition-colors max-sm:size-10 ${open ? "text-accent" : "text-fg"}`}
          >
            <ChevronDown
              size={20}
              strokeWidth={2.2}
              aria-hidden
              className={`transition-transform ${open ? "rotate-180" : ""}`}
            />
          </span>
        </button>
      </h1>
      {open && (
        <div className="absolute top-full left-0 z-50 mt-3 flex max-h-112 w-80 max-w-full origin-top-left pop flex-col rounded-thumb p-1.5 glass-deep">
          <label className="flex h-11 shrink-0 items-center gap-2.5 px-3.5 text-muted">
            <Search size={16} strokeWidth={2} aria-hidden />
            <input
              autoFocus
              role="combobox"
              aria-label="Find a service"
              aria-expanded
              aria-controls={id}
              aria-activedescendant={shown[active] ? `${id}-${active}` : undefined}
              placeholder="Find a service"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={onKey}
              className={fieldInputStyles}
            />
          </label>
          <ul ref={list} id={id} role="listbox" className="min-h-0 overflow-y-auto">
            {shown.map((o, i) => [
              !q && options[i - 1]?.yours && !o.yours && (
                <li key={`${o.value}-group`} role="presentation" className={group}>
                  All in {country}
                </li>
              ),
              !q && o.yours && !options[i - 1]?.yours && (
                <li key={`${o.value}-group`} role="presentation" className={group}>
                  Yours
                </li>
              ),
              <li
                key={o.value}
                id={`${id}-${i}`}
                role="option"
                aria-selected={o.value === value}
                onPointerMove={() => setActive(i)}
                onClick={() => pick(o)}
                className={`flex h-11 cursor-default items-center justify-between gap-6 rounded-thumb px-3.5 text-label select-none ${i === active ? "bg-fg/10 text-fg" : o.value === value ? "text-fg" : "text-muted"}`}
              >
                <span className="truncate">{o.label}</span>
                {o.value === value && <Check size={16} strokeWidth={2} aria-hidden className="shrink-0 text-accent" />}
              </li>,
            ])}
            {shown.length === 0 && (
              <li className="flex h-11 items-center px-3.5 text-label text-muted">No service called that</li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
