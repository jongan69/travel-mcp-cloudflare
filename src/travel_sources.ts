type FlightSeat = "economy" | "premium-economy" | "business" | "first";
type FlightTrip = "round-trip" | "one-way" | "multi-city";
type HotelRoomType = "standard" | "deluxe" | "suite" | "executive";

export interface FlightDataInput {
  date: string;
  from_airport: string;
  to_airport: string;
  max_stops?: number | null;
}

export interface PassengerInput {
  adults: number;
  children: number;
  infants_in_seat: number;
  infants_on_lap: number;
}

export interface FlightSearchInput {
  date: string;
  from_airport: string;
  to_airport: string;
  trip: FlightTrip;
  seat: FlightSeat;
  passengers: PassengerInput;
  max_stops?: number | null;
}

export interface HotelDataInput {
  checkin_date: string;
  checkout_date: string;
  location: string;
  room_type?: HotelRoomType | string;
  amenities?: string[];
}

export interface HotelGuestsInput {
  adults: number;
  children: number;
  infants: number;
}

export interface HotelSearchInput {
  data: HotelDataInput;
  guests: HotelGuestsInput;
  room_type?: HotelRoomType | string;
  amenities?: string[];
}

export interface ParsedFlight {
  is_best: boolean;
  name: string;
  departure: string;
  arrival: string;
  arrival_time_ahead: string;
  duration: string;
  stops: number | "Unknown";
  delay: string | null;
  price: number;
}

export interface ParsedHotel {
  name: string;
  price: number;
  rating: number | null;
  amenities: string[];
  url: string | null;
}

export interface AirbnbSearchItem {
  room_id: string;
  name: string;
  title: string | null;
  price: number | null;
  per_night: number | null;
  url: string | null;
  rating: number | null;
  review_count: number | null;
  images: string[] | null;
  badges: string[] | null;
  latitude: number | null;
  longitude: number | null;
}

export interface AirbnbSearchResult {
  airbnbs: AirbnbSearchItem[];
  lowest_price: number | null;
  current_price: number | null;
}

export interface AirbnbSearchInput {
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

export interface AirbnbDetailsInput {
  room_id: string;
  currency?: string;
  language?: string;
  proxy_url?: string;
}

export interface AirbnbDetails {
  name: string;
  url: string;
  rating: number | null;
  amenities: string[] | null;
  images: string[] | null;
  review_count: number | null;
  description: string | null;
  location: { lat: number | null; lng: number | null } | null;
  host_name: string | null;
  is_superhost: boolean | null;
}

interface GoogleFlightsResult {
  current_price: string | null;
  flights: ParsedFlight[];
}

interface GoogleHotelsResult {
  hotels: ParsedHotel[];
  lowest_price: number | null;
  current_price: number | null;
}

const AIRBNB_NIGHT_RATE_RE = /for\s+(\d+)\s+nights?/i;

function safeSetPush(set: Set<string>, value: string | undefined): void {
  if (value && !set.has(value)) {
    set.add(value);
  }
}

function parseNumericText(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const match = value.match(/[-+]?\d+(?:,\d{3})*(?:\.\d+)?/);
    if (!match) return null;
    const normalized = match[0].replace(/,/g, "");
    const parsed = Number.parseFloat(normalized);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function parseAirbnbReviewCount(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return Math.trunc(value);
  if (typeof value === "string") {
    const match = value.match(/\(([^)]*)\)\s*$/);
    if (!match) return null;
    const normalized = match[1].replace(/,/g, "").match(/\d+/)?.[0];
    if (!normalized) return null;
    const parsed = Number.parseInt(normalized, 10);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function parseAirbnbRoomId(rawId: unknown): string | null {
  if (typeof rawId === "number") {
    return Number.isSafeInteger(rawId) && rawId > 0 ? String(rawId) : null;
  }
  if (typeof rawId !== "string") return null;
  const asTrimmed = rawId.trim();
  if (/^\d+$/.test(asTrimmed)) return asTrimmed;

  let decoded = "";
  try {
    if (typeof atob === "function") {
      const binary = atob(asTrimmed);
      if (binary) {
        const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
        decoded = new TextDecoder().decode(bytes);
      }
    } else if (typeof globalThis === "object" && "Buffer" in globalThis) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { Buffer } = globalThis as unknown as { Buffer: { from: (value: string, encoding: "base64") => { toString: (encoding: "utf8") => string } } };
      decoded = Buffer.from(asTrimmed, "base64").toString("utf8");
    }
  } catch {
    decoded = "";
  }

  if (/^DemandStayListing:\d+$/.test(decoded)) {
    const parts = decoded.split(":");
    const numeric = parts[1];
    return numeric && /^\d+$/.test(numeric) ? numeric : null;
  }

  if (decoded) {
    const match = decoded.match(/(\d+)/);
    if (match) {
      return match[1];
    }
  }

  return null;
}

function parseAirbnbPrice(value: unknown): number | null {
  if (typeof value === "string") {
    const normalized = value.replace(/,/g, "");
    return parseNumericText(normalized);
  }
  return parseNumericText(value);
}

function parseAirbnbRating(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const match = value.match(/^\s*([0-9]+(?:\.[0-9]+)?)/);
    if (!match) return null;
    const parsed = Number.parseFloat(match[1]);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function normalizeUrlList(values: unknown[]): string[] {
  const seen = new Set<string>();
  const images: string[] = [];
  for (const candidate of values) {
    if (typeof candidate === "string") {
      const trimmed = candidate.trim();
      if (!trimmed || !trimmed.startsWith("http")) continue;
      safeSetPush(seen, trimmed);
      images.push(trimmed);
    }
  }
  return images;
}

function stripHtml(input: string): string {
  return input
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractNiobePayloadFromHtml(html: string): unknown {
  const scriptRe = /<script\b[^>]*type="application\/json"[^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = scriptRe.exec(html)) !== null) {
    const body = match[1];
    if (!body.includes("niobeClientData")) continue;
    try {
      const parsed = JSON.parse(body) as unknown;
      if (typeof parsed === "object" && parsed !== null && "niobeClientData" in (parsed as Record<string, unknown>)) {
        return parsed;
      }
    } catch {
      // Skip script tags that are not JSON payloads.
    }
  }
  return null;
}

function getAirbnbSearchPayload(html: string): {
  searchResults: any[];
  sections: any | null;
} {
  const data = extractNiobePayloadFromHtml(html);
  if (!data || typeof data !== "object") {
    throw new Error("Could not read Airbnb search payload from response.");
  }

  const maybe = data as Record<string, any>;
  const payloadRoot = maybe.niobeClientData?.[0]?.[1];
  const dataRoot = payloadRoot?.data ?? payloadRoot;
  const staysSearch = dataRoot?.presentation?.staysSearch ?? payloadRoot?.payload?.data?.presentation?.staysSearch;
  const searchResults = staysSearch?.results?.searchResults;

  if (!Array.isArray(searchResults) || searchResults.length === 0) {
    throw new Error("No Airbnb search results found in payload.");
  }

  return {
    searchResults,
    sections: staysSearch?.results ?? null,
  };
}

function getAirbnbDetailsPayload(html: string): {
  node: any | null;
  staySections: any[];
  sharingMetadata: any | null;
} {
  const data = extractNiobePayloadFromHtml(html);
  if (!data || typeof data !== "object") {
    throw new Error("Could not read Airbnb listing payload from response.");
  }

  const maybe = data as Record<string, any>;
  const payloadRoot = maybe.niobeClientData?.[0]?.[1];
  const dataRoot = payloadRoot?.data ?? payloadRoot;
  const node = dataRoot?.node ?? payloadRoot?.data?.node ?? payloadRoot?.node;
  if (!node) {
    throw new Error("No Airbnb listing details found in payload.");
  }

  const detailPage = dataRoot?.presentation?.stayProductDetailPage ??
    payloadRoot?.payload?.data?.presentation?.stayProductDetailPage ??
    null;
  const sectionsData = detailPage?.sections;
  const staySections = Array.isArray(sectionsData?.sections)
    ? sectionsData.sections
    : Array.isArray(sectionsData)
      ? sectionsData
      : [];
  const sharingMetadata = sectionsData?.metadata ?? detailPage?.metadata ?? null;

  return {
    node,
    staySections,
    sharingMetadata,
  };
}

function buildAirbnbSearchUrl(req: AirbnbSearchInput): string {
  const centerLat = (req.ne_lat + req.sw_lat) / 2;
  const centerLong = (req.ne_long + req.sw_long) / 2;
  const url = new URL(`https://www.airbnb.com/s/${centerLat.toFixed(4)},${centerLong.toFixed(4)}/homes`);
  url.searchParams.set("checkin", req.check_in);
  url.searchParams.set("checkout", req.check_out);
  url.searchParams.set("adults", "1");
  url.searchParams.set("ne_lat", String(req.ne_lat));
  url.searchParams.set("ne_lng", String(req.ne_long));
  url.searchParams.set("sw_lat", String(req.sw_lat));
  url.searchParams.set("sw_lng", String(req.sw_long));
  url.searchParams.set("source", "mc_search_box");
  url.searchParams.set("search_type", "filter_change");
  if (req.language) url.searchParams.set("locale", req.language);
  if (req.price_min && req.price_min > 0) url.searchParams.set("price_min", String(req.price_min));
  if (req.price_max && req.price_max > 0) url.searchParams.set("price_max", String(req.price_max));
  if (req.place_type) url.searchParams.set("place_type", req.place_type);
  for (const amenity of req.amenities ?? []) {
    url.searchParams.append("amenities[]", String(amenity));
  }
  return url.toString();
}

function buildAirbnbRoomUrl(roomId: string): string {
  return `https://www.airbnb.com/rooms/${roomId}`;
}

function extractAirbnbSearchResults(searchResults: unknown[]): AirbnbSearchResult {
  const parsedItems: AirbnbSearchItem[] = [];

  for (const rawItem of searchResults) {
    if (!rawItem || typeof rawItem !== "object") continue;
    const item = rawItem as Record<string, any>;

    const listing = item.demandStayListing ?? {};
    const descriptionObj = listing.description ?? item.description ?? {};
    const primaryLine = item.structuredDisplayPrice?.primaryLine ?? null;
    const price = parseAirbnbPrice(primaryLine?.price ?? item.price ?? item.priceLabel ?? null);
    const qualifier = typeof primaryLine?.qualifier === "string"
      ? primaryLine.qualifier
      : typeof primaryLine?.accessibilityLabel === "string"
      ? primaryLine.accessibilityLabel
      : "";
    const parsedNights = qualifier.match(AIRBNB_NIGHT_RATE_RE);
    const nights = parsedNights ? Number.parseInt(parsedNights[1], 10) : 1;
    const perNight = price !== null && Number.isFinite(nights) && nights > 0 ? price / nights : null;
    const roomId = parseAirbnbRoomId(listing.id ?? item.id);
    if (!roomId) continue;

    const reviewScore = parseAirbnbRating(item.avgRatingLocalized);
    const reviewCount = parseAirbnbReviewCount(item.avgRatingLocalized);
    const ratingsFromMeta = parseNumericText(item.rating?.localizedRating) ;

    const rawName =
      item.title ??
      item.nameLocalized?.localizedStringWithTranslationPreference ??
      descriptionObj.name?.localizedStringWithTranslationPreference ??
      item.name ??
      `Airbnb listing ${roomId}`;
    const name = rawName && typeof rawName === "string" ? rawName : `Airbnb listing ${roomId}`;

    const images = normalizeUrlList(
      (item.contextualPictures ?? [])
        .map((img: any) => img?.picture)
        .filter((u: unknown) => typeof u === "string"),
    );

    const badgeTexts = new Set<string>();
    for (const badge of item.badges ?? []) {
      if (badge && typeof badge === "object" && typeof badge.text === "string") {
        safeSetPush(badgeTexts, badge.text);
      }
    }

    const lat = listing.location?.coordinate?.latitude;
    const lng = listing.location?.coordinate?.longitude;

    parsedItems.push({
      room_id: roomId,
      name,
      title: item.nameLocalized?.localizedStringWithTranslationPreference ?? null,
      price,
      per_night: perNight,
      url: buildAirbnbRoomUrl(roomId),
      rating: reviewScore ?? ratingsFromMeta ?? null,
      review_count: reviewCount,
      images: images.length ? images : null,
      badges: badgeTexts.size ? Array.from(badgeTexts) : null,
      latitude: typeof lat === "number" ? lat : null,
      longitude: typeof lng === "number" ? lng : null,
    });
  }

  const parsedByPrice = parsedItems
    .filter((item) => item.price !== null)
    .sort((a, b) => (a.price ?? Number.MAX_SAFE_INTEGER) - (b.price ?? Number.MAX_SAFE_INTEGER));

  const sortedAirbnbs = [...parsedItems].sort((a, b) => (a.price ?? Number.MAX_SAFE_INTEGER) - (b.price ?? Number.MAX_SAFE_INTEGER));

  const lowest = parsedByPrice.length > 0 ? (parsedByPrice[0].price as number) : null;

  return {
    airbnbs: sortedAirbnbs,
    lowest_price: lowest,
    current_price: lowest,
  };
}

function collectAirbnbImages(node: any, sharingMetadata: any = null): string[] {
  const images: unknown[] = [];
  for (const media of node?.pdpPresentation?.heroMedia?.edges ?? []) {
    const mediaUrl = media?.node?.image?.uri;
    if (mediaUrl) images.push(mediaUrl);
  }
  for (const media of node?.contextualizedMedia?.edges ?? []) {
    const mediaUrl = media?.node?.uri ?? media?.node?.image?.uri;
    if (mediaUrl) images.push(mediaUrl);
  }
  const shared = sharingMetadata?.sharingConfig?.imageUrl ?? node?.metadata?.sharingConfig?.imageUrl;
  if (shared) images.push(shared);
  return normalizeUrlList(images);
}

function collectAirbnbAmenities(node: any): string[] {
  const seen = new Set<string>();
  const groups = node?.pdpPresentation?.amenities?.seeAllAmenitiesGroups ?? [];
  for (const group of groups) {
    for (const amenity of group?.amenities ?? []) {
      const label = amenity?.title || amenity?.name || amenity?.description;
      if (typeof label === "string") {
        safeSetPush(seen, label);
      }
    }
  }
  return Array.from(seen);
}

function findFirstHtmlText(node: unknown, seen = new Set<object>()): string | null {
  if (!node) return null;
  if (typeof node === "string") return node.trim() ? stripHtml(node) : null;
  if (typeof node !== "object") return null;

  if (seen.has(node as object)) return null;
  seen.add(node as object);

  if (Array.isArray(node)) {
    for (const item of node) {
      const candidate = findFirstHtmlText(item, seen);
      if (candidate) return candidate;
    }
    return null;
  }

  const record = node as Record<string, any>;
  const htmlText =
    record.htmlDescription?.htmlText ??
    record.item?.html?.htmlText ??
    record.section?.htmlDescription?.htmlText ??
    record.section?.item?.html?.htmlText;
  if (typeof htmlText === "string" && htmlText.trim()) return stripHtml(htmlText);

  for (const value of Object.values(record)) {
    const candidate = findFirstHtmlText(value, seen);
    if (candidate) return candidate;
  }

  return null;
}

function extractAirbnbHost(node: any, sections: any[]): { host_name: string | null; is_superhost: boolean | null } {
  for (const section of sections) {
    const sectionNode = section.section || section;
    const card = sectionNode?.cardData;
    if (card && typeof card === "object") {
      const hostName = typeof card.name === "string" && card.name.trim() ? card.name : null;
      if (hostName) {
        const hostSuper = typeof card.isSuperhost === "boolean" ? card.isSuperhost : null;
        return { host_name: hostName, is_superhost: hostSuper };
      }
    }
  }

  const contextHostName =
    typeof node.contextualPrimaryHost?.name === "string" ? node.contextualPrimaryHost.name : null;
  if (contextHostName) {
    return { host_name: contextHostName, is_superhost: null };
  }

  return { host_name: null, is_superhost: null };
}

const FLIGHT_SEAT_TO_ENUM: Record<FlightSeat, number> = {
  economy: 1,
  "premium-economy": 2,
  business: 3,
  first: 4,
};

const FLIGHT_TRIP_TO_ENUM: Record<FlightTrip, number> = {
  "round-trip": 1,
  "one-way": 2,
  "multi-city": 3,
};

const FLIGHT_PASSENGER_TO_ENUM: Record<
  "adult" | "child" | "infants_in_seat" | "infants_on_lap",
  number
> = {
  adult: 1,
  child: 2,
  infants_in_seat: 3,
  infants_on_lap: 4,
};

const HOTEL_ROOM_TO_ENUM: Record<string, number> = {
  standard: 1,
  deluxe: 2,
  suite: 3,
  executive: 4,
};

const HOTEL_GUEST_TO_ENUM: Record<"adult" | "child" | "infant", number> = {
  adult: 1,
  child: 2,
  infant: 3,
};

const COMMON_HEADERS: Record<string, string> = {
  "user-agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
  accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "accept-language": "en-US,en;q=0.9",
};

const encoder = new TextEncoder();

function encodeVarint(value: number): Uint8Array {
  const out: number[] = [];
  let v = Math.floor(value >>> 0);
  while (v > 127) {
    out.push((v & 0x7f) | 0x80);
    v >>>= 7;
  }
  out.push(v);
  return new Uint8Array(out);
}

function concat(parts: Uint8Array[]): Uint8Array {
  const len = parts.reduce((acc, p) => acc + p.length, 0);
  const out = new Uint8Array(len);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

function fieldVarint(fieldNum: number, value: number): Uint8Array {
  return concat([encodeVarint((fieldNum << 3) | 0), encodeVarint(value)]);
}

function fieldString(fieldNum: number, value: string): Uint8Array {
  const valueBytes = encoder.encode(value);
  return concat([encodeVarint((fieldNum << 3) | 2), encodeVarint(valueBytes.length), valueBytes]);
}

function fieldMessage(fieldNum: number, data: Uint8Array): Uint8Array {
  return concat([encodeVarint((fieldNum << 3) | 2), encodeVarint(data.length), data]);
}

function toBase64(bytes: Uint8Array): string {
  const binary = Array.from(bytes, (b) => String.fromCharCode(b)).join("");
  const globalAny = globalThis as unknown as {
    btoa?: (x: string) => string;
    Buffer?: { from: (u: Uint8Array) => { toString: (fmt: "base64") => string } };
  };
  if (globalAny.btoa) return globalAny.btoa(binary);
  if (globalAny.Buffer) return globalAny.Buffer.from(bytes).toString("base64");

  const chars =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let out = "";
  for (let i = 0; i < binary.length; i += 3) {
    const a = binary.charCodeAt(i);
    const b = binary.charCodeAt(i + 1);
    const c = binary.charCodeAt(i + 2);
    const hasB = Number.isNaN(b);
    const hasC = Number.isNaN(c);
    const n = (a << 16) | ((hasB ? 0 : b) << 8) | (hasC ? 0 : c);
    out += chars[(n >>> 18) & 63];
    out += chars[(n >>> 12) & 63];
    out += hasB ? "=" : chars[(n >>> 6) & 63];
    out += hasC ? "=" : chars[n & 63];
  }
  return out;
}

function decodeEntities(value: string): string {
  return value
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'");
}

function compact(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function toInt(value: string | null): number | null {
  if (!value) return null;
  const parsed = Number(value.replace(/,/g, ""));
  return Number.isFinite(parsed) ? parsed : null;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function hasClass(openTag: string, className: string): boolean {
  const m = openTag.match(/class\s*=\s*(["'])(.*?)\1/i);
  if (!m) return false;
  return m[2].split(/\s+/).includes(className);
}

function hasAttr(openTag: string, attr: string, value: string): boolean {
  return new RegExp(`${escapeRegex(attr)}\\s*=\\s*(["'])${escapeRegex(value)}\\1`, "i").test(openTag);
}

function extractTopLevelBlocks(
  html: string,
  tagName: string,
  matchOpen: (openTag: string) => boolean,
): string[] {
  const blocks: string[] = [];
  const openTagRe = new RegExp(`<${tagName}\\b[^>]*>`, "gi");
  const tokenRe = new RegExp(`</?${tagName}\\b[^>]*>`, "gi");
  let openMatch: RegExpExecArray | null;
  while ((openMatch = openTagRe.exec(html)) !== null) {
    const openTag = openMatch[0];
    const start = openMatch.index;
    if (!matchOpen(openTag)) continue;

    tokenRe.lastIndex = start;
    let depth = 0;
    let end = -1;
    while (true) {
      const token = tokenRe.exec(html);
      if (!token) break;
      if (token[0][1] === "/") depth -= 1;
      else depth += 1;
      if (depth === 0) {
        end = tokenRe.lastIndex;
        break;
      }
    }
    if (end > start) blocks.push(html.slice(start, end));
  }
  return blocks;
}

function parsePriceFromText(raw: string): number | null {
  const match = raw.match(/([0-9]+(?:,[0-9]{3})*(?:\.[0-9]+)?)/);
  if (!match) return null;
  return toInt(match[1]);
}

function parseFlightFromAriaLabel(label: string): Omit<ParsedFlight, "is_best"> & {
  departureDateRaw?: string;
  arrivalDateRaw?: string;
} {
  const text = decodeEntities(label);
  const name = text.match(/flight with\s+(.+?)\./i)?.[1]?.trim() ?? "";
  const departureRaw = text.match(/Leaves\s+(.+?)\s+and\s+arrives/i)?.[1] ?? "";
  const arrivalRaw = text.match(/and\s+arrives\s+at\s+(.+?)\./i)?.[1] ?? "";
  const depTime = departureRaw.match(/\d{1,2}:\d{2}\s*[AP]M/i)?.[0] ?? "";
  const arrTime = arrivalRaw.match(/\d{1,2}:\d{2}\s*[AP]M/i)?.[0] ?? "";
  const depDate = departureRaw.match(/on\s+([A-Za-z]+\s+\d{1,2})/i)?.[1];
  const arrDate = arrivalRaw.match(/on\s+([A-Za-z]+\s+\d{1,2})/i)?.[1];
  const duration = text.match(/Total duration\s+([^.]*)/i)?.[1]?.trim() ?? "";
  const stopsRaw = text.match(/(nonstop|\d+\s+stops?)/i)?.[0] ?? "";
  const stopValue =
    /nonstop/i.test(stopsRaw) ? 0 : toInt(stopsRaw.match(/(\d+)/)?.[1] ?? "");
  const priceText = text.match(/From\s+([^.]*)/i)?.[1] ?? "";
  const price = parsePriceFromText(priceText) ?? 0;
  const delay = text.match(/,\s*([^.]*(delay|late)[^.]*)\./i)?.[1] ?? null;
  const arrival_time_ahead = (() => {
    if (!depDate || !arrDate) return "";
    const monthIndex = (name: string): number => {
      const month = name.toLowerCase();
      return [
        "january",
        "february",
        "march",
        "april",
        "may",
        "june",
        "july",
        "august",
        "september",
        "october",
        "november",
        "december",
      ].indexOf(month);
    };
    const parse = (token: string): Date | null => {
      const m = token.match(/([A-Za-z]+)\s+(\d{1,2})/);
      if (!m) return null;
      const month = monthIndex(m[1]);
      if (month < 0) return null;
      const day = Number.parseInt(m[2], 10);
      if (!Number.isFinite(day) || day < 1 || day > 31) return null;
      const candidate = new Date(new Date().getUTCFullYear(), month, day);
      return Number.isNaN(candidate.getTime()) ? null : candidate;
    };
    const depDateParsed = parse(depDate);
    const arrDateParsed = parse(arrDate);
    if (!depDateParsed || !arrDateParsed) return "";
    let targetArr = arrDateParsed;
    if (targetArr.getTime() < depDateParsed.getTime()) {
      targetArr = new Date(targetArr.getTime());
      targetArr.setUTCFullYear(depDateParsed.getUTCFullYear() + 1);
    }
    const diff = Math.max(0, Math.round((targetArr.getTime() - depDateParsed.getTime()) / 86400000));
    return diff > 0 ? `+${diff}` : "";
  })();
  return {
    name,
    departure: compact([depTime, depDate ? `on ${depDate}` : ""].filter(Boolean).join(" ")),
    arrival: compact([arrTime, arrDate ? `on ${arrDate}` : ""].filter(Boolean).join(" ")),
    arrival_time_ahead,
    duration,
    stops: Number.isInteger(stopValue) ? (stopValue as number) : "Unknown",
    delay: delay ? compact(delay) : null,
    price,
    departureDateRaw: depDate,
    arrivalDateRaw: arrDate,
  };
}

function encodeAirport(data: string): Uint8Array {
  return fieldString(2, data);
}

function encodeFlightData(data: FlightDataInput, maxStops?: number | null): Uint8Array {
  const fields: Uint8Array[] = [
    fieldString(2, data.date),
    fieldMessage(13, encodeAirport(data.from_airport)),
    fieldMessage(14, encodeAirport(data.to_airport)),
  ];
  const ms = maxStops ?? data.max_stops;
  if (typeof ms === "number") fields.push(fieldVarint(5, ms));
  return concat(fields);
}

function encodeFlightFilter(input: FlightSearchInput): string {
  const dataMsg = encodeFlightData(
    {
      date: input.date,
      from_airport: input.from_airport,
      to_airport: input.to_airport,
      max_stops: input.max_stops,
    },
  );

  const passengers: number[] = [];
  const add = (count: number, type: keyof typeof FLIGHT_PASSENGER_TO_ENUM) => {
    for (let i = 0; i < (count || 0); i += 1) passengers.push(FLIGHT_PASSENGER_TO_ENUM[type]);
  };
  add(input.passengers.adults, "adult");
  add(input.passengers.children, "child");
  add(input.passengers.infants_in_seat, "infants_in_seat");
  add(input.passengers.infants_on_lap, "infants_on_lap");

  const infoFields: Uint8Array[] = [
    fieldMessage(3, dataMsg),
    fieldVarint(9, FLIGHT_SEAT_TO_ENUM[input.seat]),
    fieldVarint(19, FLIGHT_TRIP_TO_ENUM[input.trip]),
  ];
  for (const p of passengers) infoFields.push(fieldVarint(8, p));

  return toBase64(concat(infoFields));
}

function encodeLocationForHotel(location: string): Uint8Array {
  const fields: Uint8Array[] = [];
  fields.push(fieldString(1, location));
  const possibleAirport = location.trim().toUpperCase();
  if (/^[A-Z]{3}$/.test(possibleAirport)) {
    fields.push(fieldString(3, possibleAirport));
  }
  return concat(fields);
}

function encodeHotelData(data: HotelDataInput): Uint8Array {
  const fields: Uint8Array[] = [
    fieldString(1, data.checkin_date),
    fieldString(2, data.checkout_date),
    fieldMessage(3, encodeLocationForHotel(data.location)),
  ];
  if (data.room_type) {
    fields.push(fieldString(4, data.room_type));
  }
  for (const amenity of data.amenities ?? []) {
    fields.push(fieldString(5, amenity));
  }
  return concat(fields);
}

function encodeGuestsForHotel(input: HotelGuestsInput): Uint8Array {
  const fields: Uint8Array[] = [];
  const add = (count: number, key: keyof typeof HOTEL_GUEST_TO_ENUM) => {
    for (let i = 0; i < (count || 0); i += 1) {
      fields.push(fieldVarint(1, HOTEL_GUEST_TO_ENUM[key]));
    }
  };
  add(input.adults, "adult");
  add(input.children, "child");
  add(input.infants, "infant");
  return concat(fields);
}

function encodeHotelFilter(input: HotelSearchInput): string {
  const roomType = String((input.room_type ?? "standard")).toLowerCase();
  const roomEnum = HOTEL_ROOM_TO_ENUM[roomType] ?? HOTEL_ROOM_TO_ENUM.standard;
  const dataMsg = encodeHotelData({
    checkin_date: input.data.checkin_date,
    checkout_date: input.data.checkout_date,
    location: input.data.location,
    room_type: input.data.room_type,
    amenities: input.data.amenities ?? [],
  });

  const hotelFields: Uint8Array[] = [
    fieldMessage(1, dataMsg),
    fieldVarint(2, roomEnum),
    fieldMessage(3, encodeGuestsForHotel(input.guests)),
  ];
  for (const a of input.amenities ?? input.data.amenities ?? []) {
    hotelFields.push(fieldString(5, a));
  }
  return toBase64(concat(hotelFields));
}

export function buildGoogleFlightsUrl(input: FlightSearchInput): string {
  const tfs = encodeFlightFilter(input);
  const url = new URL("https://www.google.com/travel/flights");
  url.searchParams.set("tfs", tfs);
  url.searchParams.set("hl", "en");
  url.searchParams.set("tfu", "EgQIABABIgA");
  url.searchParams.set("curr", "");
  return url.toString();
}

export function buildGoogleHotelsUrl(input: HotelSearchInput): string {
  const ths = encodeHotelFilter(input);
  const queryLoc = input.data.location.trim().toLowerCase().replace(/\s+/g, "+");
  const url = new URL(`https://www.google.com/travel/hotels/${encodeURIComponent(queryLoc)}`);
  url.searchParams.set("ths", ths);
  url.searchParams.set("hl", "en");
  url.searchParams.set("curr", "");
  return url.toString();
}

function parseFlightsHtml(html: string): GoogleFlightsResult {
  const sections = extractTopLevelBlocks(
    html,
    "div",
    (openTag) =>
      hasAttr(openTag, "jsname", "IWWDBc") || hasAttr(openTag, "jsname", "YdtKid"),
  );
  const flights: ParsedFlight[] = [];

  for (let sectionIndex = 0; sectionIndex < sections.length; sectionIndex += 1) {
    const section = sections[sectionIndex];
    const ulMatch = section.match(/<ul[^>]*class="[^"]*Rk10dc[^"]*"[^>]*>[\s\S]*?<\/ul>/i);
    if (!ulMatch) continue;
    const ul = ulMatch[0];
    const lis = extractTopLevelBlocks(ul, "li", () => true);
    for (let i = 0; i < lis.length; i += 1) {
      const li = lis[i];
      const ariaLabel = li.match(/aria-label="([^"]+)"/i)?.[1];
      if (!ariaLabel) continue;
      const parsed = parseFlightFromAriaLabel(ariaLabel);
      if (!parsed.name || !Number.isFinite(parsed.price) || parsed.price <= 0) continue;
      const arrivalAhead = parsed.arrival_time_ahead || "";
      flights.push({
        is_best: sectionIndex === 0 && i === 0,
        name: parsed.name,
        departure: parsed.departure,
        arrival: parsed.arrival,
        arrival_time_ahead: arrivalAhead,
        duration: parsed.duration,
        stops: parsed.stops,
        delay: parsed.delay,
        price: parsed.price,
      });
    }
  }

  const currentPriceMatch =
    html.match(/class="[^"]*\bgOatQ\b[^"]*"[^>]*>([^<]+)<\/span>/i)?.[1]?.trim() ?? null;

  const dedupedFlights: ParsedFlight[] = [];
  const seen = new Set<string>();
  for (const flight of flights) {
    const key = `${flight.name}|${flight.departure}|${flight.arrival}|${flight.price}`;
    if (seen.has(key)) continue;
    seen.add(key);
    dedupedFlights.push(flight);
  }
  const sortedByPrice = dedupedFlights.sort((a, b) => (a.price ?? 0) - (b.price ?? 0));
  const inferredPrice = sortedByPrice.length ? sortedByPrice[0].price : null;
  const flightsWithBest = sortedByPrice.map((flight, idx) => ({ ...flight, is_best: idx === 0 }));

  if (!flights.length) {
    throw new Error(`No flights found:\n${html.slice(0, 200)}`);
  }
  return {
    current_price: currentPriceMatch ?? (inferredPrice !== null ? String(inferredPrice) : null),
    flights: flightsWithBest,
  };
}

function parseHotelsHtml(html: string, sortBy?: string, limit?: number): GoogleHotelsResult {
  const cards = extractTopLevelBlocks(html, "div", (open) => hasClass(open, "uaTTDe"));
  const results: ParsedHotel[] = [];

  for (const card of cards) {
    const name = card.match(/<h2[^>]*>([^<]+)<\/h2>/i)?.[1]?.trim();
    if (!name) continue;

    const ratingRaw = card.match(/class="[^"]*\bKFi5wf\b[^"]*lA0BZ[^"]*"[^>]*>([^<]+)<\/span>/i)?.[1];
    const ariaRating = card.match(/aria-label="([^"]*out\s*of\s*5\s*stars[^"]*)"/i)?.[1];
    const rating = toInt(ratingRaw ?? ariaRating?.match(/([0-9.]+)/)?.[1] ?? null);
    const amenities: string[] = [];
    const amenityRe = [
      /class="[^"]*\bLtjZ2d\b[^"]*"[^>]*>([^<]+)<\/span>/gi,
      /class="[^"]*\bamenity\b[^"]*"[^>]*>([^<]+)<\/span>/gi,
      /class="[^"]*feature[^"]*"[^>]*>([^<]+)<\/[^>]*>/gi,
    ];
    for (const re of amenityRe) {
      let m: RegExpExecArray | null;
      while ((m = re.exec(card)) !== null) {
        const candidate = compact(decodeEntities(m[1] ?? ""));
        if (candidate && !amenities.includes(candidate)) {
          amenities.push(candidate);
        }
      }
      if (amenities.length) break;
    }

    const href = card.match(/href="([^"]+)"/i)?.[1];
    const url = href ? (href.startsWith("http") ? href : `https://www.google.com${href}`) : null;
    const rawPrice = card.match(/\$\s*([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]+)?)/)?.[1];
    const price = parsePriceFromText(rawPrice ? `$${rawPrice}` : "");
    if (price === null) continue;
    results.push({
      name,
      price,
      rating,
      amenities,
      url,
    });
  }

  if (!results.length) {
    throw new Error(`No hotels found:\n${html.slice(0, 200)}`);
  }

  if (sortBy === "rating") {
    results.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
  } else if (sortBy === "value") {
    results.sort((a, b) => {
      const av = a.rating && a.price > 0 ? a.rating / a.price : 0;
      const bv = b.rating && b.price > 0 ? b.rating / b.price : 0;
      return bv - av;
    });
  } else {
    results.sort((a, b) => a.price - b.price);
  }

  const hotels = typeof limit === "number" ? results.slice(0, limit) : results;
  const lowest = hotels.length ? Math.min(...hotels.map((h) => h.price).filter((p) => p > 0)) : null;
  return {
    hotels,
    lowest_price: lowest,
    current_price: lowest,
  };
}

export async function fetchFlightsFromGoogle(input: FlightSearchInput): Promise<GoogleFlightsResult> {
  const url = new URL(buildGoogleFlightsUrl(input));
  const res = await fetch(url.toString(), {
    headers: COMMON_HEADERS,
    redirect: "follow",
  });
  if (!res.ok) {
    throw new Error(`Flight search failed with ${res.status} ${res.statusText}`);
  }
  const html = await res.text();
  return parseFlightsHtml(html);
}

export async function fetchHotelsFromGoogle(
  input: HotelSearchInput,
  options: { sortBy?: "price" | "rating" | "value"; limit?: number } = {},
): Promise<GoogleHotelsResult> {
  const url = new URL(buildGoogleHotelsUrl(input));
  const res = await fetch(url.toString(), {
    headers: COMMON_HEADERS,
    redirect: "follow",
  });
  if (!res.ok) {
    throw new Error(`Hotel search failed with ${res.status} ${res.statusText}`);
  }
  const html = await res.text();
  return parseHotelsHtml(html, options.sortBy, options.limit);
}

export async function fetchAirbnbSearch(input: AirbnbSearchInput): Promise<AirbnbSearchResult> {
  const url = buildAirbnbSearchUrl(input);
  const res = await fetch(url, {
    headers: COMMON_HEADERS,
    redirect: "follow",
  });

  if (!res.ok) {
    throw new Error(`Airbnb search failed with ${res.status} ${res.statusText}`);
  }

  const html = await res.text();
  const payload = getAirbnbSearchPayload(html);
  let results = extractAirbnbSearchResults(payload.searchResults);
  if (typeof input.limit === "number" && input.limit > 0) {
    results = {
      airbnbs: results.airbnbs.slice(0, input.limit),
      lowest_price: results.lowest_price,
      current_price: results.current_price,
    };
  }
  return results;
}

export async function fetchAirbnbDetails(input: AirbnbDetailsInput): Promise<AirbnbDetails> {
  const roomUrl = buildAirbnbRoomUrl(input.room_id);
  const res = await fetch(roomUrl, {
    headers: {
      ...COMMON_HEADERS,
      "accept-language": input.language ?? COMMON_HEADERS["accept-language"],
    },
    redirect: "follow",
  });

  if (!res.ok) {
    throw new Error(`Airbnb listing lookup failed with ${res.status} ${res.statusText}`);
  }

  const html = await res.text();
  const payload = getAirbnbDetailsPayload(html);
  const node = payload.node;
  const sharingConfig = payload.sharingMetadata?.sharingConfig ?? null;
  const amenities = collectAirbnbAmenities(node);
  const images = collectAirbnbImages(node, payload.sharingMetadata);
  const host = extractAirbnbHost(node, payload.staySections);

  const rawName =
    node?.description?.name?.localizedStringWithTranslationPreference ||
    node?.description?.name?.localizedString ||
    node?.description?.name?.source ||
    sharingConfig?.title ||
    node?.name;
  const name = typeof rawName === "string" ? rawName.trim() : `Airbnb listing ${input.room_id}`;
  const rating = parseAirbnbRating(sharingConfig?.starRating) ?? parseAirbnbRating(node?.listingRatingStats?.rating);
  const review_count = parseAirbnbReviewCount(sharingConfig?.reviewCount) ?? parseAirbnbReviewCount(
    node?.listingRatingStats?.reviewCount,
  );

  const coordinates =
    node?.location?.coordinate ??
    node?.demandStayListing?.location?.coordinate ??
    null;
  const location = coordinates
    ? {
        lat: typeof coordinates.latitude === "number" ? coordinates.latitude : null,
        lng: typeof coordinates.longitude === "number" ? coordinates.longitude : null,
      }
    : null;

  const rawDescription =
    node?.sectionedDescription?.summary?.text ??
    node?.summary ??
    findFirstHtmlText(payload.staySections) ??
    null;

  return {
    name,
    url: roomUrl,
    rating,
    amenities: amenities.length ? amenities : null,
    images: images.length ? images : null,
    review_count,
    description: rawDescription === null || typeof rawDescription === "string" ? (rawDescription ? rawDescription : null) : null,
    location,
    host_name: host.host_name,
    is_superhost: host.is_superhost,
  };
}
