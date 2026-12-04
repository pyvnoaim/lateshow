"use client";

import { useRouter } from "next/navigation";
import { Select } from "@/components/ui/Select";

/** Browse · one service's library: a dropdown of every service in the country, each a link (the URL holds it). */
export function ServicePicker({
  options,
  value,
}: {
  options: { value: string; label: string; href: string }[];
  value: string;
}) {
  const router = useRouter();
  return (
    <Select
      label="Streaming service"
      value={value}
      options={options}
      onChange={(v) => router.push(options.find((o) => o.value === v)?.href ?? "/search", { scroll: false })}
    />
  );
}
