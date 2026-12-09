/**
 * Site-wide constants shared by pages, components and server code.
 */
export const SITE = {
  name: "NextChapter",
  tagline: "Find your next chapter.",
  description:
    "A short, adaptive quiz that recommends real books you'll want to read next.",
  footerCredit: "Made for MIS325",
} as const;

/**
 * Identifies this app to Open Library, as their API guidelines request.
 * No personal contact details are included.
 */
export const OPEN_LIBRARY_APP_ID = "NextChapter MIS325 Student Project";
