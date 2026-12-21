import {
  getAmenities,
  getDemoInventory,
  getDemoSettings,
  getHeroScene,
  getLocation,
  getProject,
  getProjects,
  getSiteConfig,
  getSiteMap,
  getSite3D,
  getSurroundings,
  getSunlightStudy,
  getUnits,
} from "@/lib/data";
import { HeroSection } from "@/components/sections/hero-section";
import { AboutSection } from "@/components/sections/about-section";
import { VisitSection } from "@/components/sections/visit-section";
import { ProjectsSection } from "@/components/sections/projects-section";
import { AmenitiesSection } from "@/components/sections/amenities-section";
import { LocationSection } from "@/components/sections/location-section";
import { EnquirySection } from "@/components/sections/enquiry-section";

/** Inventory for a project: units and site map, or empty when the project has none. */
async function inventory(projectId: string) {
  const project = await getProject(projectId);
  if (!project) return { project: null, units: [], map: null };
  const [units, map] = await Promise.all([getUnits(project.id), getSiteMap(project.id)]);
  return { project, units, map };
}

export default async function Home() {
  const site = await getSiteConfig();
  const [hero, layout, projects, allAmenities, amenityProject, location, heroScene, sunlight, demo] = await Promise.all([
    inventory(site.sections.hero.projectId),
    inventory(site.sections.layout.projectId),
    getProjects(),
    getAmenities(),
    getProject(site.sections.amenities.projectId),
    getLocation(),
    getHeroScene(),
    getSunlightStudy(),
    getDemoSettings(),
  ]);
  const [demoInventory, site3d, surroundings] = await Promise.all([
    // TODO(DEMO-REPLACE): sample statuses and houses until the ERP sends real status.
    layout.project ? getDemoInventory(layout.project.id) : null,
    hero.project ? getSite3D(hero.project.id) : null,
    hero.project ? getSurroundings(hero.project.id) : { places: [], facilities: [], demo: false },
  ]);
  // Amenities of the featured project, in the project's order.
  const amenities = (amenityProject?.amenityIds ?? []).flatMap((id) => allAmenities.filter((a) => a.id === id));
  const listed = projects.filter((p) => p.listed);
  return (
    <>
      <HeroSection
        site={site}
        units={hero.units}
        site3d={site3d}
        projectName={hero.project?.name ?? site.brand.name}
        scene={heroScene}
        sunlight={sunlight}
        demo={demo.enabled && !!demoInventory ? demo : null}
        surroundings={surroundings}
        homes={demoInventory?.buildings ?? []}
      />
      <AboutSection site={site} />
      {listed.length > 0 && <ProjectsSection site={site} projects={listed} />}
      {amenities.length > 0 && <AmenitiesSection site={site} amenities={amenities} />}
      <LocationSection site={site} location={location} />
      <VisitSection site={site} />
      <EnquirySection site={site} projectId={layout.project?.id ?? null} units={layout.units} />
    </>
  );
}
