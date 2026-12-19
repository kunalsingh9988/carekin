import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { isDevelopmentProviderId } from "@/lib/development-providers";

export const metadata: Metadata = {
  title: "Request a care service",
  description: "CareKin bookings now start from a service request — choose the care your family needs and a verified caretaker is assigned.",
};

// Every old provider-scoped booking URL now lands on service discovery —
// families request a service, never a specific caretaker. Demo profiles keep
// their labeled standalone page.
export default async function BookingLayout({ params }: { params: Promise<{ providerId: string }> }) {
  const { providerId } = await params;
  redirect(isDevelopmentProviderId(providerId) ? `/demo-providers/${providerId}` : "/services");
}
