/**
 * The data contract. Every source (JSON today, the ERP API later) must return
 * data that passes these schemas; the app only ever sees parsed values.
 */
import { z } from "zod";

/** "2026-12-20": a calendar date with no time zone. */
export const IsoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD");
export const Url = z.url();
/** A link inside the site ("#layout", "/projects/dwc-2") or an absolute URL. */
export const Href = z.string().regex(/^(#|\/|https?:\/\/|tel:|mailto:)/, "Expected a link");
const Point = z.tuple([z.number(), z.number()]);
const Ring = z.array(Point).min(3);

// ---------------------------------------------------------------- inventory
export const UnitStatus = z.enum(["Available", "Hold", "Sold"]);
export const UnitType = z.enum(["plot", "shop"]);
export const Facing = z.enum(["North", "South", "East", "West"]);

export const UnitGeometry = z.object({
  /** Outline in metres, origin at the site's bottom-left, y pointing north. */
  polygon: Ring,
  /** Point inside the outline where its number is drawn. */
  labelPoint: Point,
});

export const Unit = z.object({
  id: z.string().min(1), // "DWC2-001"
  projectId: z.string().min(1),
  unitType: UnitType,
  number: z.number().int().positive(),
  areaSqYd: z.number().positive(),
  /** Preferential Location Charge category from the sheet; the site shows a tag, never a rate. */
  plcCategory: z.number().int().positive().nullable(),
  surveyNos: z.array(z.string()),
  facing: Facing,
  status: UnitStatus,
  /** null when the layout has no outline for this unit yet. */
  geometry: UnitGeometry.nullable(),
});

export const SiteMap = z.object({
  projectId: z.string(),
  inventoryAsOf: IsoDate,
  /** Width and height of the site in metres. */
  size: Point,
  boundary: Ring,
  greens: z.array(Ring),
  commonPlots: z.array(z.object({ label: z.string(), polygon: Ring })),
  roadLabels: z.array(z.object({ widthM: z.number(), at: Point, rotation: z.number() })),
});

/**
 * 3D site, derived from the CAD layout by scripts/blender/prepare_site.py.
 * Points are [east, north] metres from the centre of the site.
 */
const XY = z.tuple([z.number(), z.number()]);
const Area = z.object({ outer: z.array(XY), holes: z.array(z.array(XY)) });
const Rect = z.object({ centre: XY, size: XY });
export const Site3D = z.object({
  projectId: z.string(),
  /** Centre of the site in CAD metres (subtract from layout points). */
  centre: XY,
  boundary: z.array(Area),
  /** Kerbed blocks the plots sit on (plots plus a footpath ring). */
  pads: z.array(Area),
  greens: z.array(Area),
  commons: z.array(Area),
  roads: z.array(Area),
  internalRoads: z.array(z.object({ widthM: z.number(), line: z.array(XY), entrance: z.boolean().optional() })),
  approachRoads: z.array(z.object({ widthM: z.number(), line: z.array(XY) })),
  gate: z.object({ at: XY, rotationDeg: z.number(), widthM: z.number() }).nullable(),
  wall: z.array(z.array(XY)),
  lights: z.array(z.object({ at: XY, facing: z.number() })),
  trees: z.array(XY),
  benches: z.array(z.object({ at: XY, rotationDeg: z.number() })),
  community: z.object({ label: z.string(), rotationDeg: z.number(), building: Rect, parking: Rect }).nullable(),
  /** Per unit id: rectangle size, width of the nearest road, distance to the nearest park. */
  plotFacts: z.record(
    z.string(),
    z.object({ widthM: z.number(), depthM: z.number(), roadWidthM: z.number().nullable(), parkM: z.number().nullable() }),
  ),
});

// ---------------------------------------------------------------- content
/** Steps of the 3D explore stage. More arrive with the tower, show flat and tour. */
export const ExploreStepId = z.enum(["city", "plots", "sunlight", "tower", "flat", "tour"]);
export const ProjectStatus = z.enum(["new-launch", "ongoing", "completed", "sold-out", "upcoming"]);
export const EnquiryIntent = z.enum(["price", "site-visit", "general"]);
export const Image = z.object({ src: z.string().min(1), alt: z.string().min(1) });
export const Link = z.object({ label: z.string().min(1), href: Href });
export const Stat = z.object({ value: z.string().min(1), label: z.string().min(1) });

export const Office = z.object({
  label: z.string(),
  address: z.string(),
  mapUrl: Url.nullable(),
});

/** Heading copy of a home-page section; `accent` is set in the italic gold face after the title. */
const SectionCopy = z.object({
  id: z.string(),
  eyebrow: z.string().optional(),
  title: z.string(),
  accent: z.string().optional(),
  subtitle: z.string(),
});

export const SiteConfig = z.object({
  brand: z.object({
    name: z.string(),
    legalName: z.string(),
    tagline: z.string(),
    /** Mark on a transparent background; width × height in px for layout. */
    logo: Image.extend({ width: z.number().int().positive(), height: z.number().int().positive() }),
    /** Browser and home-screen icons, served from public/. */
    icons: z.object({ favicon: z.string().min(1), icon: z.string().min(1), apple: z.string().min(1) }),
    /** The logo's colour, for theme-color and anywhere the brand is drawn outside CSS. */
    color: z.string().regex(/^#[0-9a-f]{6}$/i),
  }),
  seo: z.object({ title: z.string(), description: z.string(), siteUrl: Url }),
  contact: z.object({
    phones: z.array(z.object({ label: z.string(), number: z.string(), href: Href })).min(1),
    email: z.email(),
    whatsapp: Href.nullable(),
    offices: z.array(Office).min(1),
  }),
  social: z.array(z.object({ network: z.string(), href: Url })),
  navigation: z.array(Link),
  sections: z.object({
    hero: z.object({
      projectId: z.string(),
      eyebrow: z.string(),
      title: z.string(),
      /** Word(s) after the title, set in the italic accent face. */
      titleAccent: z.string().optional(),
      subtitle: z.string(),
      primaryCta: Link,
      secondaryCta: Link,
    }),
    layout: z.object({ id: z.string(), title: z.string(), subtitle: z.string(), projectId: z.string() }),
    projects: SectionCopy,
    approvals: SectionCopy,
    amenities: SectionCopy.extend({ projectId: z.string() }),
    about: SectionCopy,
    pillars: SectionCopy,
    /** The free site-visit band. */
    visit: SectionCopy.extend({ steps: z.array(z.string()), cta: Link }),
    explore: z.object({
      id: z.string(),
      title: z.string(),
      subtitle: z.string(),
      steps: z.array(
        z.object({
          id: ExploreStepId,
          number: z.string(),
          label: z.string(),
          title: z.string(),
          subtitle: z.string(),
        }),
      ),
    }),
    location: SectionCopy,
    enquiry: SectionCopy,
  }),
  about: z.object({
    body: z.array(z.string()),
    stats: z.array(Stat),
    pillars: z.array(z.object({ title: z.string(), body: z.string(), icon: z.string() })),
  }),
  /** UI wording, so no copy lives in components. */
  labels: z.object({
    askForPrice: z.string(),
    loading: z.string(),
    enquireNow: z.string(),
    callNow: z.string(),
    downloadBrochure: z.string(),
    viewLayout: z.string(),
    plotNo: z.string(),
    area: z.string(),
    sqYd: z.string(),
    facing: z.string(),
    surveyNo: z.string(),
    status: z.string(),
    preferredLocation: z.string(),
    layoutAsOf: z.string(),
    notOnMap: z.string(),
    statuses: z.record(UnitStatus, z.string()),
    facings: z.record(Facing, z.string()),
    projectStatuses: z.record(ProjectStatus, z.string()),
    viewDetails: z.string(),
    skipToContent: z.string(),
    openMenu: z.string(),
    closeMenu: z.string(),
    toggleTheme: z.string(),
    close: z.string(),
    sqM: z.string(),
    totalPlots: z.string(),
    availableNow: z.string(),
    plotSizes: z.string(),
    searchPlot: z.string(),
    searchPlaceholder: z.string(),
    noMatch: z.string(),
    filterStatus: z.string(),
    filterFacing: z.string(),
    all: z.string(),
    /** "{count} plots match" */
    plotsMatch: z.string(),
    zoomIn: z.string(),
    zoomOut: z.string(),
    resetView: z.string(),
    mapHint: z.string(),
    /** "{project}", "{count}" */
    mapDescription: z.string(),
    selectPlotPrompt: z.string(),
    nearby: z.string(),
    offices: z.string(),
    getDirections: z.string(),
    /** Full-screen 3D viewer in the hero. Placeholders in {braces}. */
    viewer: z.object({
      /** Mobile plot sheet: expand / collapse the full details. */
      moreDetails: z.string(),
      lessDetails: z.string(),
      region: z.string(),
      liveInventory: z.string(),
      /** "{count}" */
      plotsCount: z.string(),
      onlyAvailable: z.string(),
      skipIntro: z.string(),
      replayIntro: z.string(),
      drone: z.string(),
      nearby: z.string(),
      distanceM: z.string(),
      distanceKm: z.string(),
      playSun: z.string(),
      pauseSun: z.string(),
      droneStop: z.string(),
      hint: z.string(),
      hintTouch: z.string(),
      /** "{number}", "{area}" */
      tooltip: z.string(),
      dimensions: z.string(),
      /** "{width}", "{depth}" */
      dimensionsValue: z.string(),
      /** "{width}", "{depth}" in feet */
      dimensionsFeet: z.string(),
      road: z.string(),
      /** "{width}" */
      roadValue: z.string(),
      roadMark: z.string(),
      homeBuilt: z.string(),
      underConstruction: z.string(),
      onPlot: z.string(),
      vacant: z.string(),
      homesSummary: z.string(),
      roadNote: z.string(),
      park: z.string(),
      /** "{distance}" */
      parkValue: z.string(),
      parkNext: z.string(),
      parkNote: z.string(),
      bookVisit: z.string(),
      sampleVilla: z.string(),
      zones: z.string(),
      roads: z.string(),
      gate: z.string(),
      community: z.string(),
      /** "{zone}" */
      zone: z.string(),
      northUp: z.string(),
      resetView: z.string(),
      /** "{project}" */
      description: z.string(),
      sunlight: z.string(),
    }),
    explore: z.object({
      steps: z.string(),
      loading3d: z.string(),
      no3d: z.string(),
      play: z.string(),
      pause: z.string(),
      dragHint: z.string(),
      /** "{project}" */
      flyoverDescription: z.string(),
      /** "{project}", "{time}" */
      sunDescription: z.string(),
      time: z.string(),
      season: z.string(),
      /** "{elevation}", "{direction}" */
      sunUp: z.string(),
      sunDown: z.string(),
      directions: z.record(z.enum(["N", "NE", "E", "SE", "S", "SW", "W", "NW"]), z.string()),
      north: z.string(),
    }),
    navPrimary: z.string(),
    navFooter: z.string(),
    /** Accessible names of social networks, keyed like `social[].network`. */
    social: z.record(z.string(), z.string()),
    form: z.object({
      name: z.string(),
      phone: z.string(),
      email: z.string(),
      message: z.string(),
      optional: z.string(),
      intent: z.string(),
      intents: z.record(EnquiryIntent, z.string()),
      removePlot: z.string(),
      submit: z.string(),
      submitting: z.string(),
      successTitle: z.string(),
      /** "{reference}" */
      successBody: z.string(),
      /** "{phone}" */
      error: z.string(),
      consent: z.string(),
      phoneHint: z.string(),
      /** Example text inside each empty field. */
      placeholders: z.object({ name: z.string(), phone: z.string(), email: z.string(), message: z.string() }),
      /** Pop-up shown when the form runs in demo mode and nothing is saved. */
      demoNotice: z.object({ title: z.string(), body: z.string(), close: z.string() }),
      /** One friendly message per field, shown instead of the validator's text. */
      errors: z.object({ name: z.string(), phone: z.string(), email: z.string(), message: z.string() }),
    }),
  }),
  footer: z.object({ note: z.string(), links: z.array(Link) }),
});

export const Project = z.object({
  id: z.string().min(1),
  slug: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string(),
  shortName: z.string(),
  status: ProjectStatus.nullable(),
  unitType: UnitType,
  /** Listed in the Projects section. */
  listed: z.boolean(),
  /** Has unit data and outlines for the live layout. */
  hasInteractiveLayout: z.boolean(),
  tagline: z.string(),
  summary: z.string(),
  highlights: z.array(z.string()),
  amenityIds: z.array(z.string()),
  connectivity: z.array(z.object({ place: z.string(), distance: z.string().nullable() })),
  image: Image.nullable(),
  documents: z.array(Link),
  detailsUrl: Url.nullable(),
});

export const Approval = z.object({
  id: z.string(),
  title: z.string(),
  authority: z.string().nullable(),
  reference: z.string().nullable(),
  date: IsoDate.nullable(),
  projectIds: z.array(z.string()),
  document: Link.nullable(),
});

export const Amenity = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  /** Icon key from the app's icon set. */
  icon: z.string(),
});

export const Location = z.object({
  title: z.string(),
  summary: z.string(),
  coordinates: z.object({ lat: z.number(), lng: z.number() }).nullable(),
  mapUrl: Url.nullable(),
  landmarks: z.array(
    z.object({
      name: z.string(),
      category: z.enum(["airport", "road", "rail", "industry", "city", "infrastructure"]),
      description: z.string().nullable(),
      distance: z.string().nullable(),
    }),
  ),
  facts: z.array(Stat),
});

export const HeroScene = z.object({
  projectId: z.string(),
  model: z.string().nullable(),
  poster: Image.nullable(),
  /** Camera path in site metres: [x, height, y] points the flythrough follows. */
  cameraPath: z.array(z.tuple([z.number(), z.number(), z.number()])),
  lookAt: z.array(z.tuple([z.number(), z.number(), z.number()])),
  durationS: z.number().positive(),
  /** Local time (hours, IST) of the sun in the hero; the date is the sunlight study's default season. */
  sunHour: z.number().min(0).max(24).optional(),
  /** Drone orbit: full turns around the site after the flight path, and seconds per turn. */
  drone: z
    .object({ turns: z.number().min(0).default(1), secondsPerTurn: z.number().positive().default(26) })
    .optional(),
});

// ---------------------------------------------------------------- enquiry
const IndianMobile = /^(?:\+?91[\s-]?)?[6-9]\d{9}$/;

export const EnquiryInput = z.object({
  name: z.string().trim().min(2).max(80),
  phone: z
    .string()
    .trim()
    .transform((s) => s.replace(/[\s-]/g, ""))
    .refine((s) => IndianMobile.test(s), "Enter a valid 10-digit mobile number"),
  email: z
    .string()
    .trim()
    .max(120)
    .pipe(z.union([z.literal(""), z.email()]))
    .transform((s) => s || undefined)
    .optional(),
  message: z.string().trim().max(1000).optional(),
  intent: EnquiryIntent,
  projectId: z.string().optional(),
  unitId: z.string().optional(),
  /** Honeypot: real people leave it empty. */
  website: z.string().max(0).optional(),
});

export const EnquiryResult = z.object({
  ok: z.literal(true),
  reference: z.string(),
  /** True when nothing was sent or saved (demo mode, no delivery configured). */
  demo: z.boolean().optional(),
});

// ---------------------------------------------------------------- sunlight
export const SunlightStudy = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  utcOffsetMinutes: z.number().int(),
  startHour: z.number().min(0).max(24),
  endHour: z.number().min(0).max(24),
  defaultHour: z.number().min(0).max(24),
  stepMinutes: z.number().int().positive(),
  seasons: z.array(z.object({ id: z.string(), label: z.string(), date: IsoDate })).min(1),
  defaultSeason: z.string(),
});

// ---------------------------------------------------------------- demo (sample data)
export const DemoSettings = z.object({
  enabled: z.boolean(),
  badge: z.string(),
  badgeTitle: z.string(),
  notice: z.string(),
});

/**
 * A place around a project (school, hospital, market...), by compass bearing
 * (degrees clockwise from north) and distance from the site centre. Real
 * places come from the backend (ERP, or OpenStreetMap at data build time);
 * until then demo mode supplies samples.
 */
export const PlaceKind = z.enum(["school", "college", "hospital", "market", "township", "office", "industry", "temple", "park", "airport", "station", "expressway"]);
export const Place = z.object({
  id: z.string(),
  name: z.string(),
  kind: PlaceKind,
  bearingDeg: z.number().min(0).max(360),
  distanceM: z.number().positive(),
});

/**
 * A facility inside the society (temple, pool, play area...). Placement is not
 * stored: the 3D scene puts each one, in order, on the largest open green left.
 */
export const FacilityKind = z.enum(["temple", "pool", "playground", "gym", "pavilion", "garden"]);
export const Facility = z.object({ id: z.string(), name: z.string(), kind: FacilityKind });

export const DemoInventory = z.object({
  projectId: z.string(),
  /** Unit id → sample status. Units not listed keep their real status. */
  statuses: z.record(z.string(), UnitStatus),
  /** Sample houses for the 3D scenes, built on the unit's outline. */
  buildings: z.array(
    z.object({
      unitId: z.string(),
      /** Storeys of the finished home; for one under construction, storeys framed so far. */
      floors: z.number().int().min(1).max(4),
      stage: z.enum(["built", "under-construction"]).default("built"),
    }),
  ),
  /** Sample places around the site for the 3D surroundings. */
  surroundings: z.array(Place).default([]),
  /** Sample facilities inside the society for the 3D scene. */
  facilities: z.array(Facility).default([]),
});
