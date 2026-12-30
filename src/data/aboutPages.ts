export interface AboutGuideLink {
  slug: string;
  href: string;
  title: string;
  shortTitle: string;
  description: string;
  icon: string;
}

export interface DraftSection {
  heading: string;
  paragraphs: string[];
}

export type UpcomingFooterPageKey =
  | "mission"
  | "contributors"
  | "privacy"
  | "copyright"
  | "terms"
  | "contact";

export interface UpcomingFooterPage {
  key: UpcomingFooterPageKey;
  href: string;
  title: string;
  shortDescription: string;
  icon: string;
  draftSections: DraftSection[];
}

export const ABOUT_GUIDE_LINKS: readonly AboutGuideLink[] = [
  {
    slug: "using-the-wiki",
    href: "/about/using-the-wiki",
    title: "Using the Wiki",
    shortTitle: "Using the Wiki",
    description:
      "Search tips, keyboard navigation shortcuts, tag filtering, dual-script lyrics, persistent audio playback, favorites, and contributing.",
    icon: "menu_book",
  },
  {
    slug: "raag-terms",
    href: "/about/raag-terms",
    title: "Raag Terms",
    shortTitle: "Raag Terms",
    description:
      "A concise glossary of core Hindustani classical terms used across the wiki: Thaat, Samay & Ritu, Vadi & Samvadi, Ang, and Taal & Lay.",
    icon: "tanpura",
  },
  {
    slug: "sur-notation",
    href: "/about/sur-notation",
    title: "Sur Notation",
    shortTitle: "Sur Notation",
    description:
      "How to read The Bandish Wiki's keyboard-friendly Romanized swara notation — the 12 swaras, octaves (saptak), phrasing, and kan swars.",
    icon: "harmonium",
  },
] as const;

export const UPCOMING_FOOTER_PAGES: Record<UpcomingFooterPageKey, UpcomingFooterPage> = {
  mission: {
    key: "mission",
    href: "/mission",
    title: "Our Mission",
    shortDescription:
      "Why The Bandish Wiki exists and how we preserve Hindustani classical compositions for students, vocalists, and scholars.",
    icon: "flag",
    draftSections: [
      {
        heading: "Preserving Living Compositions",
        paragraphs: [
          "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.",
          "Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.",
        ],
      },
      {
        heading: "Open Access for Students and Performers",
        paragraphs: [
          "Pellentesque habitant morbi tristique senectus et netus et malesuada fames ac turpis egestas. Vestibulum tortor quam, feugiat vitae, ultricies eget, tempor sit amet, ante.",
        ],
      },
      {
        heading: "Respecting Lineages & Historical Sources",
        paragraphs: [
          "Aenean ultricies mi vitae est. Mauris placerat eleifend leo. Quisque sit amet est et sapien ullamcorper pharetra. Vestibulum erat wisi, condimentum sed, commodo vitae, ornare sit amet, wisi.",
        ],
      },
    ],
  },
  contributors: {
    key: "contributors",
    href: "/contributors",
    title: "Contributors",
    shortDescription:
      "Recognizing the editors, vocalists, scholars, and community members helping build and verify the archive.",
    icon: "groups",
    draftSections: [
      {
        heading: "Editorial & Curatorial Team",
        paragraphs: [
          "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Integer nec odio. Praesent libero. Sed cursus ante dapibus diam. Sed nisi. Nulla quis sem at nibh elementum imperdiet.",
        ],
      },
      {
        heading: "Community Contributors & Proofreaders",
        paragraphs: [
          "Duis sagittis ipsum. Praesent mauris. Fusce nec tellus sed augue semper porta. Mauris massa. Vestibulum lacinia arcu eget nulla. Class aptent taciti sociosqu ad litora torquent per conubia nostra.",
        ],
      },
      {
        heading: "How to Get Involved",
        paragraphs: [
          "Curabitur sodales ligula in libero. Sed dignissim lacinia nunc. Curabitur tortor. Pellentesque nibh. Aenean quam. In scelerisque sem at dolor.",
        ],
      },
    ],
  },
  privacy: {
    key: "privacy",
    href: "/privacy",
    title: "Privacy Policy",
    shortDescription:
      "How account sign-in, saved preferences, analytics, and data deletion requests are handled.",
    icon: "shield",
    draftSections: [
      {
        heading: "Information We Collect",
        paragraphs: [
          "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Nam dui ligula, fringilla a, euismod sodales, sollicitudin vel, wisi. Morbi auctor lorem non justo.",
        ],
      },
      {
        heading: "Cookies, Local Preferences & Analytics",
        paragraphs: [
          "Nam lacus libero, pretium at, lobortis vitae, ultricies et, tellus. Donec aliquet, tortor sed accumsan bibendum, erat ligula aliquet magna, vitae ornare odio metus a mi.",
        ],
      },
      {
        heading: "Your Rights & Account Deletion",
        paragraphs: [
          "Morbi ac orci et nisl hendrerit mollis. Suspendisse ut massa. Cras nec ante. Pellentesque a nulla. Cum sociis natoque penatibus et magnis dis parturient montes.",
        ],
      },
    ],
  },
  copyright: {
    key: "copyright",
    href: "/copyright",
    title: "Copyright & Archival Policy",
    shortDescription:
      "Our approach to public-domain treatises, copyrighted reference editions, attribution, and takedown requests.",
    icon: "copyright",
    draftSections: [
      {
        heading: "Public-Domain Classical Treatises",
        paragraphs: [
          "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Fusce vulputate eleifend sapien. Vestibulum purus quam, scelerisque ut, mollis sed, nonummy id, metus.",
        ],
      },
      {
        heading: "Modern & Copyrighted Publications",
        paragraphs: [
          "Nullam accumsan lorem in dui. Cras ultricies mi eu turpis hendrerit fringilla. Vestibulum ante ipsum primis in faucibus orci luctus et ultrices posuere cubilia curae.",
        ],
      },
      {
        heading: "Attribution & Takedown Requests",
        paragraphs: [
          "In ac dui quis mi consectetuer lacinia. Nam pretium turpis et arcu. Duis arcu tortor, suscipit eget, imperdiet nec, imperdiet iaculis, ipsum.",
        ],
      },
    ],
  },
  terms: {
    key: "terms",
    href: "/terms",
    title: "Terms of Use",
    shortDescription:
      "Open wiki contribution licensing, acceptable use, and community review standards.",
    icon: "gavel",
    draftSections: [
      {
        heading: "Using The Bandish Wiki",
        paragraphs: [
          "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Etiam sit amet orci eget eros faucibus tincidunt. Duis leo. Sed fringilla mauris sit amet nibh.",
        ],
      },
      {
        heading: "Community Contributions & Licensing",
        paragraphs: [
          "Donec sodales sagittis magna. Sed consequat, leo eget bibendum sodales, augue velit cursus nunc, quis gravida magna mi a libero.",
        ],
      },
      {
        heading: "Editorial Review & Moderation",
        paragraphs: [
          "Fusce vulputate eleifend sapien. Vestibulum purus quam, scelerisque ut, mollis sed, nonummy id, metus. Nullam accumsan lorem in dui.",
        ],
      },
    ],
  },
  contact: {
    key: "contact",
    href: "/contact",
    title: "Contact & Feedback",
    shortDescription:
      "Reaching the editorial team for corrections, source citations, copyright inquiries, or collaboration.",
    icon: "mail",
    draftSections: [
      {
        heading: "General Inquiries & Corrections",
        paragraphs: [
          "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Praesent adipiscing. Phasellus ullamcorper ipsum rutrum nunc. Nunc nonummy metus.",
        ],
      },
      {
        heading: "Publishers, Scholars & Rights Holders",
        paragraphs: [
          "Vestibulum volutpat pretium libero. Cras id dui. Aenean ut eros et nisl sagittis vestibulum. Nullam nulla eros, ultricies sit amet, nonummy id, imperdiet feugiat, pede.",
        ],
      },
    ],
  },
};

export const UPCOMING_FOOTER_PAGE_LIST: readonly UpcomingFooterPage[] = [
  UPCOMING_FOOTER_PAGES.mission,
  UPCOMING_FOOTER_PAGES.contributors,
  UPCOMING_FOOTER_PAGES.privacy,
  UPCOMING_FOOTER_PAGES.copyright,
  UPCOMING_FOOTER_PAGES.terms,
  UPCOMING_FOOTER_PAGES.contact,
];
