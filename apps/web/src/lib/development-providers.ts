import type { Provider, ProviderType } from "./storage/types";

// Explicit development fixtures, never inserted into approved provider records.
// Disable this gallery before a public service launch.
export const SHOW_DEVELOPMENT_PROVIDERS = true;
export const DEMO_PROFILE_NOTICE = "Demo profile—not a verified real provider";
export interface DevelopmentProvider {
  id: string;
  name: string;
  type: ProviderType;
  bio: string;
  scene: string;
  focus: string;
  bookable: false;
}
const caregivers = ["Asha Mehta", "Ravi Menon", "Meera Nair", "Arjun Rao", "Kavya Shah", "Dev Kapoor", "Anita Das", "Rohan Iyer", "Leela Verma", "Sanjay Sen"];
const babysitters = ["Nisha Patel", "Priya Anand", "Tara Joshi", "Neha Sethi", "Riya Bose", "Maya Thomas", "Ananya Roy", "Isha Kumar", "Diya Malhotra", "Sana Ali"];
const elderFocus = ["Companionship and conversation", "Daily routines and gentle activity", "Reading and recreational activities", "Meal-time companionship", "Family communication and visit planning"];
const childFocus = ["Story time and creative play", "Arts, crafts and imaginative play", "Age-appropriate games", "Homework and reading routines", "Calm playtime and daily routines"];
export const DEVELOPMENT_PROVIDERS: readonly DevelopmentProvider[] = [
  ...caregivers.map((name,index): DevelopmentProvider => ({
    id:`demo-carekin-caregiver-${String(index+1).padStart(2,"0")}`, name, type:"caregiver",
    bio:"Fictional elder-care profile for exploring EverKin’s search and profile experience. No real care services are offered.",
    scene:["elder-care-checkin","caregiver-arrival","hero-family-care","caregiver-walk"][index%4],
    focus:elderFocus[index%elderFocus.length], bookable:false,
  })),
  ...babysitters.map((name,index): DevelopmentProvider => ({
    id:`demo-carekin-babysitter-${String(index+1).padStart(2,"0")}`, name, type:"babysitter",
    bio:"Fictional childcare profile for exploring EverKin’s search and profile experience. No real childcare services are offered.",
    scene:index%2 ? "babysitting-playtime" : "babysitting-storytime",
    focus:childFocus[index%childFocus.length], bookable:false,
  })),
];
export function isDevelopmentProviderId(id: string | null | undefined): boolean { return !!id && id.startsWith("demo-carekin-"); }
export function getDevelopmentProvider(id: string) { return SHOW_DEVELOPMENT_PROVIDERS ? DEVELOPMENT_PROVIDERS.find(profile=>profile.id===id) : undefined; }

// Provider-shaped projection of a fictional fixture so booking screens can
// render it. Private fields (phone/coordinates) are empty — a demo provider
// has none. Bookings against it stay in the local store, never the backend:
// no real person can receive or accept the request.
export function developmentProviderRecord(id: string): Provider | null {
  const profile = getDevelopmentProvider(id);
  if (!profile) return null;
  return {
    id: profile.id, user_id: "", type: profile.type, name: profile.name,
    phone: "", bio: profile.bio, service_radius_km: 0,
    latitude: 0, longitude: 0, verification_status: "approved",
    photo_seed: profile.name,
    created_at: "2026-01-01T00:00:00.000Z", updated_at: "2026-01-01T00:00:00.000Z",
  };
}
export function listDevelopmentProviders(type: ProviderType, query="") {
  if (!SHOW_DEVELOPMENT_PROVIDERS) return [];
  const search=query.trim().toLowerCase();
  return DEVELOPMENT_PROVIDERS.filter(profile=>profile.type===type && `${profile.name} ${profile.bio} ${profile.focus} ${profile.id}`.toLowerCase().includes(search)).sort((a,b)=>a.name.localeCompare(b.name));
}
