import {
  Activity,
  Building,
  Compass,
  Droplets,
  Dumbbell,
  Factory,
  House,
  HouseWifi,
  Landmark,
  MapPin,
  Plane,
  Route,
  ShieldCheck,
  Smile,
  Sun,
  Tent,
  TrainFront,
  Trees,
  TrendingUp,
  Volleyball,
  Waves,
  type LucideIcon,
} from "lucide-react";
import type { Location } from "@/lib/data/types";

/** Icon keys used in content (amenities.json `icon`). Unknown keys fall back to a pin. */
const contentIcons: Record<string, LucideIcon> = {
  activity: Activity,
  landmark: Landmark,
  waves: Waves,
  smile: Smile,
  building: Building,
  compass: Compass,
  home: House,
  "trending-up": TrendingUp,
  droplets: Droplets,
  dumbbell: Dumbbell,
  "house-wifi": HouseWifi,
  "shield-check": ShieldCheck,
  sun: Sun,
  tent: Tent,
  trees: Trees,
  volleyball: Volleyball,
};

export function ContentIcon({ name, className }: { name: string; className?: string }) {
  const Icon = contentIcons[name] ?? MapPin;
  return <Icon className={className} aria-hidden />;
}

const landmarkIcons: Record<Location["landmarks"][number]["category"], LucideIcon> = {
  airport: Plane,
  road: Route,
  rail: TrainFront,
  industry: Factory,
  city: Landmark,
  infrastructure: Building,
};

export function LandmarkIcon({ category, className }: { category: keyof typeof landmarkIcons; className?: string }) {
  const Icon = landmarkIcons[category] ?? MapPin;
  return <Icon className={className} aria-hidden />;
}

/** Brand marks are not in lucide v1; simple outline versions in the same 24px grid and stroke. */
const social: Record<string, React.ReactNode> = {
  instagram: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.5" fill="currentColor" />
    </>
  ),
  facebook: <path d="M14 8h3V4h-3a4 4 0 0 0-4 4v3H7v4h3v7h4v-7h3l1-4h-4V8.5a.5.5 0 0 1 .5-.5Z" />,
  youtube: (
    <>
      <rect x="2" y="5" width="20" height="14" rx="4" />
      <path d="m10 9 5 3-5 3Z" fill="currentColor" />
    </>
  ),
  linkedin: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <path d="M8 10v7M8 7v.01M12 17v-4a2 2 0 0 1 4 0v4M12 10v7" />
    </>
  ),
};

export function SocialIcon({ network, className = "size-5" }: { network: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      {social[network] ?? <circle cx="12" cy="12" r="9" />}
    </svg>
  );
}
