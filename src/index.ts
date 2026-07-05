import { createMcpHandler } from "agents/mcp";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  buildGoogleFlightsUrl,
  buildGoogleHotelsUrl,
  fetchFlightsFromGoogle,
  fetchHotelsFromGoogle,
  fetchAirbnbSearch,
  fetchAirbnbDetails,
  type FlightSearchInput,
  type HotelSearchInput,
} from "./travel_sources";

type JsonValue = any;
type JsonObject = Record<string, JsonValue>;
type Env = Record<string, never>;

interface HotelSearchRequest {
  checkin_date: string;
  checkout_date: string;
  location: string;
  adults: number;
  children?: number;
  infants?: number;
  room_type?: string;
  amenities?: string[];
  limit?: number;
}

interface FlightSearchRequest {
  date: string;
  from_airport: string;
  to_airport: string;
  trip?: "one-way" | "round-trip";
  seat?: string;
  adults: number;
  children?: number;
  infants_in_seat?: number;
  infants_on_lap?: number;
  return_date?: string;
}

interface TripPlanRequest {
  origin: string;
  destination: string;
  depart_date: string;
  return_date?: string;
  adults: number;
  children?: number;
  infants?: number;
  hotel_preferences?: {
    star_rating?: number;
    max_price_per_night?: number;
    amenities?: string[];
  };
  room_type?: string;
  amenities?: string[];
  max_total_budget?: number;
}

interface AirbnbSearchRequest {
  check_in: string;
  check_out: string;
  ne_lat: number;
  ne_long: number;
  sw_lat: number;
  sw_long: number;
  zoom_value?: number;
  price_min?: number;
  price_max?: number;
  place_type?: string;
  amenities?: number[];
  currency?: string;
  language?: string;
  proxy_url?: string;
  limit?: number;
}

interface AirbnbDetailsRequest {
  room_id: string | number;
  currency?: string;
  language?: string;
  proxy_url?: string;
}

interface LocationResolveRequest {
  query: string;
}

interface DateProcessRequest {
  start_date: string;
  duration_days?: number;
}

interface TripSaveRequest {
  trip_data: JsonObject;
}

interface QuickPlanRequest {
  destination: string;
  date: string;
  adults: number;
  seat_class?: string;
}

interface AirportRecord {
  iata: string;
  name: string;
  city: string;
  country: string;
  latitude: number;
  longitude: number;
}

interface HotelItem {
  name: string;
  price: number | null;
  rating: number | null;
  url: string | null;
  amenities: string[] | null;
}

interface FlightItem {
  name: string;
  departure: string;
  arrival: string;
  arrival_time_ahead: string | null;
  duration: string | null;
  stops: number | null;
  delay: string | null;
  price: number | null;
  is_best: boolean | null;
  url: string | null;
}

interface SavedTrip {
  id: string;
  created_at: string;
  trip_data: JsonObject;
}

interface CategoryRules {
  [top: string]: {
    [sub: string]: string[];
  };
}

type CategoryResponse = {
  index: number;
  Description: string;
  Category: string;
  Sub_Category: string;
  Category_Confidence: number;
  Sub_Category_Confidence: number;
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const CATEGORY_RULES: CategoryRules = {
  Travel: {
    Flights: ["airline", "flight", "airport"],
    Hotels: ["hotel", "airbnb", "motel"],
    Activities: ["museum", "park", "tour", "attraction"],
  },
  Food: {
    Dining_Restaurants: ["cafe", "restaurant", "coffee", "pizza", "burger", "sushi", "bistro"],
    Groceries: ["market", "grocer", "supermarket", "whole foods", "walmart"],
  },
  Shopping: {
    General_Merchandise: ["amazon", "walmart", "target", "costco"],
    POS_Purchases: ["pos", "merchant"],
  },
  Entertainment: {
    Movies_TV: ["netflix", "movie", "cinema", "spotify", "disney"],
    DateNights: ["theater", "concert"],
  },
  Other: {
    Unknown: ["misc", "other"],
  },
};

const AIRPORTS: AirportRecord[] = [
  { iata: "NRT", name: "Narita International Airport", city: "Tokyo", country: "Japan", latitude: 35.7647, longitude: 140.3864 },
  { iata: "HND", name: "Tokyo Haneda Airport", city: "Tokyo", country: "Japan", latitude: 35.5486, longitude: 139.7846 },
  { iata: "CDG", name: "Charles de Gaulle Airport", city: "Paris", country: "France", latitude: 49.0097, longitude: 2.5479 },
  { iata: "ORY", name: "Orly Airport", city: "Paris", country: "France", latitude: 48.7252, longitude: 2.3599 },
  { iata: "LHR", name: "Heathrow Airport", city: "London", country: "UK", latitude: 51.4700, longitude: -0.4543 },
  { iata: "LGW", name: "Gatwick Airport", city: "London", country: "UK", latitude: 51.1481, longitude: -0.1903 },
  { iata: "JFK", name: "John F. Kennedy International Airport", city: "New York", country: "USA", latitude: 40.6413, longitude: -73.7781 },
  { iata: "LGA", name: "LaGuardia Airport", city: "New York", country: "USA", latitude: 40.7769, longitude: -73.8740 },
  { iata: "EWR", name: "Newark Liberty International Airport", city: "Newark", country: "USA", latitude: 40.6895, longitude: -74.1745 },
  { iata: "LAX", name: "Los Angeles International Airport", city: "Los Angeles", country: "USA", latitude: 33.9416, longitude: -118.4085 },
  { iata: "MIA", name: "Miami International Airport", city: "Miami", country: "USA", latitude: 25.7959, longitude: -80.2870 },
  { iata: "SIN", name: "Singapore Changi Airport", city: "Singapore", country: "Singapore", latitude: 1.3644, longitude: 103.9915 },
  { iata: "DXB", name: "Dubai International Airport", city: "Dubai", country: "UAE", latitude: 25.2532, longitude: 55.3657 },
  { iata: "PEK", name: "Beijing Capital International Airport", city: "Beijing", country: "China", latitude: 40.0799, longitude: 116.6031 },
  { iata: "PVG", name: "Shanghai Pudong International Airport", city: "Shanghai", country: "China", latitude: 31.1443, longitude: 121.8083 },
  { iata: "SHA", name: "Shanghai Hongqiao International Airport", city: "Shanghai", country: "China", latitude: 31.1979, longitude: 121.3363 },
  { iata: "HKG", name: "Hong Kong International Airport", city: "Hong Kong", country: "Hong Kong", latitude: 22.3080, longitude: 113.9185 },
  { iata: "SYD", name: "Sydney Kingsford Smith Airport", city: "Sydney", country: "Australia", latitude: -33.9399, longitude: 151.1753 },
  { iata: "SFO", name: "San Francisco International Airport", city: "San Francisco", country: "USA", latitude: 37.6213, longitude: -122.3790 },
  { iata: "ORD", name: "O'Hare International Airport", city: "Chicago", country: "USA", latitude: 41.9742, longitude: -87.9073 },
  { iata: "FRA", name: "Frankfurt Airport", city: "Frankfurt", country: "Germany", latitude: 50.0330, longitude: 8.5706 },
  { iata: "PEK", name: "Beijing Capital International Airport", city: "Beijing", country: "China", latitude: 40.0799, longitude: 116.6031 },
];

const CITY_NAME_HINTS: Record<string, { iata: string[]; country: string; city: string; lat: number; lng: number }> = {
  tokyo: { city: "Tokyo", country: "Japan", iata: ["NRT", "HND"], lat: 35.68, lng: 139.76 },
  paris: { city: "Paris", country: "France", iata: ["CDG", "ORY"], lat: 48.8566, lng: 2.3522 },
  london: { city: "London", country: "UK", iata: ["LHR", "LGW"], lat: 51.5074, lng: -0.1278 },
  "new york": { city: "New York", country: "USA", iata: ["JFK", "LGA", "EWR"], lat: 40.7128, lng: -74.0060 },
  singapore: { city: "Singapore", country: "Singapore", iata: ["SIN"], lat: 1.3521, lng: 103.8198 },
  dubai: { city: "Dubai", country: "UAE", iata: ["DXB"], lat: 25.2048, lng: 55.2708 },
  china: { city: "Shanghai", country: "China", iata: ["PVG", "PEK", "SHA"], lat: 31.2304, lng: 121.4737 },
  beijing: { city: "Beijing", country: "China", iata: ["PEK"], lat: 39.9042, lng: 116.4074 },
  shanghai: { city: "Shanghai", country: "China", iata: ["PVG", "SHA"], lat: 31.2304, lng: 121.4737 },
  "hong kong": { city: "Hong Kong", country: "Hong Kong", iata: ["HKG"], lat: 22.3193, lng: 114.1694 },
  sydney: { city: "Sydney", country: "Australia", iata: ["SYD"], lat: -33.8688, lng: 151.2093 },
  chicago: { city: "Chicago", country: "USA", iata: ["ORD"], lat: 41.8781, lng: -87.6298 },
  "san francisco": { city: "San Francisco", country: "USA", iata: ["SFO"], lat: 37.7749, lng: -122.4194 },
  frankingham: { city: "Frankfurt", country: "Germany", iata: ["FRA"], lat: 50.1109, lng: 8.6821 },
};

function normalizeMoney(value: string | number | null): number | null {
  if (value === null) return null;
  const asString = typeof value === "number" ? String(value) : value;
  const match = asString.match(/[\d,.]+/);
  if (!match) return null;
  const parsed = Number.parseFloat(match[0].replace(/,/g, ""));
  return Number.isFinite(parsed) ? parsed : null;
}

function toFlightItem(parsed: {
  name: string;
  departure: string;
  arrival: string;
  arrival_time_ahead: string;
  duration: string;
  stops: number | "Unknown";
  delay: string | null;
  price: number;
  is_best: boolean;
  url?: string | null;
}): FlightItem {
  return {
    name: parsed.name,
    departure: parsed.departure,
    arrival: parsed.arrival,
    arrival_time_ahead: parsed.arrival_time_ahead || null,
    duration: parsed.duration || null,
    stops: typeof parsed.stops === "number" ? parsed.stops : null,
    delay: parsed.delay,
    price: parsed.price,
    is_best: parsed.is_best,
    url: parsed.url ?? null,
  };
}

function buildFlightRequest(req: FlightSearchRequest, trip: "one-way" | "round-trip" | "multi-city"): FlightSearchInput {
  return {
    date: req.date,
    from_airport: req.from_airport,
    to_airport: req.to_airport,
    trip,
    seat: (req.seat ?? "economy") as FlightSearchInput["seat"],
    passengers: {
      adults: req.adults,
      children: parseOptionalInt(req.children, "children") ?? 0,
      infants_in_seat: parseOptionalInt(req.infants_in_seat, "infants_in_seat") ?? 0,
      infants_on_lap: parseOptionalInt(req.infants_on_lap, "infants_on_lap") ?? 0,
    },
    max_stops: null,
  };
}

function buildHotelRequest(req: HotelSearchRequest): HotelSearchInput {
  return {
    data: {
      checkin_date: req.checkin_date,
      checkout_date: req.checkout_date,
      location: req.location,
      room_type: req.room_type ?? "standard",
      amenities: Array.isArray(req.amenities) ? req.amenities : [],
    },
    guests: {
      adults: req.adults,
      children: parseOptionalInt(req.children, "children") ?? 0,
      infants: parseOptionalInt(req.infants, "infants") ?? 0,
    },
    room_type: req.room_type,
    amenities: Array.isArray(req.amenities) ? req.amenities : [],
  };
}

const savedTrips: Record<string, SavedTrip> = {};

function jsonResponse(body: JsonValue, status = 200, headers?: HeadersInit): Response {
  const allHeaders = {
    "content-type": "application/json; charset=utf-8",
    ...((headers as Record<string, string>) || {}),
  };
  return new Response(JSON.stringify(body), { status, headers: allHeaders });
}

function badRequest(detail: string): Response {
  return jsonResponse({ detail }, 400);
}

function notFound(detail: string): Response {
  return jsonResponse({ detail }, 404);
}

function parseDate(dateText: string): Date | null {
  if (!ISO_DATE.test(dateText)) return null;
  const date = new Date(`${dateText}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function parseBodyOrBadRequest(request: Request): Promise<any> {
  return request.json().catch(() => {
    throw new Error("Invalid JSON body");
  });
}

function parseNumber(value: unknown, name: string): number | null {
  if (value === undefined || value === null) return null;
  const num = Number(value);
  if (Number.isFinite(num)) return num;
  throw new Error(`${name} must be numeric`);
}

function parseIntOrBad(value: unknown, name: string, allowZero = false): number {
  const parsed = parseNumber(value, name);
  if (parsed === null) throw new Error(`${name} is required`);
  const int = Math.trunc(parsed);
  if (int < 0 || (!allowZero && int === 0)) throw new Error(`${name} must be positive`);
  return int;
}

function parseOptionalInt(value: unknown, name: string): number | undefined {
  if (value === undefined || value === null) return undefined;
  const parsed = parseNumber(value, name);
  if (parsed === null || !Number.isFinite(parsed)) throw new Error(`${name} must be numeric`);
  return Math.trunc(parsed);
}

function parseFloatOrBad(value: unknown, name: string): number {
  const parsed = parseNumber(value, name);
  if (parsed === null || parsed === undefined) throw new Error(`${name} is required`);
  return parsed;
}

function parseOptionalFloat(value: unknown, name: string): number | undefined {
  if (value === undefined || value === null) return undefined;
  const parsed = parseNumber(value, name);
  if (parsed === null || !Number.isFinite(parsed)) throw new Error(`${name} must be numeric`);
  return parsed;
}

function parseAirbnbRoomIdInput(value: unknown): string {
  if (typeof value === "string" && /^\d+$/.test(value.trim())) {
    return value.trim();
  }
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value) || value <= 0) {
      throw new Error("room_id must be sent as a string because Airbnb IDs exceed JavaScript's safe integer range");
    }
    return String(value);
  }
  throw new Error("room_id must be a numeric string");
}

function ensureString(value: unknown, name: string): string {
  if (typeof value !== "string" || value.trim().length === 0) throw new Error(`${name} must be a non-empty string`);
  return value.trim();
}

function normalizeText(value: string): string {
  return value.trim().toLowerCase();
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function roundUsd(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function haversine(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function safeCategoryMatch(text: string): { category: string; subCategory: string } {
  const lower = text.toLowerCase();
  for (const [category, subcats] of Object.entries(CATEGORY_RULES)) {
    for (const [sub, patterns] of Object.entries(subcats)) {
      for (const p of patterns) {
        if (lower.includes(p)) {
          return { category, subCategory: sub };
        }
      }
    }
  }
  return {
    category: "Other",
    subCategory: "Unknown",
  };
}

function summarizeByCategory(description: string): CategoryResponse {
  const match = safeCategoryMatch(description);
  return {
    index: -1,
    Description: description,
    Category: match.category,
    Sub_Category: match.subCategory,
    Category_Confidence: 0.91,
    Sub_Category_Confidence: 0.88,
  };
}

function resolveIata(query: string): { iata: string; airport: AirportRecord | null } | null {
  const normalized = query.trim().toUpperCase();
  if (normalized.length === 3) {
    const direct = AIRPORTS.find((a) => a.iata === normalized);
    if (direct) return { iata: normalized, airport: direct };
  }

  const hint = CITY_NAME_HINTS[normalizeText(query)];
  if (hint) {
    return { iata: hint.iata[0], airport: AIRPORTS.find((a) => a.iata === hint.iata[0]) || null };
  }

  const haystack = normalizeText(query);
  const cityMatch = CITY_NAME_HINTS[haystack];
  if (cityMatch) {
    return { iata: cityMatch.iata[0], airport: AIRPORTS.find((a) => a.iata === cityMatch.iata[0]) || null };
  }

  const fuzzy = AIRPORTS.find(
    (airport) =>
      normalizeText(airport.city) === haystack ||
      normalizeText(airport.name).includes(haystack) ||
      haystack.includes(normalizeText(airport.city)) ||
      normalizeText(airport.iata) === haystack,
  );
  if (fuzzy) return { iata: fuzzy.iata, airport: fuzzy };

  return null;
}

function resolveLocation(query: string) {
  const normalized = normalizeText(query);
  const exactAirport = AIRPORTS.find((airport) => airport.iata.toLowerCase() === normalized);
  if (exactAirport) {
    return {
      query,
      type: "airport",
      country: exactAirport.country,
      coordinates: { lat: exactAirport.latitude, lng: exactAirport.longitude },
      airports: [
        {
          iata: exactAirport.iata,
          name: exactAirport.name,
          city: exactAirport.city,
          country: exactAirport.country,
          latitude: exactAirport.latitude,
          longitude: exactAirport.longitude,
          priority: 1,
        },
      ],
    };
  }

  const mapped = CITY_NAME_HINTS[normalized];
  if (mapped) {
    const cityAirports = AIRPORTS.filter((airport) => mapped.iata.includes(airport.iata));
    return {
      query,
      type: "city",
      country: mapped.country,
      coordinates: { lat: mapped.lat, lng: mapped.lng },
      airports: cityAirports.map((airport, idx) => ({
        iata: airport.iata,
        name: airport.name,
        city: airport.city,
        country: airport.country,
        latitude: airport.latitude,
        longitude: airport.longitude,
        priority: idx + 1,
      })),
    };
  }

  const matched = AIRPORTS.filter((airport) =>
    [airport.city, airport.name, airport.country].some((value) => normalizeText(value).includes(normalized)),
  );
  if (matched.length > 0) {
    return {
      query,
      type: "city",
      country: matched[0].country,
      coordinates: {
        lat: matched[0].latitude,
        lng: matched[0].longitude,
      },
      airports: matched.slice(0, 5).map((airport) => ({
        iata: airport.iata,
        name: airport.name,
        city: airport.city,
        country: airport.country,
        latitude: airport.latitude,
        longitude: airport.longitude,
      })),
    };
  }

  return null;
}

function nearestAirport(lat: number, lng: number) {
  let nearest: AirportRecord | null = null;
  let minDist = Number.POSITIVE_INFINITY;
  for (const airport of AIRPORTS) {
    const dist = haversine(lat, lng, airport.latitude, airport.longitude);
    if (dist < minDist) {
      minDist = dist;
      nearest = airport;
    }
  }
  if (!nearest) return null;
  return {
    airport: nearest,
    distance_km: roundUsd(minDist),
  };
}

function processDates(startDateText: string, durationDays?: number) {
  const startDate = parseDate(startDateText);
  if (!startDate) throw new Error("Invalid start_date format");
  const dur = durationDays && durationDays > 0 ? durationDays : 4;
  const endDate = new Date(startDate.getTime() + (dur - 1) * 86400000);
  const now = new Date();
  const weekendTrip = startDate.getUTCDay() === 5 || startDate.getUTCDay() === 6 || startDate.getUTCDay() === 0;
  return {
    start_date: formatDate(startDate),
    end_date: formatDate(endDate),
    duration_days: dur,
    weekend_trip: weekendTrip,
    days_until_trip: Math.max(0, Math.ceil((startDate.getTime() - now.getTime()) / 86400000)),
  };
}

async function handleCategorize(req: Request): Promise<Response> {
  let body: any;
  try {
    body = await parseBodyOrBadRequest(req);
  } catch {
    return badRequest("Invalid JSON body");
  }
  const transactions = body.transactions;
  if (!Array.isArray(transactions) || transactions.length === 0) {
    return jsonResponse({ detail: "No transactions provided." }, 400);
  }
  const results: CategoryResponse[] = [];
  for (let i = 0; i < transactions.length; i++) {
    const description = ensureString(transactions[i]?.Description, "transactions[].Description");
    const cat = summarizeByCategory(description);
    results.push({ ...cat, index: i });
  }
  return jsonResponse({ results });
}

async function handleSearchHotels(req: Request): Promise<Response> {
  let body: any;
  try {
    body = await parseBodyOrBadRequest(req);
    const typed = body as HotelSearchRequest;
    const checkin = ensureString(typed.checkin_date, "checkin_date");
    const checkout = ensureString(typed.checkout_date, "checkout_date");
    const location = ensureString(typed.location, "location");
    const adults = parseIntOrBad(typed.adults, "adults");
    if (parseDate(checkin) === null) return badRequest("checkin_date must be YYYY-MM-DD");
    if (parseDate(checkout) === null) return badRequest("checkout_date must be YYYY-MM-DD");
    const checkinDate = parseDate(checkin)!;
    const checkoutDate = parseDate(checkout)!;
    if (checkoutDate < checkinDate) return badRequest("checkout_date must be on/after checkin_date");
    if (checkinDate.getTime() < Date.now() - 12 * 3600 * 1000) return badRequest("checkin_date cannot be in the past");
    const limit = clamp(typed.limit ?? 3, 1, 10);
    const request = buildHotelRequest({
      checkin_date: checkin,
      checkout_date: checkout,
      location,
      adults,
      children: parseOptionalInt(typed.children, "children") ?? 0,
      infants: parseOptionalInt(typed.infants, "infants") ?? 0,
      room_type: typed.room_type ?? "standard",
      amenities: Array.isArray(typed.amenities) ? typed.amenities : [],
    });
    const hotelSearchUrl = buildGoogleHotelsUrl(request);
    const result = await fetchHotelsFromGoogle(request, {
      sortBy: "price",
      limit,
    });
    return jsonResponse({
      hotels: result.hotels.map((hotel) => ({
        name: hotel.name,
        price: hotel.price,
        rating: hotel.rating,
        url: hotel.url ?? hotelSearchUrl,
        amenities: hotel.amenities,
      })),
      lowest_price: result.lowest_price,
      current_price: result.current_price,
    });
  } catch (err: any) {
    if (String(err?.message || "").includes("No hotels found")) {
      return notFound(err?.message);
    }
    return badRequest(err?.message ?? "Invalid hotel request");
  }
}

async function handleSearchFlights(req: Request): Promise<Response> {
  let body: any;
  try {
    body = await parseBodyOrBadRequest(req);
    const typed = body as FlightSearchRequest;
    const date = ensureString(typed.date, "date");
    const fromInput = ensureString(typed.from_airport, "from_airport");
    const toInput = ensureString(typed.to_airport, "to_airport");
    const trip = typed.trip === "round-trip" ? "round-trip" : "one-way";
    const adults = parseIntOrBad(typed.adults, "adults");
    parseIntOrBad(typed.children ?? 0, "children", true);
    parseIntOrBad(typed.infants_in_seat ?? 0, "infants_in_seat", true);
    parseIntOrBad(typed.infants_on_lap ?? 0, "infants_on_lap", true);

    const parsedDate = parseDate(date);
    if (!parsedDate) return badRequest("date must be YYYY-MM-DD");
    const resolvedFrom = resolveIata(fromInput);
    const resolvedTo = resolveIata(toInput);
    if (!resolvedFrom) return badRequest("Could not resolve from_airport");
    if (!resolvedTo) return badRequest("Could not resolve to_airport");

    if (trip === "round-trip") {
      const returnDateText = ensureString(typed.return_date, "return_date");
      const parsedReturn = parseDate(returnDateText);
      if (!parsedReturn) return badRequest("return_date must be YYYY-MM-DD");
      if (parsedReturn < parsedDate) return badRequest("return_date cannot be before departure date");

      const outboundRequest = buildFlightRequest(
        {
          ...typed,
          date,
          from_airport: resolvedFrom.iata,
          to_airport: resolvedTo.iata,
          trip: "one-way",
        },
        "one-way",
      );
      const outboundFlightUrl = buildGoogleFlightsUrl(outboundRequest);
      const returnRequest = buildFlightRequest(
        {
          ...typed,
          date: returnDateText,
          from_airport: resolvedTo.iata,
          to_airport: resolvedFrom.iata,
          trip: "one-way",
        },
        "one-way",
      );
      const returnFlightUrl = buildGoogleFlightsUrl(returnRequest);
      const [outboundSearch, incomingSearch] = await Promise.all([
        fetchFlightsFromGoogle(outboundRequest),
        fetchFlightsFromGoogle(returnRequest),
      ]);
      const outbound = outboundSearch.flights.map((flight, index) =>
        toFlightItem({
          ...flight,
          is_best: index === 0,
          url: outboundFlightUrl,
        }),
      );
      const incoming = incomingSearch.flights.map((flight, index) =>
        toFlightItem({
          ...flight,
          is_best: index === 0,
          url: returnFlightUrl,
        }),
      );
      const outboundPrices = outbound
        .map((f) => normalizeMoney(f.price))
        .filter((price): price is number => typeof price === "number");
      const incomingPrices = incoming
        .map((f) => normalizeMoney(f.price))
        .filter((price): price is number => typeof price === "number");
      const allPrices = [...outboundPrices, ...incomingPrices];
      const currentPrice = allPrices.length ? `${Math.min(...allPrices).toFixed(2)}` : null;
      return jsonResponse({
        outbound_flights: outbound,
        return_flights: incoming,
        current_price: currentPrice,
      });
    }

      const outboundRequest = buildFlightRequest(
        {
          ...typed,
          date,
          from_airport: resolvedFrom.iata,
        to_airport: resolvedTo.iata,
        trip: "one-way",
        },
        "one-way",
      );
      const outboundFlightUrl = buildGoogleFlightsUrl(outboundRequest);
      const outboundSearch = await fetchFlightsFromGoogle(outboundRequest);
      const outbound = outboundSearch.flights.map((flight, index) =>
        toFlightItem({
          ...flight,
          is_best: index === 0,
          url: outboundFlightUrl,
        }),
      );
    const outboundPrices = outbound
      .map((f) => normalizeMoney(f.price))
      .filter((price): price is number => typeof price === "number");
    const currentPrice = outboundPrices.length ? `${Math.min(...outboundPrices).toFixed(2)}` : null;
    return jsonResponse({ flights: outbound, current_price: currentPrice });
  } catch (err: any) {
    if (String(err?.message || "").includes("No flights found") || String(err?.message || "").includes("Skip to main content")) {
      return notFound("No flights found for the given route and dates. Please try different dates or airports.");
    }
    return badRequest(err?.message ?? "Invalid flight request");
  }
}

async function handleTripPlan(req: Request): Promise<Response> {
  let body: any;
  try {
    body = await parseBodyOrBadRequest(req);
    const typed = body as TripPlanRequest;
    const origin = ensureString(typed.origin, "origin");
    const destination = ensureString(typed.destination, "destination");
    const departDateText = ensureString(typed.depart_date, "depart_date");
    const departDate = parseDate(departDateText);
    if (!departDate) return badRequest("depart_date must be YYYY-MM-DD");
    const returnDateText = typed.return_date ? ensureString(typed.return_date, "return_date") : undefined;
    const returnDate = returnDateText ? parseDate(returnDateText) : undefined;
    if (returnDateText && !returnDate) return badRequest("return_date must be YYYY-MM-DD");
    if (returnDate && returnDate < departDate) return badRequest("return_date cannot be before depart_date");
    const adults = parseIntOrBad(typed.adults, "adults");
    const children = parseOptionalInt(typed.children, "children") ?? 0;

    const originIata = resolveIata(origin);
    const destinationIata = resolveIata(destination);
    if (!originIata || !destinationIata) return badRequest("Could not resolve origin or destination");

    const outboundRequest = buildFlightRequest(
      {
        date: departDateText,
        from_airport: originIata.iata,
        to_airport: destinationIata.iata,
        trip: "one-way",
        seat: "economy",
        adults: adults + children,
        return_date: undefined,
      } as FlightSearchRequest,
      "one-way",
    );
    const outboundFlightUrl = buildGoogleFlightsUrl(outboundRequest);
    const hotelRequest: HotelSearchRequest = {
      checkin_date: departDateText,
      checkout_date: returnDateText ?? departDateText,
      location: destination,
      adults,
      children,
      infants: parseOptionalInt(typed.infants, "infants") ?? 0,
      room_type: typed.room_type ?? "standard",
      amenities: typed.amenities ?? [],
      limit: 10,
    };
    const hotelRequestPayload = buildHotelRequest(hotelRequest);
    const hotelSearchUrl = buildGoogleHotelsUrl(hotelRequestPayload);
    const tasks: Array<Promise<unknown>> = [
      fetchFlightsFromGoogle(outboundRequest),
      fetchHotelsFromGoogle(hotelRequestPayload, { sortBy: "price", limit: 10 }),
    ];
    let returnRequest: FlightSearchInput | null = null;
    if (returnDateText) {
      returnRequest = buildFlightRequest(
        {
          date: returnDateText,
          from_airport: destinationIata.iata,
          to_airport: originIata.iata,
          trip: "one-way",
          seat: "economy",
          adults: adults + children,
          return_date: undefined,
        } as FlightSearchRequest,
        "one-way",
      );
      tasks.push(fetchFlightsFromGoogle(returnRequest));
    }
    const [outboundResult, hotelResult, returnResult] = (await Promise.all(tasks)) as [
      { current_price: string | null; flights: any[] },
      { current_price: number | null; hotels: any[]; lowest_price: number | null },
      { current_price: string | null; flights: any[] } | undefined,
    ];

    const outboundFlights = (outboundResult?.flights || []).map((flight: any, index: number) =>
      toFlightItem({
        ...flight,
        is_best: index === 0,
        url: outboundFlightUrl,
      }),
    );
    const returnFlights = returnResult
      ? returnResult.flights.map((flight: any, index: number) =>
          toFlightItem({
            ...flight,
            is_best: index === 0,
            url: returnRequest ? buildGoogleFlightsUrl(returnRequest) : null,
          }),
        )
      : [];
    const hotels = hotelResult?.hotels || [];
    const normalizedHotels = hotels.map((hotel: any) => ({
      ...hotel,
      url: hotel.url ?? hotelSearchUrl,
    }));
    const filteredHotels = typed.hotel_preferences
      ? normalizedHotels.filter((hotel: any) => {
          if (
            typed.hotel_preferences?.star_rating &&
            hotel.rating !== null &&
            hotel.rating < typed.hotel_preferences.star_rating
          ) {
            return false;
          }
          if (
            typed.hotel_preferences?.max_price_per_night &&
            hotel.price !== null &&
            hotel.price > typed.hotel_preferences.max_price_per_night
          ) {
            return false;
          }
          if (typed.hotel_preferences?.amenities?.length) {
            const required = typed.hotel_preferences.amenities;
            if (!hotel.amenities || !required.every((a) => hotel.amenities.includes(a))) return false;
          }
          return true;
        })
      : normalizedHotels;

    const bestFlightOut = outboundFlights.find((f) => f.price !== null);
    const bestFlightReturn = returnFlights.find((f) => f.price !== null) ?? null;
    const bestHotel = filteredHotels.find((hotel: any) => hotel.price !== null) ?? null;

    let totalFlightCost = 0;
    if (bestFlightOut?.price) totalFlightCost += bestFlightOut.price * (adults + children);
    if (bestFlightReturn?.price) totalFlightCost += bestFlightReturn.price * (adults + children);

    const nights = returnDate
      ? Math.max(1, Math.round((returnDate.getTime() - departDate.getTime()) / 86400000))
      : 1;
    const totalHotelCost = bestHotel?.price ? bestHotel.price * nights : 0;
    const totalEstimatedCost = roundUsd(totalFlightCost + totalHotelCost);
    const perPersonPerDay = roundUsd(totalEstimatedCost / Math.max(1, (adults + children) * nights));

    const suggestion =
      typed.max_total_budget && totalEstimatedCost > typed.max_total_budget
        ? "Consider reducing flight segments, changing dates, or selecting a lower-priced hotel segment."
        : null;

    return jsonResponse({
      best_outbound_flight: bestFlightOut || null,
      best_return_flight: bestFlightReturn || null,
      best_hotel: bestHotel || null,
      total_estimated_cost: totalEstimatedCost,
      per_person_per_day: perPersonPerDay,
      breakdown: {
        flight: totalFlightCost,
        hotel: totalHotelCost,
        nights,
        adults,
        children,
      },
      suggestions: suggestion,
      warning: null,
    });
  } catch (err: any) {
    return badRequest(err?.message ?? "Invalid trip plan request");
  }
}

async function handleAirbnbSearch(req: Request): Promise<Response> {
  let body: any;
  try {
    body = await parseBodyOrBadRequest(req);
    const typed = body as AirbnbSearchRequest;
    const checkIn = ensureString(typed.check_in, "check_in");
    const checkOut = ensureString(typed.check_out, "check_out");
    const parsedCheckIn = parseDate(checkIn);
    const parsedCheckOut = parseDate(checkOut);
    if (!parsedCheckIn || !parsedCheckOut) return badRequest("check_in/check_out must be YYYY-MM-DD");
    if (parsedCheckOut <= parsedCheckIn) return badRequest("check_out must be after check_in");
    const result = await fetchAirbnbSearch({
      check_in: checkIn,
      check_out: checkOut,
      ne_lat: parseFloatOrBad(typed.ne_lat, "ne_lat"),
      ne_long: parseFloatOrBad(typed.ne_long, "ne_long"),
      sw_lat: parseFloatOrBad(typed.sw_lat, "sw_lat"),
      sw_long: parseFloatOrBad(typed.sw_long, "sw_long"),
      zoom_value: parseOptionalInt(typed.zoom_value, "zoom_value"),
      price_min: parseOptionalFloat(typed.price_min, "price_min"),
      price_max: parseOptionalFloat(typed.price_max, "price_max"),
      place_type: typeof typed.place_type === "string" ? typed.place_type : undefined,
      amenities: Array.isArray(typed.amenities) ? typed.amenities : [],
      currency: typeof typed.currency === "string" ? typed.currency : undefined,
      language: typeof typed.language === "string" ? typed.language : undefined,
      proxy_url: typeof typed.proxy_url === "string" ? typed.proxy_url : undefined,
      limit: clamp((parseOptionalInt(typed.limit, "limit") ?? 10), 1, 20),
    });
    return jsonResponse(result);
  } catch (err: any) {
    return badRequest(err?.message ?? "Invalid Airbnb request");
  }
}

async function handleAirbnbDetails(req: Request): Promise<Response> {
  let body: any;
  try {
    body = await parseBodyOrBadRequest(req);
    const typed = body as AirbnbDetailsRequest;
    const roomId = parseAirbnbRoomIdInput(typed.room_id);
    const payload = await fetchAirbnbDetails({
      room_id: roomId,
      currency: typed.currency ?? "USD",
      language: typed.language ?? "en",
      proxy_url: typed.proxy_url,
    });
    return jsonResponse(payload);
  } catch (err: any) {
    const message = err?.message ?? "Invalid Airbnb details request";
    if (
      message.includes("Could not read Airbnb listing payload") ||
      message.includes("No Airbnb listing details found") ||
      message.includes("listing lookup failed")
    ) {
      return notFound(message);
    }
    return badRequest(message);
  }
}

async function handleItinerary(url: URL): Promise<Response> {
  const lat = parseFloatOrBad(url.searchParams.get("lat"), "lat");
  const lng = parseFloatOrBad(url.searchParams.get("lng"), "lng");
  const startDate = ensureString(url.searchParams.get("start_date"), "start_date");
  const endDate = ensureString(url.searchParams.get("end_date"), "end_date");
  const radius = parseOptionalFloat(url.searchParams.get("radius"), "radius") ?? 10000;
  const limit = parseOptionalInt(url.searchParams.get("limit"), "limit") ?? 30;
  const parsedStart = parseDate(startDate);
  const parsedEnd = parseDate(endDate);
  if (!parsedStart || !parsedEnd) return badRequest("start_date and end_date must be YYYY-MM-DD");
  if (parsedEnd < parsedStart) return badRequest("end_date cannot be before start_date");
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return badRequest("lat and lng must be numbers");
  if (!Number.isFinite(radius)) return badRequest("radius must be numeric");

  return jsonResponse(
    {
      detail: "Itinerary suggestions endpoint currently has no free hosted dependency in this Cloudflare build and is intentionally unsupported.",
      itinerary: null,
      dates: { start_date: startDate, end_date: endDate },
      radius_meters: Math.floor(radius),
      source: "unsupported",
    },
    501,
  );
}

async function handleNearestAirport(url: URL): Promise<Response> {
  const lat = parseFloatOrBad(url.searchParams.get("lat"), "lat");
  const lng = parseFloatOrBad(url.searchParams.get("lng"), "lng");
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return badRequest("lat and lng must be valid numbers");
  const result = nearestAirport(lat, lng);
  if (!result) return notFound("No airport found");
  return jsonResponse({
    iata: result.airport.iata,
    name: result.airport.name,
    latitude: result.airport.latitude,
    longitude: result.airport.longitude,
    country: result.airport.country,
    distance_km: result.distance_km,
  });
}

async function handleResolveLocation(req: Request): Promise<Response> {
  let body: any;
  try {
    body = await parseBodyOrBadRequest(req);
    const query = ensureString(body.query, "query");
    const result = resolveLocation(query);
    if (!result) return notFound(`No airports found for query: ${query}`);
    return jsonResponse(result);
  } catch (err: any) {
    return badRequest(err?.message ?? "Invalid location request");
  }
}

async function handleProcessDates(req: Request): Promise<Response> {
  try {
    const body: any = await parseBodyOrBadRequest(req);
    const startDate = ensureString(body.start_date, "start_date");
    const durationDays = parseOptionalInt(body.duration_days, "duration_days") ?? 4;
    return jsonResponse(processDates(startDate, durationDays));
  } catch (err: any) {
    return badRequest(err?.message ?? "Invalid process/dates request");
  }
}

async function handleSaveTrip(req: Request): Promise<Response> {
  try {
    const body: any = await parseBodyOrBadRequest(req);
    const tripData = body.trip_data;
    if (tripData === undefined || typeof tripData !== "object") return badRequest("trip_data must be an object");
    const id = `trip_${Object.keys(savedTrips).length + 1}_${Date.now()}`;
    const now = new Date().toISOString();
    savedTrips[id] = {
      id,
      created_at: now,
      trip_data: tripData as JsonObject,
    };
    return jsonResponse({ trip_id: id, status: "saved", message: "Trip saved successfully" });
  } catch (err: any) {
    return badRequest(err?.message ?? "Failed to save trip");
  }
}

function handleListTrips(): Response {
  return jsonResponse({ trips: Object.values(savedTrips), count: Object.keys(savedTrips).length });
}

function handleGetTrip(tripId: string): Response {
  const trip = savedTrips[tripId];
  if (!trip) return notFound("Trip not found");
  return jsonResponse(trip);
}

async function handleQuickPlan(req: Request): Promise<Response> {
  try {
    const body: any = await parseBodyOrBadRequest(req);
    const destination = ensureString(body.destination, "destination");
    const date = ensureString(body.date, "date");
    const adults = parseIntOrBad(body.adults, "adults");
    const parsed = parseDate(date);
    if (!parsed) return badRequest("date must be YYYY-MM-DD");
    const location = resolveLocation(destination);
    if (!location) return badRequest(`No known airports for destination: ${destination}`);
    const dates = processDates(date, 4);
    return jsonResponse({
      summary: `Trip to ${destination} for ${adults} adults`,
      trip_data: {
        destination,
        dates,
        travelers: adults,
        seat_class: ensureString(body.seat_class ?? "economy", "seat_class"),
        airports: location.airports.slice(0, 2),
        coordinates: location.coordinates,
      },
      status: "planned",
      message: "Quick trip plan created successfully",
    });
  } catch (err: any) {
    return badRequest(err?.message ?? "Invalid quick-plan request");
  }
}

function extendedHealth() {
  return {
    status: "healthy",
    timestamp: new Date().toISOString(),
    endpoints: {
      airports: "available-local",
      flights: "google-scrape",
      hotels: "google-scrape",
      itinerary: "unsupported",
      predicthq: "unavailable",
      foursquare: "unavailable",
      airbnb: "airbnb-web-scrape",
    },
    data: {
      airports_count: AIRPORTS.length,
      saved_trips_count: Object.keys(savedTrips).length,
      engine: "google-travel-scrape + airbnb-web-scrape",
    },
  };
}

function routeNotFound() {
  return jsonResponse({ detail: "Not found" }, 404);
}

const toolText = (payload: unknown) => ({
  content: [{ type: "text" as const, text: JSON.stringify(payload, null, 2) }],
});

async function runJsonHandler(handler: (request: Request) => Promise<Response>, body: JsonObject) {
  const request = new Request("https://travel-mcp.local/tool", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const response = await handler(request);
  const payload = await response.json().catch(() => ({ detail: "Tool returned a non-JSON response" }));
  const payloadObject = payload && typeof payload === "object" && !Array.isArray(payload)
    ? (payload as JsonObject)
    : { result: payload };
  return response.ok ? payloadObject : { error: true, status: response.status, ...payloadObject };
}

function createTravelMcpServer() {
  const server = new McpServer({ name: "Travel MCP", version: "0.1.0" });

  server.tool("health", "Report source availability and current engine status.", {}, async () =>
    toolText(extendedHealth()),
  );

  server.tool(
    "search_hotels",
    "Search hotel options using the free Google Travel scrape path.",
    {
      checkin_date: z.string(),
      checkout_date: z.string(),
      location: z.string(),
      adults: z.number().int().positive(),
      children: z.number().int().min(0).optional(),
      infants: z.number().int().min(0).optional(),
      room_type: z.string().optional(),
      amenities: z.array(z.string()).optional(),
      limit: z.number().int().positive().optional(),
    },
    async (args) => toolText(await runJsonHandler(handleSearchHotels, args)),
  );

  server.tool(
    "search_flights",
    "Search one-way or round-trip flights using the free Google Travel scrape path.",
    {
      date: z.string(),
      from_airport: z.string(),
      to_airport: z.string(),
      trip: z.enum(["one-way", "round-trip"]).optional(),
      seat: z.string().optional(),
      adults: z.number().int().positive(),
      children: z.number().int().min(0).optional(),
      infants_in_seat: z.number().int().min(0).optional(),
      infants_on_lap: z.number().int().min(0).optional(),
      return_date: z.string().optional(),
    },
    async (args) => toolText(await runJsonHandler(handleSearchFlights, args)),
  );

  server.tool(
    "search_airbnbs",
    "Search Airbnb stays within a map bounding box. Returned room_id values are strings and should stay strings.",
    {
      check_in: z.string(),
      check_out: z.string(),
      ne_lat: z.number(),
      ne_long: z.number(),
      sw_lat: z.number(),
      sw_long: z.number(),
      zoom_value: z.number().int().optional(),
      price_min: z.number().optional(),
      price_max: z.number().optional(),
      place_type: z.string().optional(),
      amenities: z.array(z.number()).optional(),
      currency: z.string().optional(),
      language: z.string().optional(),
      limit: z.number().int().positive().optional(),
    },
    async (args) => toolText(await runJsonHandler(handleAirbnbSearch, args)),
  );

  server.tool(
    "get_airbnb_details",
    "Fetch listing details for an Airbnb room_id. Pass room_id as a string to avoid JavaScript integer precision loss.",
    {
      room_id: z.string(),
      currency: z.string().optional(),
      language: z.string().optional(),
    },
    async (args) => toolText(await runJsonHandler(handleAirbnbDetails, args)),
  );

  server.tool(
    "plan_trip",
    "Build a basic trip plan from live flight and hotel search results.",
    {
      origin: z.string(),
      destination: z.string(),
      depart_date: z.string(),
      return_date: z.string().optional(),
      adults: z.number().int().positive(),
      children: z.number().int().min(0).optional(),
      infants: z.number().int().min(0).optional(),
      room_type: z.string().optional(),
      amenities: z.array(z.string()).optional(),
      max_total_budget: z.number().positive().optional(),
    },
    async (args) => toolText(await runJsonHandler(handleTripPlan, args)),
  );

  server.tool(
    "resolve_location",
    "Resolve a city or airport query into known coordinates and likely airports.",
    { query: z.string() },
    async (args) => toolText(await runJsonHandler(handleResolveLocation, args)),
  );

  server.tool(
    "process_dates",
    "Normalize a start date and duration into travel date metadata.",
    {
      start_date: z.string(),
      duration_days: z.number().int().positive().optional(),
    },
    async (args) => toolText(await runJsonHandler(handleProcessDates, args)),
  );

  return server;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";
    const method = request.method.toUpperCase();

    if (path === "/mcp") {
      return createMcpHandler(createTravelMcpServer(), {
        route: "/mcp",
        enableJsonResponse: true,
        corsOptions: {
          origin: "*",
          methods: "GET, POST, DELETE, OPTIONS",
          headers: "Content-Type, Accept, Authorization, Mcp-Session-Id, MCP-Protocol-Version",
          exposeHeaders: "Mcp-Session-Id",
        },
      })(request, env, ctx);
    }

    if (method === "GET" && path === "/") {
      return jsonResponse({
        message: "Travel MCP Cloudflare Worker is running",
        mcp: `${url.origin}/mcp`,
        health: `${url.origin}/health`,
        rest: {
          flights: `${url.origin}/flights/search`,
          hotels: `${url.origin}/hotels/search`,
          airbnb_search: `${url.origin}/airbnbs/search`,
          airbnb_details: `${url.origin}/airbnbs/details`,
        },
      });
    }
    if (method === "GET" && path === "/health") {
      return jsonResponse({ status: "healthy", timestamp: new Date().toISOString() });
    }
    if (method === "GET" && path === "/health/extended") {
      return jsonResponse(extendedHealth());
    }
    if (method === "POST" && path === "/categorize") {
      return handleCategorize(request);
    }
    if (method === "POST" && path === "/hotels/search") {
      return handleSearchHotels(request);
    }
    if (method === "POST" && path === "/flights/search") {
      return handleSearchFlights(request);
    }
    if (method === "POST" && path === "/trip/plan") {
      return handleTripPlan(request);
    }
    if (method === "POST" && path === "/airbnbs/search") {
      return handleAirbnbSearch(request);
    }
    if (method === "POST" && path === "/airbnbs/details") {
      return handleAirbnbDetails(request);
    }
    if (method === "GET" && path === "/itinerary") {
      return handleItinerary(url);
    }
    if (method === "GET" && path === "/airports/nearest") {
      return handleNearestAirport(url);
    }
    if (method === "POST" && path === "/resolve/location") {
      return handleResolveLocation(request);
    }
    if (method === "POST" && path === "/process/dates") {
      return handleProcessDates(request);
    }
    if (method === "POST" && path === "/trips/save") {
      return handleSaveTrip(request);
    }
    if (method === "GET" && path === "/trips/saved") {
      return handleListTrips();
    }
    if (method === "GET" && path.startsWith("/trips/")) {
      const tripId = path.split("/")[2];
      if (!tripId) return badRequest("trip_id missing");
      return handleGetTrip(tripId);
    }
    if (method === "POST" && path === "/shortcuts/quick-plan") {
      return handleQuickPlan(request);
    }

    return routeNotFound();
  },
} satisfies ExportedHandler<Env>;
