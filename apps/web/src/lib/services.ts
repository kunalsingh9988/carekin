import type { ProviderType } from "./storage/types";

// The family-facing service catalogue. Families request a SERVICE, never a
// person — caretaker assignment happens on the server after the request.
export type ServiceSlug = "elder-care" | "babysitting";

export interface ServiceInfo {
  slug: ServiceSlug;
  type: ProviderType;
  title: string;
  shortTitle: string;
  description: string;
  included: string[];
  durations: number[];
  image: string;
  imageAlt: string;
  recipientType: "elder" | "child";
}

export const SERVICES: ServiceInfo[] = [
  {
    slug: "elder-care",
    type: "caregiver",
    title: "Elder care",
    shortTitle: "Elder care",
    description:
      "Company, walks, meals and medication reminders for a parent who should not have to be alone. A verified caretaker comes to the visit address you choose.",
    included: [
      "Companionship and conversation",
      "Daily routines, walks and gentle activity",
      "Meal-time support and medication reminders",
      "Family updates during the visit",
    ],
    durations: [1, 2, 3, 4, 6, 8],
    image: "elder-care-checkin",
    imageAlt: "A caregiver supporting an older man with his daily routine",
    recipientType: "elder",
  },
  {
    slug: "babysitting",
    type: "babysitter",
    title: "Babysitting",
    shortTitle: "Babysitting",
    description:
      "Thoughtful, verified sitters for workdays, evenings and the everyday moments that need another pair of hands. Guardian consent is recorded for every child booking.",
    included: [
      "Story time and creative play",
      "Age-appropriate games and homework routines",
      "Meals and bedtime routines",
      "Family updates during the visit",
    ],
    durations: [1, 2, 3, 4, 6, 8],
    image: "babysitting-storytime",
    imageAlt: "A babysitter reading with a young child",
    recipientType: "child",
  },
];

export function getService(slug: string): ServiceInfo | undefined {
  return SERVICES.find((s) => s.slug === slug);
}

export function getServiceByType(type: ProviderType): ServiceInfo {
  return SERVICES.find((s) => s.type === type) ?? SERVICES[0];
}
