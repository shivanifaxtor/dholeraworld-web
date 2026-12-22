"use client";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import { ChevronDown, ChevronUp, Compass, Home, Pause, Plane, Square, Minus, Play, Plus, RotateCcw, Search, SkipForward, Star, Sun, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePlotParam } from "@/hooks/use-plot-param";
import { useMediaQuery, useReducedMotion } from "@/hooks/use-media-query";
import { isPreferredLocation } from "@/lib/data/units";
import { formatArea, sqYdToSqM } from "@/lib/format/area";
import { formatHour, localInstant, sunDirection, sunPosition, daylightHours } from "@/lib/solar";
import { fill } from "@/lib/text";
import { cn } from "@/lib/utils";
import { hasWebGL } from "@/lib/webgl";
import { BrandLoader } from "@/components/common/brand-loader";
import type { DemoSettings, Facility, HeroScene, Home as PlotHome, SiteConfig, Place, SiteLabels, Site3D, SunlightStudy, Unit, UnitStatus } from "@/lib/data/types";
import type { CameraCommand } from "./viewer-scene";

const ViewerScene = dynamic(() => import("./viewer-scene"), { ssr: false });

const M_TO_FT = 3.28084;
const STATUS_DOT: Record<UnitStatus, string> = { Available: "bg-[var(--scene-available)]", Hold: "bg-[var(--scene-hold)]", Sold: "bg-[var(--scene-booked)]" };

type Props = {
  site3d: Site3D;
  units: Unit[];
  projectName: string;
  hero: HeroScene;
  sunlight: SunlightStudy;
  labels: SiteLabels;
  demo: DemoSettings | null;
  enquiryHref: string;
  /** Places around the site; demo marks sample ones. */
  surroundings: { places: Place[]; facilities: Facility[]; demo: boolean };
  homes: PlotHome[];
  /** Brand mark for the loading screen. */
  logo: SiteConfig["brand"]["logo"];
  /** Headline, text and CTAs, rendered on the server. */
  children: React.ReactNode;
};

const noop = () => () => {};
export function HeroViewer({ site3d, units, projectName, hero, sunlight, labels, demo, enquiryHref, surroundings, homes, logo, children }: Props) {
  const v = labels.viewer;
  const reducedMotion = useReducedMotion();
  const lite = useMediaQuery("(max-width: 767px), (pointer: coarse)");
  const webgl = useSyncExternalStore(noop, hasWebGL, () => true);

  const [selectedId, setSelectedId] = usePlotParam();
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [query, setQuery] = useState("");
  const [villaId, setVillaId] = useState<string | null>(null);
  // Mobile: the plot sheet opens small (peek) so the 3D stays visible; expand for full details.
  const [sheetExpanded, setSheetExpanded] = useState(false);
  const [droneOn, setDroneOn] = useState(false);
  const [command, setCommand] = useState<CameraCommand | null>(null);
  const [introRun, setIntroRun] = useState(1);
  const [flying, setFlying] = useState(!reducedMotion);
  const season = sunlight.seasons.find((s) => s.id === sunlight.defaultSeason) ?? sunlight.seasons[0];
  // The slider runs from that day's real sunrise to sunset at the site (startHour/endHour are only a fallback).
  const day = useMemo(
    () => daylightHours(season.date, sunlight.latitude, sunlight.longitude, sunlight.utcOffsetMinutes, sunlight.stepMinutes, { start: sunlight.startHour, end: sunlight.endHour }),
    [season.date, sunlight],
  );
  const [hour, setHour] = useState(() => Math.min(day.end, Math.max(day.start, hero.sunHour ?? sunlight.defaultHour)));
  const [sunPlaying, setSunPlaying] = useState(false);
  const compassRef = useRef<HTMLSpanElement>(null);

  // "Pick a plot" links anywhere on the page: end the intro, come down over the plots, focus the search.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[href="#plot-search"]');
      if (!a) return;
      e.preventDefault();
      rootRef.current?.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "end" });
      setDroneOn(false);
      setFlying(false);
      setIntroRun(0);
      setCommand((c) => ({ kind: "plots", n: (c?.n ?? 0) + 1 }));
      window.setTimeout(() => document.getElementById("plot-search")?.focus({ preventScroll: true }), 400);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [reducedMotion]);

  // "Play the day": sweep the sun from morning to evening (about 12 s), then stop.
  useEffect(() => {
    if (!sunPlaying) return;
    let raf = 0, last = performance.now();
    const span = day.end - day.start;
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      let done = false;
      setHour((h) => {
        const next = Math.min(day.end, (h >= day.end ? day.start : h) + (span / 12) * dt);
        done = next >= day.end;
        return next;
      });
      if (done) setSunPlaying(false);
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [sunPlaying, day.start, day.end]);
  const rootRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(true);
  const [sceneReady, setSceneReady] = useState(false);

  // Stop rendering when the hero is scrolled away.
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setActive(e.isIntersecting), { threshold: 0.02 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const byId = useMemo(() => new Map(units.map((u) => [u.id, u])), [units]);
  const selected = selectedId ? byId.get(selectedId) ?? null : null;
  const counts = useMemo(() => {
    const c: Record<UnitStatus, number> = { Available: 0, Hold: 0, Sold: 0 };
    for (const u of units) c[u.status]++;
    return c;
  }, [units]);

  const isVisible = useCallback((u: Unit) => !onlyAvailable || u.status === "Available", [onlyAvailable]);

  const select = useCallback(
    (id: string | null) => {
      setSelectedId(id);
      if (id !== villaId) setVillaId(null);
      setSheetExpanded(false);
    },
    [setSelectedId, villaId],
  );

  const sun = useMemo(() => {
    const pos = sunPosition(localInstant(season.date, hour, sunlight.utcOffsetMinutes), sunlight.latitude, sunlight.longitude);
    return { direction: sunDirection(pos), elevation: pos.elevation };
  }, [hour, season.date, sunlight]);

  const onSearch = (value: string) => {
    setQuery(value);
    const n = Number(value.trim());
    const hit = Number.isInteger(n) ? units.find((u) => u.number === n && u.geometry) : undefined;
    if (hit) select(hit.id);
  };

  const parkText = useCallback((m: number) => (m < 5 ? v.parkNext : fill(v.parkValue, { distance: Math.round(m) })), [v]);
  // What stands on a booked plot: a finished home, one being built, or nothing yet.
  const homeOf = useMemo(() => new Map(homes.map((h) => [h.unitId, h])), [homes]);
  const onPlot = useCallback(
    (u: Unit) => {
      if (u.status !== "Sold") return null;
      const h = homeOf.get(u.id);
      return h ? (h.stage === "built" ? v.homeBuilt : v.underConstruction) : v.vacant;
    },
    [homeOf, v],
  );
  const sceneLabels = useMemo(
    () => ({
      plotCard: (u: Unit) => {
        const f = site3d.plotFacts[u.id];
        const rows: [string, string][] = [
          [labels.area, `${formatArea(u.areaSqYd)} ${labels.sqYd} · ${formatArea(sqYdToSqM(u.areaSqYd))} ${labels.sqM}`],
        ];
        if (f) {
          rows.push([v.dimensions, fill(v.dimensionsValue, { width: f.widthM.toFixed(1), depth: f.depthM.toFixed(1) })]);
          rows.push(["", fill(v.dimensionsFeet, { width: Math.round(f.widthM * M_TO_FT), depth: Math.round(f.depthM * M_TO_FT) })]);
        }
        rows.push([labels.facing, labels.facings[u.facing]]);
        const built = onPlot(u);
        if (built) rows.push([v.onPlot, built]);
        if (f?.roadWidthM != null) rows.push([v.road, fill(v.roadValue, { width: f.roadWidthM })]);
        if (f?.parkM != null) rows.push([v.park, parkText(f.parkM)]);
        if (isPreferredLocation(u)) rows.push([labels.preferredLocation, "★"]);
        rows.push([labels.surveyNo, u.surveyNos.join(", ")]);
        // Short lines printed on the plot itself.
        const plate = [
          `${formatArea(u.areaSqYd)} ${labels.sqYd}` + (f ? ` · ${f.widthM.toFixed(1)} × ${f.depthM.toFixed(1)} m` : ""),
          [labels.facings[u.facing], f?.roadWidthM != null ? fill(v.roadValue, { width: f.roadWidthM }) : null].filter(Boolean).join(" · "),
        ];
        return { title: `${labels.plotNo} ${u.number}`, status: labels.statuses[u.status], rows, plate };
      },
      measure: (m: number) => `${m.toFixed(1)} m · ${Math.round(m * M_TO_FT)} ft`,
      road: (w: number) => fill(v.roadValue, { width: w }),
      roadMark: (w: number) => fill(v.roadMark, { width: w }),
      tooltip: (u: Unit) => fill(v.tooltip, { number: u.number, area: formatArea(u.areaSqYd) }) + (u.status === "Available" ? "" : ` · ${labels.statuses[u.status]}`),
      tile: (u: Unit): [string, string, string | null] => [
        String(u.number),
        `${formatArea(u.areaSqYd)} ${labels.sqYd}`,
        u.status === "Available" ? null : u.status === "Sold" && homeOf.has(u.id) ? `${labels.statuses[u.status]} · ${onPlot(u)}` : labels.statuses[u.status],
      ],
      gate: v.gate,
      community: v.community,
      zone: (z: string) => fill(v.zone, { zone: z }),
      demo: demo?.badge ?? null,
      description: fill(v.description, { project: projectName }),
    }),
    [v, demo, projectName, labels, site3d, parkText, onPlot, homeOf],
  );

  const placeLabels = useMemo(
    () => ({
      name: (p: Place) => p.name,
      distance: (p: Place) =>
        p.distanceM < 1000
          ? fill(v.distanceM, { distance: Math.round(p.distanceM / 10) * 10 })
          : fill(v.distanceKm, { distance: (p.distanceM / 1000).toFixed(1) }),
      demo: surroundings.demo ? (demo?.badge ?? null) : null,
    }),
    [v, surroundings.demo, demo],
  );

  const facts = selected ? site3d.plotFacts[selected.id] : undefined;
  const panelOpen = !!selected;

  return (
    <div ref={rootRef} data-viewer-root className="absolute inset-0 overflow-hidden bg-muted text-foreground">
      {/* 3D scene */}
      {webgl ? (
        <div className="absolute inset-0">
          <ViewerScene
            site={site3d}
            units={units}
            projectName={projectName}
            intro={{ path: hero.cameraPath, lookAt: hero.lookAt, durationS: hero.durationS }}
            introRun={reducedMotion ? 0 : introRun}
            drone={{ turns: hero.drone?.turns ?? 0, secondsPerTurn: hero.drone?.secondsPerTurn ?? 26 }}
            droneOn={droneOn}
            onDroneEnd={() => setDroneOn(false)}
            onIntroEnd={() => setFlying(false)}
            sun={sun}
            hoveredId={hoveredId}
            selectedId={selected?.id ?? null}
            onHover={setHoveredId}
            onSelect={select}
            isVisible={isVisible}
            villaId={villaId}
            command={command}
            compassRef={compassRef}
            lite={lite}
            reducedMotion={reducedMotion}
            labels={sceneLabels}
            places={surroundings.places}
            facilities={surroundings.facilities}
            homes={homes}
            facilitiesDemo={surroundings.demo ? (demo?.badge ?? null) : null}
            placeLabels={placeLabels}
            active={active}
            onReady={() => setSceneReady(true)}
          />
          <BrandLoader logo={logo} label={labels.explore.loading3d} done={sceneReady} className="absolute inset-0 z-[5]" />
        </div>
      ) : (
        <p className="absolute inset-x-4 top-1/2 text-center text-sm text-foreground">{labels.explore.no3d}</p>
      )}

      {/* Scrims keep the copy readable over a bright scene */}
      {/* Theme-coloured scrims: ivory in light mode, charcoal in dark, so the copy always has contrast. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,color-mix(in_oklab,var(--background)_88%,transparent)_0%,color-mix(in_oklab,var(--background)_55%,transparent)_34%,transparent_60%)] max-lg:bg-[linear-gradient(0deg,color-mix(in_oklab,var(--background)_92%,transparent)_0%,color-mix(in_oklab,var(--background)_50%,transparent)_38%,transparent_58%)]" />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-36 bg-gradient-to-b from-background/50 to-transparent" />

      {/* Inventory bar */}
      <div className="absolute inset-x-3 top-3 z-20 sm:inset-x-6 lg:inset-x-10 lg:top-5">
        <div data-label-avoid className="viewer-glass flex flex-wrap items-center gap-x-5 gap-y-2 rounded-2xl px-3 py-2.5 sm:px-4 sm:py-3 lg:px-6">
          <div className="hidden min-w-0 lg:block">
            <p className="text-xs font-semibold text-gold">{projectName}</p>
            <p className="text-sm text-muted-foreground">
              {v.liveInventory} · {fill(v.plotsCount, { count: units.length })}
            </p>
            {homes.length > 0 && (
              <p className="text-xs text-muted-foreground">
                {fill(v.homesSummary, { built: homes.filter((h) => h.stage === "built").length, building: homes.filter((h) => h.stage === "under-construction").length })}
              </p>
            )}
          </div>
          <dl className="flex items-center gap-4 max-sm:flex-1 sm:gap-6 lg:border-l lg:border-foreground/10 lg:pl-5">
            {(Object.keys(counts) as UnitStatus[]).map((s) => (
              <div key={s} className="flex items-center gap-2">
                <span className={cn("size-2.5 rounded-full", STATUS_DOT[s])} aria-hidden />
                <div>
                  <dd className="tabular text-lg leading-none font-semibold sm:text-xl">{counts[s]}</dd>
                  <dt className="text-xs text-muted-foreground">{labels.statuses[s]}</dt>
                </div>
              </div>
            ))}
          </dl>
          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 max-sm:order-last md:border-l md:border-foreground/10 md:pl-5">
            <input type="checkbox" className="peer sr-only" checked={onlyAvailable} onChange={(e) => setOnlyAvailable(e.target.checked)} />
            <span className="relative h-6 w-10 rounded-full bg-foreground/20 transition-colors peer-checked:bg-[var(--scene-available)] peer-focus-visible:ring-2 peer-focus-visible:ring-ring after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-background after:shadow-sm after:transition-transform peer-checked:after:translate-x-4" aria-hidden />
            <span className="text-sm font-medium">{v.onlyAvailable}</span>
          </label>
          <div className="relative ml-auto max-sm:min-w-0 max-sm:flex-1 max-sm:order-last sm:w-44">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input
              id="plot-search"
              type="search"
              inputMode="numeric"
              value={query}
              onChange={(e) => onSearch(e.target.value)}
              placeholder={labels.searchPlaceholder}
              aria-label={labels.searchPlot}
              className="h-11 w-full rounded-full border border-foreground/15 bg-background/60 pr-3 pl-9 text-sm text-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            />
          </div>
          {demo && (
            <span title={demo.badgeTitle} className="max-sm:order-1 rounded-full border border-gold/50 px-2 py-0.5 text-xs font-semibold text-gold">
              {demo.badge}
            </span>
          )}
        </div>
      </div>

      {/* Headline (server-rendered) */}
      <div
        className={cn(
          "pointer-events-none absolute inset-x-4 bottom-24 z-10 transition-opacity duration-300 sm:inset-x-6 lg:top-1/2 lg:right-auto lg:bottom-auto lg:left-10 lg:w-[34rem] lg:-translate-y-[38%]",
          panelOpen && "pointer-events-none opacity-0",
        )}
      >
        <div className="pointer-events-auto" data-label-avoid={panelOpen ? undefined : ""}>
          {children}
        </div>
      </div>

      {/* Plot panel: side panel on large screens, bottom sheet below */}
      {selected && (
        <aside
          data-label-avoid
          aria-label={`${labels.plotNo} ${selected.number}`}
          className="viewer-glass viewer-glass-solid absolute inset-x-0 bottom-0 z-30 max-h-[60svh] overflow-y-auto overscroll-contain rounded-t-3xl px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-5 lg:inset-x-auto lg:top-28 lg:right-6 lg:bottom-auto lg:max-h-[calc(100%-8.5rem)] lg:w-[24rem] lg:rounded-3xl"
        >
          <button
            type="button"
            onClick={() => setSheetExpanded((x) => !x)}
            aria-expanded={sheetExpanded}
            aria-label={sheetExpanded ? v.lessDetails : v.moreDetails}
            className="mx-auto mb-1 flex h-6 w-16 items-center justify-center lg:hidden"
          >
            <span className="h-1 w-10 rounded-full bg-foreground/25" aria-hidden />
          </button>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-gold">{projectName}</p>
              <h2 className="font-heading text-2xl sm:text-3xl">
                {labels.plotNo} <span className="tabular">{selected.number}</span>
              </h2>
            </div>
            <Button variant="glass" size="icon" onClick={() => select(null)} aria-label={labels.close}>
              <X aria-hidden />
            </Button>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <span className="inline-flex items-center gap-2 rounded-full bg-foreground/8 px-3 py-1 text-sm font-medium">
              <span className={cn("size-2 rounded-full", STATUS_DOT[selected.status])} aria-hidden />
              {labels.statuses[selected.status]}
            </span>
            {isPreferredLocation(selected) && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-gold/15 px-3 py-1 text-sm font-medium text-gold">
                <Star className="size-3.5" aria-hidden /> {labels.preferredLocation}
              </span>
            )}
          </div>
          {/* Mobile peek: the key facts in one line */}
          <p className={cn("mt-2 text-sm text-muted-foreground lg:hidden", sheetExpanded && "hidden")}>
            <span className="tabular font-semibold text-foreground">{formatArea(selected.areaSqYd)}</span> {labels.sqYd} · {labels.facings[selected.facing]}
            {facts && <> · <span className="tabular">{fill(v.dimensionsValue, { width: facts.widthM.toFixed(1), depth: facts.depthM.toFixed(1) })}</span></>}
          </p>
          <dl className={cn("mt-4 divide-y divide-foreground/10 rounded-2xl border border-foreground/10 text-sm", !sheetExpanded && "max-lg:hidden")}>
            <Row k={labels.area} v={<><span className="tabular">{formatArea(selected.areaSqYd)}</span> {labels.sqYd}</>} sub={<><span className="tabular">{formatArea(sqYdToSqM(selected.areaSqYd))}</span> {labels.sqM}</>} />
            {facts && (
              <Row
                k={v.dimensions}
                v={<span className="tabular">{fill(v.dimensionsValue, { width: facts.widthM.toFixed(1), depth: facts.depthM.toFixed(1) })}</span>}
                sub={fill(v.dimensionsFeet, { width: Math.round(facts.widthM * M_TO_FT), depth: Math.round(facts.depthM * M_TO_FT) })}
              />
            )}
            <Row k={labels.facing} v={labels.facings[selected.facing]} />
            {onPlot(selected) && <Row k={v.onPlot} v={onPlot(selected)} />}
            {facts?.roadWidthM != null && <Row k={v.road} v={fill(v.roadValue, { width: facts.roadWidthM })} sub={v.roadNote} />}
            {facts?.parkM != null && <Row k={v.park} v={parkText(facts.parkM)} sub={v.parkNote} />}
            <Row k={labels.surveyNo} v={<span className="tabular">{selected.surveyNos.join(", ")}</span>} />
          </dl>
          <div className="mt-3 grid gap-2 lg:mt-4">
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
              <Button asChild size="lg">
                <a href={enquiryHref}>{labels.askForPrice}</a>
              </Button>
              <Button
                variant="glass"
                size="lg"
                className="lg:hidden"
                aria-pressed={villaId === selected.id}
                onClick={() => {
                  // Mobile: shrink the sheet so the sample villa is visible.
                  setSheetExpanded(false);
                  setVillaId(villaId === selected.id ? null : selected.id);
                }}
              >
                <Home aria-hidden /> {v.sampleVilla}
              </Button>
            </div>
            <div className={cn("grid grid-cols-2 gap-2", !sheetExpanded && "max-lg:hidden")}>
              <Button asChild variant="glass" size="lg" className="max-lg:col-span-2">
                <a href={enquiryHref}>{v.bookVisit}</a>
              </Button>
              <Button variant="glass" size="lg" className="max-lg:hidden" aria-pressed={villaId === selected.id} onClick={() => setVillaId(villaId === selected.id ? null : selected.id)}>
                <Home aria-hidden /> {v.sampleVilla}
              </Button>
            </div>
            <Button type="button" variant="ghost" size="sm" className="lg:hidden" onClick={() => setSheetExpanded((x) => !x)} aria-expanded={sheetExpanded}>
              {sheetExpanded ? <ChevronDown aria-hidden /> : <ChevronUp aria-hidden />} {sheetExpanded ? v.lessDetails : v.moreDetails}
            </Button>
          </div>
          {demo && <p className={cn("mt-4 text-xs text-muted-foreground", !sheetExpanded && "max-lg:hidden")}>{demo.notice}</p>}
        </aside>
      )}

      {/* Bottom controls */}
      <div data-label-avoid className={cn("absolute bottom-4 left-4 z-20 flex items-center gap-2 sm:left-6 lg:left-10", panelOpen && "max-lg:hidden")}>
        {flying && !reducedMotion ? (
          <Button variant="glass" size="sm" onClick={() => { setFlying(false); setIntroRun(0); }}>
            <SkipForward aria-hidden /> {v.skipIntro}
          </Button>
        ) : (
          !reducedMotion && (
            <>
              <Button variant="glass" size="sm" onClick={() => { select(null); setDroneOn(false); setFlying(true); setIntroRun((n) => n + 1); }}>
                <Play aria-hidden /> {v.replayIntro}
              </Button>
              <Button variant="glass" size="sm" aria-pressed={droneOn} onClick={() => { if (!droneOn) select(null); setDroneOn(!droneOn); }}>
                {droneOn ? <Square aria-hidden /> : <Plane aria-hidden />} {droneOn ? v.droneStop : v.drone}
              </Button>
            </>
          )
        )}
        <p className={cn("viewer-glass hidden rounded-full px-4 py-2 text-xs text-muted-foreground xl:block", panelOpen && "xl:hidden")}>{lite ? v.hintTouch : v.hint}</p>
      </div>

      <div data-label-avoid className={cn("viewer-glass absolute bottom-4 left-1/2 z-20 hidden -translate-x-1/2 items-center gap-3 rounded-full px-4 py-2 md:flex", panelOpen && "lg:-translate-x-[70%]")}>
        {reducedMotion ? (
          <Sun className="size-4 text-gold" aria-hidden />
        ) : (
          <button
            type="button"
            onClick={() => setSunPlaying((p) => !p)}
            aria-label={sunPlaying ? v.pauseSun : v.playSun}
            title={sunPlaying ? v.pauseSun : v.playSun}
            className="-my-1 grid size-8 place-items-center rounded-full bg-primary text-primary-foreground transition-transform hover:scale-105 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            {sunPlaying ? <Pause className="size-3.5" aria-hidden /> : <Play className="size-3.5 translate-x-px" aria-hidden />}
          </button>
        )}
        <label className="flex items-center gap-3 text-xs text-muted-foreground">
          <span className="sr-only">{labels.explore.time}</span>
          {formatHour(day.start)}
          <input
            type="range"
            min={day.start}
            max={day.end}
            step={sunlight.stepMinutes / 60}
            value={hour}
            onChange={(e) => { setSunPlaying(false); setHour(Number(e.target.value)); }}
            aria-valuetext={formatHour(hour)}
            className="viewer-range w-36 lg:w-48"
          />
          {formatHour(day.end)}
        </label>
        <span className="tabular w-[4.5rem] text-right text-sm font-semibold">{formatHour(hour)}</span>
      </div>

      <div data-label-avoid className={cn("absolute right-4 top-36 z-20 flex flex-col items-center gap-2 sm:top-auto sm:right-6 sm:bottom-4", panelOpen && "max-lg:hidden lg:right-[26.5rem]")}>
        <span className="viewer-glass grid size-11 place-items-center rounded-full" title={v.northUp}>
          <span ref={compassRef} className="flex flex-col items-center leading-none">
            <span className="text-[0.6rem] font-bold text-[var(--primary)]">{labels.explore.north}</span>
            <Compass className="size-4" aria-hidden />
          </span>
        </span>
        <div className="viewer-glass hidden flex-col rounded-full sm:flex">
          <Button variant="ghost" size="icon" className="rounded-full" onClick={() => setCommand((c) => ({ kind: "in", n: (c?.n ?? 0) + 1 }))} aria-label={labels.zoomIn}>
            <Plus aria-hidden />
          </Button>
          <Button variant="ghost" size="icon" className="rounded-full" onClick={() => setCommand((c) => ({ kind: "out", n: (c?.n ?? 0) + 1 }))} aria-label={labels.zoomOut}>
            <Minus aria-hidden />
          </Button>
          <Button variant="ghost" size="icon" className="rounded-full" onClick={() => setCommand((c) => ({ kind: "reset", n: (c?.n ?? 0) + 1 }))} aria-label={v.resetView}>
            <RotateCcw aria-hidden />
          </Button>
        </div>
      </div>
    </div>
  );
}

function Row({ k, v, sub }: { k: string; v: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 px-4 py-2">
      <dt className="text-muted-foreground">{k}</dt>
      <dd className="text-right font-medium">
        {v}
        {sub && <span className="block text-xs font-normal text-muted-foreground">{sub}</span>}
      </dd>
    </div>
  );
}
