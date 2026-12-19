"use client";

import { Armchair, PlugZap, Volume1, Wifi, type LucideIcon } from "lucide-react";
import { memo } from "react";

import { Storefront } from "@/components/storefront";
import type { Cafe } from "@/lib/cafes";
import { openState, type Now } from "@/lib/hours";
import { cn } from "@/lib/utils";

/** The few facts worth a glance in a list. Only things we know. */
export function highlights(cafe: Cafe) {
  const items: { icon: LucideIcon; label: string }[] = [];
  if (cafe.wifi) {
    items.push({ icon: Wifi, label: { none: "No Wi-Fi", slow: "Slow Wi-Fi", works: "Wi-Fi", fast: "Fast Wi-Fi" }[cafe.wifi] });
  }
  if (cafe.outlets) {
    items.push({ icon: PlugZap, label: { none: "No outlets", few: "Few outlets", many: "Lots of outlets" }[cafe.outlets] });
  }
  if (cafe.noise === "quiet") items.push({ icon: Volume1, label: "Quiet" });
  if (cafe.outdoor) items.push({ icon: Armchair, label: "Outdoor seats" });
  return items.slice(0, 3);
}

export function OpenLabel({ cafe, now }: { cafe: Cafe; now: Now | null }) {
  const state = openState(cafe.week, now);
  if (!state) return null;
  return <span className={state.open ? "font-semibold text-open" : "text-muted-foreground"}>{state.label}</span>;
}

export const CafeCard = memo(function CafeCard({
  cafe,
  now,
  distance,
  active,
  onHover,
  onSelect,
}: {
  cafe: Cafe;
  now: Now | null;
  distance: string;
  active: boolean;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
}) {
  const facts = highlights(cafe);
  const hasHours = cafe.week && now;

  return (
    <li>
      <a
        className={cn(
          "flex gap-4 rounded-2xl p-2.5 outline-none transition-colors duration-150 focus-visible:ring-3 focus-visible:ring-ring/50",
          active && "bg-accent",
        )}
        href={`/cafe/${cafe.id}`}
        id={`card-${cafe.id}`}
        onClick={(event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey) return;
          event.preventDefault();
          onSelect(cafe.id);
        }}
        onMouseEnter={() => onHover(cafe.id)}
        onMouseLeave={() => onHover(null)}
      >
        <span className="h-[84px] w-[104px] shrink-0 overflow-hidden rounded-xl bg-secondary px-1 pt-1.5">
          <Storefront cafe={cafe} className="w-full" open={openState(cafe.week, now)?.open ?? null} />
        </span>
        <span className="grid min-w-0 flex-1 content-center gap-0.5">
          <span className="truncate font-heading text-[17px] leading-snug">{cafe.name}</span>
          <span className="truncate text-[13px] text-muted-foreground">
            {cafe.hood}, {distance}
          </span>
          {hasHours && (
            <span className="truncate text-[13px]">
              <OpenLabel cafe={cafe} now={now} />
            </span>
          )}
          {facts.length > 0 && (
            <span className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[13px]">
              {facts.map(({ icon: Icon, label }) => (
                <span className="flex items-center gap-1" key={label}>
                  <Icon aria-hidden="true" className="size-3.5 text-primary" />
                  {label}
                </span>
              ))}
            </span>
          )}
        </span>
      </a>
    </li>
  );
});
