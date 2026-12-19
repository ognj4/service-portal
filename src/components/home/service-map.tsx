"use client";
// Home page: service locations on a map, with a table of the same services below.
// WORK IN PROGRESS: the map is a simple drawn preview with sample pins (src/lib/service-locations.ts).
// A click on a pin or a table row highlights the same service in both places.
// Planned: real map (OpenStreetMap / Leaflet), locations from the database, adding and removing them in the admin panel.
import { useState } from "react";
import { Construction, MapPin } from "lucide-react";
import { useT } from "@/lib/i18n/client";
import { mapPosition, type ServiceLocation } from "@/lib/service-locations";
import { telHref } from "@/lib/support-phones";
import { cn } from "@/lib/utils";

export function ServiceMap({ locations }: { locations: ServiceLocation[] }) {
  const t = useT();
  const [selected, setSelected] = useState<string | null>(null);
  const toggle = (id: string) => setSelected((current) => (current === id ? null : id));

  return (
    <section aria-labelledby="service-map-title" className="grid gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="service-map-title" className="text-lg font-semibold">
          {t("Service locations")}
        </h2>
        <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
          <Construction className="size-3.5" aria-hidden />
          {t("Work in progress")}
        </span>
        <p className="basis-full text-sm text-muted-foreground">
          {t("Map preview with sample locations. The interactive map and managing locations in the admin panel are coming soon.")}
        </p>
      </div>

      <div className="relative h-72 w-full overflow-hidden rounded-2xl border bg-gradient-to-br from-sky-50 via-stone-50 to-emerald-50 shadow-sm sm:h-80">
        {/* Grid in place of map tiles (preview only). */}
        <div
          className="absolute inset-0 opacity-60"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgb(0 0 0 / 0.05) 1px, transparent 1px), linear-gradient(to bottom, rgb(0 0 0 / 0.05) 1px, transparent 1px)",
            backgroundSize: "40px 40px",
          }}
          aria-hidden
        />
        {locations.map((location) => {
          const { x, y } = mapPosition(location.lat, location.lng);
          const active = selected === location.id;
          return (
            <button
              key={location.id}
              type="button"
              onClick={() => toggle(location.id)}
              aria-pressed={active}
              className="group absolute flex -translate-x-1/2 -translate-y-full flex-col items-center"
              style={{ left: `${x}%`, top: `${y}%` }}
            >
              <span
                className={cn(
                  "mb-0.5 rounded-md border bg-card px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap shadow-sm transition",
                  active ? "border-primary text-primary" : "text-foreground group-hover:border-primary",
                )}
              >
                {location.city}
              </span>
              <MapPin
                className={cn("size-7 drop-shadow transition", active ? "fill-primary text-primary-foreground" : "fill-primary/80 text-white group-hover:scale-110")}
                aria-hidden
              />
            </button>
          );
        })}
      </div>

      <div className="overflow-x-auto rounded-xl border bg-card shadow-sm">
        <table className="w-full text-left text-sm whitespace-nowrap">
          <thead className="border-b bg-muted/50 text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="px-4 py-2 font-medium">{t("Service")}</th>
              <th scope="col" className="px-4 py-2 font-medium">{t("City")}</th>
              <th scope="col" className="px-4 py-2 font-medium">{t("Address")}</th>
              <th scope="col" className="px-4 py-2 font-medium">{t("Phone")}</th>
              <th scope="col" className="px-4 py-2 font-medium">{t("Working hours")}</th>
            </tr>
          </thead>
          <tbody>
            {locations.map((location) => (
              <tr
                key={location.id}
                onClick={() => toggle(location.id)}
                className={cn(
                  "cursor-pointer border-b transition last:border-0 hover:bg-muted/40",
                  selected === location.id && "bg-accent hover:bg-accent",
                )}
              >
                <td className="px-4 py-2 font-medium">{location.name}</td>
                <td className="px-4 py-2">
                  {location.city} <span className="text-muted-foreground">({location.country})</span>
                </td>
                <td className="px-4 py-2 text-muted-foreground">{location.address}</td>
                <td className="px-4 py-2 whitespace-nowrap">
                  <a href={telHref(location.phone)} onClick={(event) => event.stopPropagation()} className="hover:text-primary hover:underline">
                    {location.phone}
                  </a>
                </td>
                <td className="px-4 py-2 whitespace-nowrap text-muted-foreground">{location.hours}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
