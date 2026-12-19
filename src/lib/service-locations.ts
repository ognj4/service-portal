// Service locations for the map on the home page.
// WORK IN PROGRESS: for now a fixed sample list. Next step: a ServiceLocation table in the database,
// adding and removing locations in the admin panel, and a real interactive map (OpenStreetMap / Leaflet).
export type ServiceLocation = {
  id: string;
  name: string;
  city: string;
  country: string; // ISO code
  address: string;
  phone: string;
  hours: string;
  lat: number;
  lng: number;
};

export const SAMPLE_SERVICE_LOCATIONS: ServiceLocation[] = [
  {
    id: "bg",
    name: "Servis Kragujevac",
    city: "Kragujevac",
    country: "RS",
    address: "Primer ulica 1",
    phone: "+381 11 000 0000",
    hours: "08–16",
    lat: 44.0167,
    lng: 20.9167,
  },
  {
    id: "ns",
    name: "Servis Novi Sad",
    city: "Novi Sad",
    country: "RS",
    address: "Primer ulica 2",
    phone: "+381 21 000 0000",
    hours: "08–16",
    lat: 45.2671,
    lng: 19.8335,
  },
  {
    id: "ni",
    name: "Servis Niš",
    city: "Niš",
    country: "RS",
    address: "Primer ulica 3",
    phone: "+381 18 000 0000",
    hours: "08–15",
    lat: 43.3209,
    lng: 21.8958,
  },
  {
    id: "lj",
    name: "Servis Ljubljana",
    city: "Ljubljana",
    country: "SI",
    address: "Primer ulica 4",
    phone: "+386 1 000 0000",
    hours: "08–16",
    lat: 46.0569,
    lng: 14.5058,
  },
  {
    id: "zg",
    name: "Servis Zagreb",
    city: "Zagreb",
    country: "HR",
    address: "Primer ulica 5",
    phone: "+385 1 000 0000",
    hours: "08–16",
    lat: 45.815,
    lng: 15.9819,
  },
];

// Area the sample map covers (roughly Slovenia to southern Serbia).
const BOUNDS = { west: 13, east: 23.5, north: 46.8, south: 42.6 };

// Margin around the pins, in percent, so labels at the edge stay inside the map.
const MARGIN = 10;

/** Position on the sample map in percent of its width and height (simple linear projection). */
export function mapPosition(
  lat: number,
  lng: number,
): { x: number; y: number } {
  const clamp = (value: number) => Math.min(1, Math.max(0, value));
  const x = clamp((lng - BOUNDS.west) / (BOUNDS.east - BOUNDS.west));
  const y = clamp((BOUNDS.north - lat) / (BOUNDS.north - BOUNDS.south));
  return {
    x: MARGIN + x * (100 - 2 * MARGIN),
    y: MARGIN + 5 + y * (100 - 2 * MARGIN - 5),
  };
}
