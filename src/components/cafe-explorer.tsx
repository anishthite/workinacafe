"use client";

import { Plus, Search, X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { AddCafeDialog } from "@/components/add-cafe-dialog";
import { CafeCard } from "@/components/cafe-card";
import { CafeDetail } from "@/components/cafe-detail";
import { CafeMap, SF_CENTER, type Bounds } from "@/components/cafe-map";
import { Storefront } from "@/components/storefront";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Toggle } from "@/components/ui/toggle";
import { CAFES, FILTERS, QUESTIONS, miles, workScore, type Cafe, type Community, type FilterId } from "@/lib/cafes";
import { closesToday, openState, useNow, type Now } from "@/lib/hours";

const PAGE = 30;
const CENTER = { lng: SF_CENTER[0], lat: SF_CENTER[1] };
const NO_COMMUNITY: Community = { cafes: [], closed: [], checks: {} };
// Mobile sheet heights, as a share of the screen.
const SHEET_STOPS = [28, 55, 86];

const SORTS = [
  { value: "work", label: "Best for work" },
  { value: "near", label: "Nearest" },
  { value: "late", label: "Open latest" },
];
const EVERYWHERE = "All neighborhoods";

const fold = (text: string) => text.normalize("NFKD").replace(/\p{Diacritic}/gu, "").replace(/’/g, "'").toLowerCase();

function matches(cafe: Cafe, filter: FilterId, now: Now | null) {
  switch (filter) {
    case "open":
      return openState(cafe.week, now)?.open === true;
    case "work":
      return cafe.laptops !== "no" && (cafe.work || cafe.laptops === "welcome");
    case "wifi":
      return cafe.wifi === "works" || cafe.wifi === "fast";
    case "outlets":
      return cafe.outlets === "few" || cafe.outlets === "many";
    case "quiet":
      return cafe.noise === "quiet";
    case "outdoor":
      return cafe.outdoor === true;
    case "late":
      return closesToday(cafe.week, now) > 20 * 60;
  }
}

const cafeIdFrom = (pathname: string) => /^\/cafe\/([^/]+)/.exec(pathname)?.[1] ?? null;

export function CafeExplorer() {
  const selectedId = cafeIdFrom(usePathname());
  const router = useRouter();
  const now = useNow();

  const [community, setCommunity] = useState(NO_COMMUNITY);
  const [mine, setMine] = useState<Cafe[]>([]);
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<ReadonlySet<FilterId>>(new Set());
  const [hood, setHood] = useState(EVERYWHERE);
  const [sort, setSort] = useState("work");
  const [shown, setShown] = useState(PAGE);
  const [bounds, setBounds] = useState<Bounds | null>(null);
  const [pending, setPending] = useState<Bounds | null>(null);
  const [area, setArea] = useState<Bounds | null>(null);
  const [here, setHere] = useState<{ lng: number; lat: number } | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [sheet, setSheet] = useState(1);

  const rootRef = useRef<HTMLElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const moreRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ y: number; height: number; moved: boolean } | null>(null);

  useEffect(() => {
    // The map works without this; it only adds what visitors contributed.
    fetch("/api/community")
      .then((response) => (response.ok ? response.json() : Promise.reject(response.status)))
      .then(setCommunity)
      .catch((error) => console.warn("Community data unavailable", error));
  }, []);

  useEffect(() => {
    // Links from the first version of the site looked like /?cafe=osm-node-123-name.
    const legacy = /^osm-(node|way|relation)-(\d+)/.exec(new URLSearchParams(window.location.search).get("cafe") ?? "");
    const cafe = legacy && CAFES.find(({ osm }) => osm === `${legacy[1]}/${legacy[2]}`);
    if (cafe) router.replace(`/cafe/${cafe.id}`);
  }, [router]);

  const cafes = useMemo(() => {
    const closed = new Set(community.closed);
    const approved = new Set(community.cafes.map(({ id }) => id));
    return [...mine.filter(({ id }) => !approved.has(id)), ...community.cafes, ...CAFES]
      .filter(({ id }) => !closed.has(id))
      .map((cafe) => {
        const check = community.checks[cafe.id];
        if (!check) return cafe;
        // What visitors report beats older published notes.
        const answers = Object.fromEntries(QUESTIONS.flatMap((question) => (check[question] ? [[question, check[question]]] : [])));
        return { ...cafe, ...answers };
      });
  }, [community, mine]);

  const hoods = useMemo(() => {
    const counts = new Map<string, number>();
    for (const cafe of cafes) counts.set(cafe.hood, (counts.get(cafe.hood) ?? 0) + 1);
    return [...counts].sort(([a], [b]) => a.localeCompare(b));
  }, [cafes]);

  const origin = here ?? CENTER;
  const visible = useMemo(() => {
    const term = fold(query.trim());
    const found = cafes.filter(
      (cafe) =>
        (hood === EVERYWHERE || cafe.hood === hood) &&
        (!term || fold(`${cafe.name} ${cafe.hood} ${cafe.address}`).includes(term)) &&
        (!bounds || (cafe.lng > bounds.west && cafe.lng < bounds.east && cafe.lat > bounds.south && cafe.lat < bounds.north)) &&
        [...filters].every((filter) => matches(cafe, filter, now)),
    );
    const rank = (cafe: Cafe) =>
      sort === "near" ? 0 : sort === "late" ? -closesToday(cafe.week, now) : -workScore(cafe, community.checks[cafe.id]?.count);
    return found
      .map((cafe) => ({ cafe, rank: rank(cafe), distance: miles(origin, cafe) }))
      .sort((a, b) => a.rank - b.rank || a.distance - b.distance);
  }, [cafes, bounds, community, filters, hood, now, origin, query, sort]);
  const visibleCafes = useMemo(() => visible.map(({ cafe }) => cafe), [visible]);

  const selected = cafes.find(({ id }) => id === selectedId) ?? null;
  const hovered = (hoveredId && cafes.find(({ id }) => id === hoveredId)) || null;
  const filtering = filters.size > 0 || query.trim() !== "" || bounds !== null || hood !== EVERYWHERE;

  /** Any change to what's listed starts again from the top. */
  const refine = (change: () => void) => {
    change();
    setShown(PAGE);
    listRef.current?.scrollTo({ top: 0 });
  };

  useEffect(() => {
    const target = moreRef.current;
    if (!target) return;
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && setShown((count) => count + PAGE), {
      root: listRef.current,
      rootMargin: "600px",
    });
    observer.observe(target);
    return () => observer.disconnect();
  }, [shown, visible.length]);

  const selectCafe = useCallback((id: string) => {
    setHoveredId(null);
    setSheet(1); // Leaves room to see the pin on a phone.
    window.history.pushState(null, "", `/cafe/${id}`);
  }, []);

  const closeCafe = useCallback(() => {
    if (!selectedId) return;
    window.history.pushState(null, "", "/");
    requestAnimationFrame(() => document.getElementById(`card-${selectedId}`)?.focus({ preventScroll: true }));
  }, [selectedId]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"]')) return;
      const typing = event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement;
      if (((event.metaKey || event.ctrlKey) && event.key === "k") || (event.key === "/" && !typing)) {
        event.preventDefault();
        closeCafe();
        // Wait for the list to stop being inert.
        requestAnimationFrame(() => requestAnimationFrame(() => searchRef.current?.focus()));
      }
      if (event.key === "Escape" && !typing) closeCafe();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [closeCafe]);

  const shareCafe = async (cafe: Cafe) => {
    const url = `${window.location.origin}/cafe/${cafe.id}`;
    if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
      await navigator.share({ title: cafe.name, url }).catch(() => {}); // Closing the share sheet rejects.
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copied");
    } catch {
      toast.error("Couldn’t copy the link. You can copy it from the address bar.");
    }
  };

  const clearAll = () =>
    refine(() => {
      setQuery("");
      setFilters(new Set());
      setBounds(null);
      setHood(EVERYWHERE);
    });

  const chooseHood = (name: string) =>
    refine(() => {
      setHood(name);
      setBounds(null);
      setPending(null);
      const members = cafes.filter((cafe) => cafe.hood === name);
      if (!members.length) return;
      const lngs = members.map(({ lng }) => lng);
      const lats = members.map(({ lat }) => lat);
      setArea({ west: Math.min(...lngs), east: Math.max(...lngs), south: Math.min(...lats), north: Math.max(...lats) });
    });

  const setSheetHeight = (height: string) => rootRef.current?.style.setProperty("--sheet", height);
  const dragSheet = {
    onPointerDown: (event: React.PointerEvent<HTMLButtonElement>) => {
      event.currentTarget.setPointerCapture(event.pointerId);
      dragRef.current = { y: event.clientY, height: (SHEET_STOPS[sheet] / 100) * window.innerHeight, moved: false };
    },
    onPointerMove: (event: React.PointerEvent<HTMLButtonElement>) => {
      const drag = dragRef.current;
      if (!drag || !rootRef.current) return;
      const delta = drag.y - event.clientY;
      drag.moved ||= Math.abs(delta) > 4;
      if (!drag.moved) return;
      rootRef.current.dataset.dragging = "true";
      setSheetHeight(`${drag.height + delta}px`);
    },
    onPointerUp: (event: React.PointerEvent<HTMLButtonElement>) => {
      const drag = dragRef.current;
      if (!drag?.moved || !rootRef.current) return;
      const share = ((drag.height + drag.y - event.clientY) / window.innerHeight) * 100;
      const nearest = SHEET_STOPS.reduce((best, stop, index) => (Math.abs(stop - share) < Math.abs(SHEET_STOPS[best] - share) ? index : best), 0);
      delete rootRef.current.dataset.dragging;
      setSheetHeight(`${SHEET_STOPS[nearest]}dvh`);
      setSheet(nearest);
    },
    onPointerCancel: () => {
      dragRef.current = null;
      delete rootRef.current?.dataset.dragging;
      setSheetHeight(`${SHEET_STOPS[sheet]}dvh`);
    },
    onClick: () => {
      const dragged = dragRef.current?.moved;
      dragRef.current = null;
      if (!dragged) setSheet((sheet + 1) % SHEET_STOPS.length);
    },
  };

  return (
    <main
      className="group/app relative h-dvh overflow-hidden"
      data-sheet={sheet}
      ref={rootRef}
      style={{ "--sheet": `${SHEET_STOPS[sheet]}dvh` } as React.CSSProperties}
    >
      <section aria-label="Map of cafés" className="absolute inset-0">
        <CafeMap
          area={area}
          cafes={visibleCafes}
          hovered={hovered}
          now={now}
          onHover={setHoveredId}
          onLocate={(point) => {
            setHere(point);
            setSort("near");
          }}
          onSelect={selectCafe}
          onUserMove={setPending}
          selected={selected}
        />
      </section>

      <div className="absolute top-3 right-3 z-10 flex gap-2">
        <ThemeToggle className="size-11 rounded-full border-0 bg-card shadow-md dark:bg-card" />
        <Button className="h-11 rounded-full px-5 font-semibold shadow-md" onClick={() => setAddOpen(true)}>
          <Plus /> Add a café
        </Button>
      </div>

      {pending && !selected && (
        <div className="pointer-events-none absolute inset-x-0 top-16 z-10 flex justify-center md:top-3 md:left-[464px]">
          <Button
            className="pointer-events-auto h-11 animate-in rounded-full border-0 bg-card px-5 font-semibold shadow-md fade-in-0 slide-in-from-top-2 dark:bg-card"
            onClick={() =>
              refine(() => {
                setBounds(pending);
                setPending(null);
                setHood(EVERYWHERE);
              })
            }
            variant="outline"
          >
            <Search /> Search this area
          </Button>
        </div>
      )}

      <aside
        aria-label="Cafés"
        className="absolute inset-x-0 bottom-0 z-20 flex h-(--sheet) flex-col overflow-hidden rounded-t-3xl bg-card shadow-[0_-6px_28px_rgb(80_45_20/0.18)] transition-[height] duration-300 ease-out group-data-dragging/app:transition-none md:inset-x-auto md:top-3 md:bottom-3 md:left-3 md:h-auto md:w-[440px] md:rounded-3xl md:shadow-[0_10px_40px_rgb(80_45_20/0.2)]"
      >
        <button
          aria-label="Resize the café list"
          className="grid h-6 w-full shrink-0 touch-none place-items-center outline-none focus-visible:bg-accent md:hidden"
          type="button"
          {...dragSheet}
        >
          <span className="h-1 w-10 rounded-full bg-input" />
        </button>

        <div className="relative min-h-0 flex-1">
          <div className="absolute inset-0 overflow-y-auto overscroll-contain" inert={selected !== null} ref={listRef}>
            <header className="px-5 pt-1 md:pt-5">
              <div className="flex items-center gap-2.5">
                <Storefront cafe={{ id: "workina", name: "", work: true }} className="w-11" open />
                <span className="font-heading text-[22px] leading-none">workina.cafe</span>
              </div>
              <h1 className="mt-4 text-[17px] leading-snug text-muted-foreground max-md:sr-only">
                {cafes.length.toLocaleString("en-US")} San Francisco cafés, and what they’re like to work from.
              </h1>

              <div className="relative mt-3 md:mt-4">
                <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-muted-foreground" />
                <Input
                  aria-label="Search cafés"
                  className="h-12 rounded-full bg-background pr-12 pl-11 md:text-base"
                  onChange={(event) => refine(() => setQuery(event.target.value))}
                  placeholder="Name, street or neighborhood"
                  ref={searchRef}
                  value={query}
                />
                {query && (
                  <Button aria-label="Clear search" className="absolute top-1.5 right-1.5 size-9 rounded-full" onClick={() => refine(() => setQuery(""))} size="icon" variant="ghost">
                    <X />
                  </Button>
                )}
              </div>
            </header>

            <div className="sticky top-0 z-10 bg-card pt-3">
              <div aria-label="Filters" className="no-scrollbar flex gap-1.5 overflow-x-auto px-5 pb-1 md:flex-wrap" role="group">
                {FILTERS.map(({ id, label }) => (
                  <Toggle
                    className="h-9 shrink-0 rounded-full border-transparent bg-secondary px-3.5 text-sm font-medium text-secondary-foreground hover:bg-secondary hover:text-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
                    key={id}
                    onPressedChange={(pressed) =>
                      refine(() => {
                        const next = new Set(filters);
                        if (pressed) next.add(id);
                        else next.delete(id);
                        setFilters(next);
                      })
                    }
                    pressed={filters.has(id)}
                    variant="outline"
                  >
                    {label}
                  </Toggle>
                ))}
              </div>
              <div className="flex items-center justify-between gap-1 border-b px-5 py-1.5">
                <p aria-live="polite" className="text-sm font-semibold whitespace-nowrap">
                  {visible.length.toLocaleString("en-US")} {visible.length === 1 ? "café" : "cafés"}
                  {filtering && (
                    <button className="ml-2.5 font-medium text-primary underline-offset-4 hover:underline" onClick={clearAll} type="button">
                      Clear
                    </button>
                  )}
                </p>
                <div className="-mr-2 flex min-w-0">
                  <Select
                    items={[{ value: EVERYWHERE, label: "Anywhere" }, ...hoods.map(([name]) => ({ value: name, label: name }))]}
                    onValueChange={(value) => value && chooseHood(value)}
                    value={hood}
                  >
                    <SelectTrigger aria-label="Neighborhood" className="max-w-36 border-transparent bg-transparent dark:bg-transparent">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent align="end" alignItemWithTrigger={false} className="max-h-80 w-60">
                      <SelectItem className="py-2" value={EVERYWHERE}>
                        {EVERYWHERE}
                      </SelectItem>
                      {hoods.map(([name, count]) => (
                        <SelectItem className="py-2" key={name} value={name}>
                          {name} <span className="text-muted-foreground tabular-nums">{count}</span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select items={SORTS} onValueChange={(value) => value && refine(() => setSort(value))} value={sort}>
                    <SelectTrigger aria-label="Sort" className="border-transparent bg-transparent dark:bg-transparent">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent align="end" alignItemWithTrigger={false}>
                      {SORTS.map(({ value, label }) => (
                        <SelectItem className="py-2" key={value} value={value}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            {visible.length > 0 ? (
              <ul className="grid gap-0.5 p-2.5">
                {visible.slice(0, shown).map(({ cafe, distance }) => (
                  <CafeCard
                    active={hoveredId === cafe.id}
                    cafe={cafe}
                    distance={`${distance.toFixed(1)} mi`}
                    key={cafe.id}
                    now={now}
                    onHover={setHoveredId}
                    onSelect={selectCafe}
                  />
                ))}
              </ul>
            ) : (
              <div className="px-8 py-12 text-center">
                <Storefront cafe={{ id: "empty", name: "" }} className="mx-auto w-40" open={false} />
                <h2 className="mt-4 font-heading text-xl">Nothing matches that</h2>
                <p className="mt-1 text-muted-foreground">Try fewer filters, or add a café you know.</p>
                <div className="mt-5 flex justify-center gap-2">
                  <Button className="h-11 px-4" onClick={clearAll} variant="secondary">
                    Clear filters
                  </Button>
                  <Button className="h-11 px-4" onClick={() => setAddOpen(true)}>
                    Add a café
                  </Button>
                </div>
              </div>
            )}
            {shown < visible.length && <div className="h-10" ref={moreRef} />}

            <footer className="px-5 pt-2 pb-6 text-[13px] leading-relaxed text-muted-foreground">
              <p className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="flex items-center gap-1.5">
                  <span className="size-3 rounded-full bg-[#b5432a]" /> Recommended for work
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-full bg-[#7c4a33] dark:bg-[#e3bd97]" /> Café
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-full bg-[#c9ae97] dark:bg-[#7d6455]" /> Closed right now
                </span>
              </p>
              {filters.size > 0 && <p>Filters only show cafés where we know the answer.</p>}
              <p>
                Distances are from {here ? "you" : "the middle of the city"}. Café data from{" "}
                <a className="underline underline-offset-2" href="https://www.openstreetmap.org/copyright">
                  OpenStreetMap
                </a>
                ,{" "}
                <a className="underline underline-offset-2" href="https://data.sf.gov">
                  DataSF
                </a>{" "}
                and{" "}
                <a className="underline underline-offset-2" href="https://docs.overturemaps.org/attribution/">
                  Overture Maps
                </a>
                .
              </p>
            </footer>
          </div>

          {selected && (
            <div className="absolute inset-0 z-20 animate-in duration-200 ease-out fade-in-0 slide-in-from-right-4" key={selected.id}>
              <CafeDetail
                cafe={selected}
                checks={community.checks[selected.id]}
                now={now}
                onBack={closeCafe}
                onCommunity={setCommunity}
                onShare={() => shareCafe(selected)}
              />
            </div>
          )}
        </div>
      </aside>

      <AddCafeDialog
        cafes={cafes}
        onAdded={(cafe) => {
          setMine((current) => [cafe, ...current]);
          setAddOpen(false);
          selectCafe(cafe.id);
        }}
        onOpenChange={setAddOpen}
        onView={(id) => {
          setAddOpen(false);
          selectCafe(id);
        }}
        open={addOpen}
      />
    </main>
  );
}
