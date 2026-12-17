export const siteConfig = {
  name: "NexaPOS",
  tagline: "One Platform. Every Business.",
  description:
    "Manage sales, inventory, customers, and business operations in one intelligent platform. Built for every business, designed for growth.",
  contact: {
    /** Centralized contact placeholders — update once official channels are live. */
    emailPlaceholder: "hello@nexapos.example",
    consultationSubject: "Konsultasi Implementasi NexaPOS",
    socials: [
      { id: "instagram", label: "Instagram", handlePlaceholder: "@nexapos.official" },
      { id: "linkedin", label: "LinkedIn", handlePlaceholder: "NexaPOS" },
      { id: "x", label: "X / Twitter", handlePlaceholder: "@nexapos" },
      { id: "youtube", label: "YouTube", handlePlaceholder: "NexaPOS Studio" },
    ],
  },
} as const;

export type SiteConfig = typeof siteConfig;
