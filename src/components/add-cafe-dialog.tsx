"use client";

import { useState } from "react";
import { toast } from "sonner";

import { MAP_STYLES, MapTint, SF_CENTER } from "@/components/cafe-map";
import { Storefront } from "@/components/storefront";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Map, MapControls, MapMarker, MarkerContent } from "@/components/ui/map";
import { messageOf, post } from "@/lib/api";
import { miles, type Cafe } from "@/lib/cafes";

const EMPTY = { name: "", address: "", site: "", point: null as { lng: number; lat: number } | null };
const STORAGE_KEY = "workinacafe:new-cafe";

function readDraft(): typeof EMPTY {
  try {
    const draft = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    const text = (value: unknown) => (typeof value === "string" ? value : "");
    const point = draft?.point;
    return {
      name: text(draft?.name),
      address: text(draft?.address),
      site: text(draft?.site),
      point: Number.isFinite(point?.lng) && Number.isFinite(point?.lat) ? { lng: point.lng, lat: point.lat } : null,
    };
  } catch {
    return EMPTY;
  }
}

function storeDraft(draft: typeof EMPTY | null) {
  try {
    if (draft) localStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // The form still works when storage is blocked.
  }
}

type Props = { cafes: Cafe[]; onAdded: (cafe: Cafe) => void; onView: (id: string) => void };

function AddCafeForm({ cafes, onAdded, onView }: Props) {
  const [draft, setDraft] = useState(readDraft);
  const [saving, setSaving] = useState(false);

  const update = (change: Partial<typeof EMPTY>) => {
    const next = { ...draft, ...change };
    setDraft(next);
    storeDraft(next);
  };

  const name = draft.name.trim();
  const point = draft.point ?? { lng: SF_CENTER[0], lat: SF_CENTER[1] };
  const matches = name.length > 2 ? cafes.filter((cafe) => cafe.name.toLowerCase().startsWith(name.toLowerCase())).slice(0, 3) : [];
  const missing = [!name && "a name", !draft.address.trim() && "an address", !draft.point && "the pin"].filter(Boolean);

  const submit = async () => {
    setSaving(true);
    const site = draft.site.trim() && !/^https?:/i.test(draft.site) ? `https://${draft.site.trim()}` : draft.site.trim();
    // The nearest café we know tells us the neighborhood.
    const hood = cafes.reduce((best, cafe) => (miles(cafe, point) < miles(best, point) ? cafe : best)).hood;
    const details = { name, address: draft.address.trim(), site, hood, ...point };
    try {
      const { id } = await post<{ id: string }>("/api/cafes", details);
      storeDraft(null);
      onAdded({ ...details, site: site || undefined, id, added: true });
      toast.success("Thanks! Everyone can see it once we’ve checked it.");
    } catch (error) {
      toast.error(messageOf(error));
      setSaving(false);
    }
  };

  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (missing.length === 0) submit();
      }}
    >
      <DialogHeader className="pr-8">
        <DialogTitle className="text-2xl leading-tight">Add a café we missed</DialogTitle>
        <DialogDescription>We check each one before it goes on the map.</DialogDescription>
      </DialogHeader>

      <div className="grid gap-1.5">
        <Label htmlFor="cafe-name">Name</Label>
        <Input autoComplete="off" className="h-11" id="cafe-name" maxLength={80} onChange={(event) => update({ name: event.target.value })} value={draft.name} />
        {matches.length > 0 && (
          <div className="text-sm text-muted-foreground">
            Already here?
            {matches.map((cafe) => (
              <button className="ml-2 font-semibold text-primary underline-offset-4 hover:underline" key={cafe.id} onClick={() => onView(cafe.id)} type="button">
                {cafe.name}, {cafe.address || cafe.hood}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="cafe-address">Street address</Label>
          <Input autoComplete="off" className="h-11" id="cafe-address" maxLength={120} onChange={(event) => update({ address: event.target.value })} value={draft.address} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="cafe-site">Website (optional)</Label>
          <Input autoComplete="off" className="h-11" id="cafe-site" inputMode="url" maxLength={200} onChange={(event) => update({ site: event.target.value })} value={draft.site} />
        </div>
      </div>

      <div className="grid gap-1.5">
        <span className="text-sm font-medium">{draft.point ? "Pin placed. Drag it to adjust." : "Drag the café to its front door"}</span>
        <div className="h-56 overflow-hidden rounded-2xl border">
          <Map center={[point.lng, point.lat]} maxZoom={19} minZoom={10.5} styles={MAP_STYLES} zoom={draft.point ? 15.5 : 12}>
            <MapTint />
            <MapMarker anchor="bottom" draggable latitude={point.lat} longitude={point.lng} onDragEnd={(next) => update({ point: next })}>
              <MarkerContent className="cursor-grab active:cursor-grabbing">
                <div className="rounded-xl border-2 border-primary bg-card p-1 pb-0 shadow-lg">
                  <Storefront cafe={{ id: name || "new", name }} className="w-14" open />
                </div>
              </MarkerContent>
            </MapMarker>
            <MapControls className="top-2 bottom-auto" onLocate={({ longitude, latitude }) => update({ point: { lng: longitude, lat: latitude } })} showLocate />
          </Map>
        </div>
      </div>

      <div className="flex items-center justify-between gap-4">
        <p aria-live="polite" className="text-sm text-muted-foreground">
          {missing.length > 0 && `Still needs ${missing.join(", ")}.`}
        </p>
        <Button className="h-11 px-5" disabled={missing.length > 0 || saving} type="submit">
          {saving ? "Adding…" : "Add café"}
        </Button>
      </div>
    </form>
  );
}

export function AddCafeDialog({ open, onOpenChange, ...props }: Props & { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl p-5 sm:max-w-lg">
        <AddCafeForm {...props} />
      </DialogContent>
    </Dialog>
  );
}
