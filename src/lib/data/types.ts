import type { z } from "zod";
import type * as S from "./schemas";

export type IsoDate = z.infer<typeof S.IsoDate>;
export type UnitStatus = z.infer<typeof S.UnitStatus>;
export type UnitType = z.infer<typeof S.UnitType>;
export type Facing = z.infer<typeof S.Facing>;
export type UnitGeometry = z.infer<typeof S.UnitGeometry>;
export type Unit = z.infer<typeof S.Unit>;
export type SiteMap = z.infer<typeof S.SiteMap>;
export type Site3D = z.infer<typeof S.Site3D>;
export type PlotFacts = Site3D["plotFacts"][string];
export type PlaceKind = z.infer<typeof S.PlaceKind>;
export type Place = z.infer<typeof S.Place>;
export type Facility = z.infer<typeof S.Facility>;
export type FacilityKind = z.infer<typeof S.FacilityKind>;
export type Image = z.infer<typeof S.Image>;
export type Link = z.infer<typeof S.Link>;
export type Stat = z.infer<typeof S.Stat>;
export type SiteConfig = z.infer<typeof S.SiteConfig>;
export type SiteLabels = SiteConfig["labels"];
export type ProjectStatus = z.infer<typeof S.ProjectStatus>;
export type Project = z.infer<typeof S.Project>;
export type Approval = z.infer<typeof S.Approval>;
export type Amenity = z.infer<typeof S.Amenity>;
export type Location = z.infer<typeof S.Location>;
export type HeroScene = z.infer<typeof S.HeroScene>;
export type SunlightStudy = z.infer<typeof S.SunlightStudy>;
export type ExploreStepId = z.infer<typeof S.ExploreStepId>;
export type DemoSettings = z.infer<typeof S.DemoSettings>;
export type DemoInventory = z.infer<typeof S.DemoInventory>;
/** A sample house drawn in the 3D scenes (demo mode). */
export type DemoBuilding = DemoInventory["buildings"][number];
/** A home on a booked plot, finished or under construction. */
export type Home = DemoBuilding;
export type EnquiryIntent = z.infer<typeof S.EnquiryIntent>;
/** What a form sends (before validation). */
export type EnquiryInput = z.input<typeof S.EnquiryInput>;
/** What the data layer works with (after validation). */
export type Enquiry = z.output<typeof S.EnquiryInput>;
export type EnquiryResult = z.infer<typeof S.EnquiryResult>;

/** Everything a data source must provide. JSON today, the ERP API later. */
export interface DataSource {
  readonly name: string;
  getSiteConfig(): Promise<SiteConfig>;
  getProjects(): Promise<Project[]>;
  getApprovals(): Promise<Approval[]>;
  getAmenities(): Promise<Amenity[]>;
  getLocation(): Promise<Location>;
  getHeroScene(): Promise<HeroScene>;
  getSunlightStudy(): Promise<SunlightStudy>;
  /** Units (plots, later shops) of a project; [] when it has no inventory data. */
  getUnits(projectId: string): Promise<Unit[]>;
  /** Roads, greens and boundary for the layout; null when there is none. */
  getSiteMap(projectId: string): Promise<SiteMap | null>;
  /** Roads, pads, wall, gate, trees and plot facts for the 3D scene; null when not built. */
  getSite3D(projectId: string): Promise<Site3D | null>;
  /** Real places around a project (schools, hospitals...); null until the backend provides them. */
  getSurroundings(projectId: string): Promise<Place[] | null>;
  submitEnquiry(enquiry: Enquiry): Promise<EnquiryResult>;
}
