export interface BookPurchaseLink {
  label: string;
  url: string;
  vendor: "amazon" | "chaukhambha" | "exoticindia" | "publisher" | "archive" | "general";
  isAvailable: boolean;
}

export interface BookCoverTheme {
  primaryBg: string;       // Gradient / color for front & back covers
  spineBg: string;         // Spine background
  pagesBg: string;         // Page block color
  goldTrim: string;        // Foil border color
  textColor: string;       // Main title text
  subtextColor: string;    // Subtitle / author text
  accentBadge: string;     // Color badge on spine/cover
  glowColor?: string;      // Dedicated atmospheric ambient glow color
}

export interface BookMetadata {
  slug: string;
  title: string;
  originalTitleDevanagari: string;
  authors: string[];
  publisher?: string;
  publicationYear?: string | number;
  edition?: string;
  isbn?: string;
  volumes?: string;
  /** True only when the book is verified public domain and its OCR scans may be shown publicly. */
  isPublicDomain: boolean;
  language: string;
  notationSystem: string;
  description: string;
  historicalSignificance?: string;
  citation?: string;
  coverImage?: string;
  coverTheme: BookCoverTheme;
  purchaseLinks: BookPurchaseLink[];
}

export const CURATED_BOOKS: Record<string, BookMetadata> = {
  "raag-sarita": {
    slug: "raag-sarita",
    title: "Raag Sarita",
    originalTitleDevanagari: "राग सरिता",
    authors: ["Pt. C. R. Vyas 'Gunijan'"],
    publisher: "Sanskar Prakashan, Mumbai",
    publicationYear: "1984 (1st Ed.) / 1999 (2nd Ed.)",
    edition: "2nd Expanded Edition (159 Bandishes in 74 Ragas)",
    isbn: "978-81-93970-22-5",
    isPublicDomain: false,
    language: "Hindi & Braj Bhasha",
    notationSystem: "Standardized Swarlipi Notations",
    description:
      "Composed under his revered nom de plume 'Gunijan' (गुणीजन) by Agra-Gwalior maestro Pandit Chintaman Raghunath Vyas (Pt. C. R. Vyas, 1924–2002). Published by Sanskar Prakashan, this landmark compendium compiles 159 vocal bandishes (vilambit, madhya, and drut khayals alongside taranas) across 74 traditional and self-created ragas (such as Dhankoni Kalyan, Sanjogiya, and Shiv-Abhogi) with complete swarlipi notations.",
    historicalSignificance:
      "Inaugurated by international Tabla maestro Ustad Zakir Hussain in the presence of Pt. Yashwant Mahale, Swami Shree Chaitanya Swaroopdas ji, and Pt. Satyasheel Deshpande, Raag Sarita stands as an authoritative repertoire vault uniting the vocal architectures of the Gwalior, Agra, and Kirana gharanas.",
    citation: "Sanskar Prakashan (ISBN 978-81-93970-22-5) & Pt. C. R. Vyas Archival Trust",
    coverImage: "/books/raag-sarita.jpg",
    coverTheme: {
      primaryBg: "linear-gradient(135deg, #A8203E 0%, #6E1226 100%)", // Matching ruby red / wine from real cover
      spineBg: "#540D1D",
      pagesBg: "#FFF8ED",
      goldTrim: "#C8234D",
      textColor: "#FFF9E6",
      subtextColor: "#FCD5DC",
      accentBadge: "#C8234D",
      glowColor: "#C8234D", // Saturated ruby red glow
    },
    purchaseLinks: [
      {
        label: "Sanskar Prakashan (Official Publisher)",
        url: "https://www.sanskarprakashanmusic.com/products/raag-sarita-bandish-notations",
        vendor: "publisher",
        isAvailable: true,
      },
      {
        label: "Amazon India",
        url: "https://www.amazon.in/s?k=Raag+Sarita+C+R+Vyas",
        vendor: "amazon",
        isAvailable: true,
      },
      {
        label: "Exotic India Art",
        url: "https://www.exoticindiaart.com/book/search/?q=Raag+Sarita",
        vendor: "exoticindia",
        isAvailable: true,
      },
    ],
  },

  "sangita-raga-kalpadruma": {
    slug: "sangita-raga-kalpadruma",
    title: "Sangita Raga-Kalpadruma, Vol. 1",
    originalTitleDevanagari: "सङ्गीत राग कल्पद्रुम (भाग १)",
    authors: ["Krishnanand Vyas Deva"],
    publisher: "Calcutta (Kolkata) / Sangeet Natak Akademi",
    publicationYear: "1842",
    volumes: "Vol. 1 (of 3 Volumes)",
    isPublicDomain: true,
    language: "Braj Bhasha, Sanskrit, Hindi, Bengali",
    notationSystem: "Traditional Archival Lyrics & Metric Classifications",
    description:
      "A monumental encyclopedic masterpiece compiled by Krishnanand Vyas Deva in 1842. It serves as one of the largest treasuries of traditional Dhrupad, Dhamar, Sadra, and early Khayal bandishes from historic court masters (Tansen, Baiju Bawra, Swami Haridas).",
    historicalSignificance:
      "Cited by musicologists worldwide as a primary archival monument bridging ancient Prabandha traditions to modern Khayal practice.",
    citation: "Sangeet Natak Akademi Archives & The Asiatic Society (Calcutta)",
    coverTheme: {
      primaryBg: "linear-gradient(135deg, #1A2E26 0%, #0E1A15 100%)", // Antique imperial emerald
      spineBg: "#0C1713",
      pagesBg: "#FFF7EB",
      goldTrim: "#E5C158",
      textColor: "#F4F8F5",
      subtextColor: "#C5D8CD",
      accentBadge: "#E5C158",
      glowColor: "#10B981", // Saturated emerald green aura
    },
    purchaseLinks: [
      {
        label: "Internet Archive (Free Vol. 1 PDF)",
        url: "https://archive.org/details/in.ernet.dli.2015.553648",
        vendor: "archive",
        isAvailable: true,
      },
      {
        label: "Exotic India Art",
        url: "https://www.exoticindiaart.com/book/search/?q=Sangita+Raga+Kalpadruma",
        vendor: "exoticindia",
        isAvailable: true,
      },
      {
        label: "Amazon (Rare Reprint Editions)",
        url: "https://www.amazon.in/s?k=Sangita+Raga+Kalpadruma",
        vendor: "amazon",
        isAvailable: true,
      },
    ],
  },

  "sangita-raga-kalpadruma-vol-1": {
    slug: "sangita-raga-kalpadruma-vol-1",
    title: "Sangita Raga-Kalpadruma, Vol. 1",
    originalTitleDevanagari: "सङ्गीत राग कल्पद्रुम (भाग १)",
    authors: ["Krishnanand Vyas Deva"],
    publisher: "Calcutta (Kolkata) / Sangeet Natak Akademi",
    publicationYear: "1842",
    volumes: "Vol. 1 (of 3 Volumes)",
    isPublicDomain: true,
    language: "Braj Bhasha, Sanskrit, Hindi, Bengali",
    notationSystem: "Traditional Archival Lyrics & Metric Classifications",
    description:
      "A monumental encyclopedic masterpiece compiled by Krishnanand Vyas Deva in 1842. It serves as one of the largest treasuries of traditional Dhrupad, Dhamar, Sadra, and early Khayal bandishes from historic court masters (Tansen, Baiju Bawra, Swami Haridas).",
    historicalSignificance:
      "Cited by musicologists worldwide as a primary archival monument bridging ancient Prabandha traditions to modern Khayal practice.",
    citation: "Sangeet Natak Akademi Archives & The Asiatic Society (Calcutta)",
    coverTheme: {
      primaryBg: "linear-gradient(135deg, #1A2E26 0%, #0E1A15 100%)", // Antique imperial emerald
      spineBg: "#0C1713",
      pagesBg: "#FFF7EB",
      goldTrim: "#E5C158",
      textColor: "#F4F8F5",
      subtextColor: "#C5D8CD",
      accentBadge: "#E5C158",
      glowColor: "#10B981",
    },
    purchaseLinks: [
      {
        label: "Internet Archive (Free Vol. 1 PDF)",
        url: "https://archive.org/details/in.ernet.dli.2015.553648",
        vendor: "archive",
        isAvailable: true,
      },
      {
        label: "Exotic India Art",
        url: "https://www.exoticindiaart.com/book/search/?q=Sangita+Raga+Kalpadruma",
        vendor: "exoticindia",
        isAvailable: true,
      },
      {
        label: "Amazon (Rare Reprint Editions)",
        url: "https://www.amazon.in/s?k=Sangita+Raga+Kalpadruma",
        vendor: "amazon",
        isAvailable: true,
      },
    ],
  },

  "kramik-pustak-malika": {
    slug: "kramik-pustak-malika",
    title: "Kramik Pustak Malika",
    originalTitleDevanagari: "क्रमिक पुस्तक मालिका",
    authors: ["Pt. Vishnu Narayan Bhatkhande"],
    publisher: "Sangeet Karyalaya, Hathras",
    publicationYear: "1919–1937",
    volumes: "6 Volumes (Parts 1–6)",
    isPublicDomain: true,
    language: "Hindi & Marathi",
    notationSystem: "Bhatkhande Notation System (Standardized)",
    description:
      "The magnum opus of Pt. V. N. Bhatkhande, standardizing hundreds of traditional compositions collected from gharana ustads across India. It serves as the primary canon for all academic curricula in Indian classical vocal music.",
    historicalSignificance:
      "Single-handedly modernized Indian classical music education by committing centuries of oral bandish traditions to standardized notation.",
    citation: "Sangeet Karyalaya (Hathras) & Bhatkhande Music Institute University",
    coverImage: "/books/kramik-pustak-malika.jpg",
    coverTheme: {
      primaryBg: "linear-gradient(135deg, #0F7B3B 0%, #074C23 100%)", // Iconic forest emerald green from real cover
      spineBg: "#063D1C",
      pagesBg: "#FFF9EE",
      goldTrim: "#E5A53A", // Saffron-gold from Pt. Bhatkhande's shawl trim
      textColor: "#F4FBF6",
      subtextColor: "#C5E8D1",
      accentBadge: "#0F7B3B",
      glowColor: "#16A34A", // Saturated emerald green aura matching cover
    },
    purchaseLinks: [
      {
        label: "Sangeet Karyalaya",
        url: "https://www.amazon.in/s?k=Kramik+Pustak+Malika+Bhatkhande",
        vendor: "amazon",
        isAvailable: true,
      },
      {
        label: "Chaukhambha Books",
        url: "https://www.chaukhambhapustak.com/index.php?route=product/search&search=Kramik%20Pustak%20Malika",
        vendor: "chaukhambha",
        isAvailable: true,
      },
    ],
  },

  "raga-parichay": {
    slug: "raga-parichay",
    title: "Raga Parichay",
    originalTitleDevanagari: "राग परिचय",
    authors: ["Pt. Harishchandra Srivastava"],
    publisher: "Sangeet Sadan Prakashan, Prayagraj",
    publicationYear: "Multiple Editions",
    volumes: "4 Parts",
    isPublicDomain: false,
    language: "Hindi",
    notationSystem: "Bhatkhande Swarlipi",
    description:
      "A widely consulted 4-part treatise organizing ragas systematically by difficulty, theoretical depth, and tonal affinities. Contains pristine compositions and comprehensive lakshan-geets.",
    historicalSignificance:
      "Standard textbook for diploma and degree programs in Hindustani vocal music across India.",
    citation: "Sangeet Sadan Prakashan, Prayagraj",
    coverTheme: {
      primaryBg: "linear-gradient(135deg, #3A2312 0%, #201309 100%)", // Antique warm Havana brown
      spineBg: "#190F07",
      pagesBg: "#FFF6E8",
      goldTrim: "#DCAE5A",
      textColor: "#FFFBF2",
      subtextColor: "#E6D1AB",
      accentBadge: "#DCAE5A",
      glowColor: "#D97706", // Saturated warm amber / terracotta aura
    },
    purchaseLinks: [
      {
        label: "Amazon India",
        url: "https://www.amazon.in/s?k=Raga+Parichay+Harishchandra+Srivastava",
        vendor: "amazon",
        isAvailable: true,
      },
    ],
  },

  "abhinav-geetanjali": {
    slug: "abhinav-geetanjali",
    title: "Abhinav Geetanjali",
    originalTitleDevanagari: "अभिनव गीतांजलि",
    authors: ["Pt. Ramashreya Jha 'Ramrang'"],
    publisher: "Sangeet Sadan Prakashan, Prayagraj",
    publicationYear: "1977–2004",
    volumes: "5 Volumes",
    isPublicDomain: false,
    language: "Braj Bhasha & Hindi",
    notationSystem: "Bhatkhande Swarlipi",
    description:
      "A monumental collection of original bandishes composed by the legendary vaggeyakara Pt. Ramashreya Jha 'Ramrang'. Renowned for poetic brilliance, intricate rhythmic architecture, and deep ranga-bhav.",
    historicalSignificance:
      "One of the greatest modern contributions to the Hindustani khayal repertoire, sung by top-tier concert vocalists.",
    citation: "Allahabad University Department of Music & Sangeet Sadan Prakashan",
    coverTheme: {
      primaryBg: "linear-gradient(135deg, #2E1A47 0%, #170C26 100%)", // Imperial plum / violet
      spineBg: "#130920",
      pagesBg: "#FFF8F2",
      goldTrim: "#D0BCFF",
      textColor: "#FBF7FF",
      subtextColor: "#DAC7FF",
      accentBadge: "#D0BCFF",
      glowColor: "#8B5CF6", // Saturated royal plum aura
    },
    purchaseLinks: [
      {
        label: "Amazon India",
        url: "https://www.amazon.in/s?k=Abhinav+Geetanjali+Ramashreya+Jha",
        vendor: "amazon",
        isAvailable: true,
      },
    ],
  },

  "sangeetanjali": {
    slug: "sangeetanjali",
    title: "Sangeetanjali",
    originalTitleDevanagari: "संगीतांजलि",
    authors: ["Pt. Omkarnath Thakur"],
    publisher: "Banaras Hindu University / Sangeetanjali Trust",
    publicationYear: "1938–1962",
    volumes: "6 Volumes",
    isPublicDomain: false,
    language: "Hindi & Gujarati",
    notationSystem: "Omkarnath Swarlipi",
    description:
      "A masterwork exploring the emotive essence (Rasa and Bhava) of classical ragas through the unique musical philosophy and vocal genius of Pt. Omkarnath Thakur.",
    historicalSignificance:
      "A vital bridge connecting aesthetic philosophy with performance practice in twentieth-century Hindustani music.",
    citation: "Banaras Hindu University Faculty of Performing Arts & Sangeetanjali Trust",
    coverTheme: {
      primaryBg: "linear-gradient(135deg, #2D2718 0%, #17140B 100%)", // Aged bronze / dark umber
      spineBg: "#121008",
      pagesBg: "#FFF9EE",
      goldTrim: "#E5C07B",
      textColor: "#FAF6EB",
      subtextColor: "#D6C6A1",
      accentBadge: "#E5C07B",
      glowColor: "#F59E0B", // Saturated aged golden bronze aura
    },
    purchaseLinks: [
      {
        label: "Amazon India",
        url: "https://www.amazon.in/s?k=Sangeetanjali+Omkarnath+Thakur",
        vendor: "amazon",
        isAvailable: true,
      },
    ],
  },

  "sangeetagyon-ke-sansmaran": {
    slug: "sangeetagyon-ke-sansmaran",
    title: "Sangeetagyon Ke Sansmaran",
    originalTitleDevanagari: "संगीतज्ञों के संस्मरण",
    authors: ["Ustad Vilayat Hussain Khan 'Pran Piya'"],
    publisher: "Sangeet Natak Akademi, New Delhi",
    publicationYear: "1959",
    edition: "1st Edition (November 1959)",
    isPublicDomain: true,
    language: "Hindi & Braj Bhasha",
    notationSystem: "Bhatkhande Swarlipi (Sangeet Karyalaya, Hathras)",
    description:
      "Authored by Agra Gharana maestro Ustad Vilayat Hussain Khan 'Pran Piya' and published by Sangeet Natak Akademi in 1959, this treasured memoir documents the lives, lineages, and anecdotes of Hindustan's great ustads alongside an appendix of rare archival bandishes notated in Bhatkhande swarlipi.",
    historicalSignificance:
      "A foundational primary source for Agra, Gwalior, Delhi, and Atrauli gharana history, preserving authentic compositions by masters such as Ustad Zahoor Khan 'Ramdas', Ustad Kale Khan 'Saras Piya', Ustad Azmat Hussain Khan 'Dilrang', and Pran Piya himself.",
    citation: "Sangeet Natak Akademi (New Delhi, 1959) & Sangeet Karyalaya (Hathras)",
    coverImage: "/books/sangeetagyon-ke-sansmaran.jpg",
    coverTheme: {
      primaryBg: "linear-gradient(135deg, #7A1E1A 0%, #4A100D 100%)", // Deep burgundy ink & publisher ribbon from real cover
      spineBg: "#5B1310",
      pagesBg: "#FFFBE8",
      goldTrim: "#DFC46A", // Warm parchment-gold matching the cream-yellow cover ground
      textColor: "#FAF3C8",
      subtextColor: "#F2E6B1",
      accentBadge: "#8B221D",
      glowColor: "#D4B45A", // Warm antique parchment-gold aura matching cover
    },
    purchaseLinks: [
      {
        label: "Internet Archive (1959 PDF)",
        url: "https://archive.org/details/in.ernet.dli.2015.480254",
        vendor: "archive",
        isAvailable: true,
      },
      {
        label: "Amazon India",
        url: "https://www.amazon.in/s?k=Sangeetagyon+Ke+Sansmaran+Vilayat+Hussain+Khan",
        vendor: "amazon",
        isAvailable: true,
      },
    ],
  },

  "ma-arif-un-naghmaat": {
    slug: "ma-arif-un-naghmaat",
    title: "Ma'arif-un-Naghmaat",
    originalTitleDevanagari: "معارف النغمات · मारिफ़ुन्नग़मात",
    authors: ["Thakur Mohammad Nawab Ali Khan"],
    publisher: "Matba Noor-ul-Matabe & Mumtaz-ul-Matabe, Lucknow",
    publicationYear: "1913–1915",
    volumes: "2 Parts (Part 1: Theory & Lakshangeets; Part 2: Dhrupad & Hori-Dhamar)",
    isPublicDomain: true,
    language: "Urdu (Braj Bhasha, Hindi & Persian compositions)",
    notationSystem: "Bhatkhande-aligned Urdu Swarlipi",
    description:
      "A landmark early-20th-century Hindustani musicology treatise and composition anthology compiled by Thakur Mohammad Nawab Ali Khan of Akbarpur (Sitapur), a close patron and collaborator of Pt. V. N. Bhatkhande. Part 1 presents raga grammar, lakshangeets, and select khyals; Part 2 preserves over 200 rare dhrupads and hori-dhamars obtained directly from Senia lineage masters including 80-year-old Ustad Mohammad Ali Khan.",
    historicalSignificance:
      "One of the earliest Urdu treatises to pair systematic modern raga theory with vocalized notation grids, preserving authentic Persian and Braj Bhasha readings alongside Senia gharana repertoire.",
    citation: "Digital Library of India (State Central Library, Hyderabad) & Rekhta Archives",
    coverTheme: {
      primaryBg: "linear-gradient(135deg, #134E4A 0%, #042F2E 100%)",
      spineBg: "#02201F",
      pagesBg: "#FFF8EE",
      goldTrim: "#E5C07B",
      textColor: "#F0FDFA",
      subtextColor: "#99F6E4",
      accentBadge: "#14B8A6",
      glowColor: "#14B8A6",
    },
    purchaseLinks: [
      {
        label: "Internet Archive (Part 1, 1913 PDF)",
        url: "https://archive.org/details/in.ernet.dli.2015.396318",
        vendor: "archive",
        isAvailable: true,
      },
      {
        label: "Rekhta E-Books (Part 2)",
        url: "https://www.rekhta.org/ebooks/marif-un-naghmat-part-002-ebooks",
        vendor: "general",
        isAvailable: true,
      },
    ],
  },

  "sangeet-saara-sangraha": {
    slug: "sangeet-saara-sangraha",
    title: "Sangeet Saara Sangraha",
    originalTitleDevanagari: "शिक्षक संगीत-सार-संग्रह",
    authors: ["Kiran Kumar Mukhopadhyaya ('Neelu Babu')"],
    publisher: "Shandil & Company, Katra, Allahabad",
    publicationYear: "1927",
    volumes: "Part 2 (Thaat-Chakra & Raag Sadhan)",
    isPublicDomain: true,
    language: "Hindi & Braj Bhasha",
    notationSystem: "Early-20th-Century Hindi Swarlipi with Komal/Tivra Superscripts",
    description:
      "Published in Allahabad in 1927 under the title 'Shikshak Sangeet-Saar-Sangrah' by Kiran Kumar Mukhopadhyaya ('Neelu Babu') with raga-classification guidance from Pt. Chiranjilal of Agra. Part 2 combines a comprehensive Thaat-Chakra covering over 100 ragas with 42 notated practical compositions spanning rare and traditional ragas including Malavi, Chhaya, Adana Bahar, Nat Bahar, Desh Malhar, Narayani, and Raat Ki Puriya.",
    historicalSignificance:
      "A rare pre-independence Hindi music textbook from the United Provinces (Allahabad–Agra axis), preserving early-20th-century vernacular bandishes, rare taals (Navjhanpa, Mishra Taal), and detailed raga-chalan notes.",
    citation: "Shandil & Company (Allahabad, 1927) & Digital Library of India Archives",
    coverTheme: {
      primaryBg: "linear-gradient(135deg, #1E3A8A 0%, #0F172A 100%)", // Royal midnight sapphire
      spineBg: "#0A1128",
      pagesBg: "#FFF9F0",
      goldTrim: "#DFBA54",
      textColor: "#F5F8FF",
      subtextColor: "#BFDBFE",
      accentBadge: "#3B82F6",
      glowColor: "#3B82F6",
    },
    purchaseLinks: [
      {
        label: "Internet Archive (1927 Part 2 PDF)",
        url: "https://archive.org/search?query=Sangita+Sara+Sangraha+Mukhopadhyaya",
        vendor: "archive",
        isAvailable: true,
      },
    ],
  },
};

export function slugifyBookTitle(title: string): string {
  return title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "");
}

// 8 Rich Classical Leather & Cloth Bindings for Any Future Uncatalogued Books
export const DYNAMIC_COVER_PALETTES: BookCoverTheme[] = [
  // 0. Imperial Crimson / Wine
  {
    primaryBg: "linear-gradient(135deg, #7F1D1D 0%, #450A0A 100%)",
    spineBg: "#3A0707",
    pagesBg: "#FFF8ED",
    goldTrim: "#F59E0B",
    textColor: "#FFF9E6",
    subtextColor: "#FECACA",
    accentBadge: "#EF4444",
    glowColor: "#EF4444",
  },
  // 1. Classical Emerald
  {
    primaryBg: "linear-gradient(135deg, #064E3B 0%, #022C22 100%)",
    spineBg: "#02221A",
    pagesBg: "#FFF7EB",
    goldTrim: "#E5C158",
    textColor: "#F4F8F5",
    subtextColor: "#A7F3D0",
    accentBadge: "#10B981",
    glowColor: "#10B981",
  },
  // 2. Royal Midnight Sapphire
  {
    primaryBg: "linear-gradient(135deg, #1E3A8A 0%, #0F172A 100%)",
    spineBg: "#0A1128",
    pagesBg: "#FFF9F0",
    goldTrim: "#DFBA54",
    textColor: "#F5F8FF",
    subtextColor: "#BFDBFE",
    accentBadge: "#3B82F6",
    glowColor: "#3B82F6",
  },
  // 3. Royal Plum / Amethyst
  {
    primaryBg: "linear-gradient(135deg, #4C1D95 0%, #2E1065 100%)",
    spineBg: "#1F0A44",
    pagesBg: "#FFF8F2",
    goldTrim: "#D0BCFF",
    textColor: "#FBF7FF",
    subtextColor: "#DDD6FE",
    accentBadge: "#8B5CF6",
    glowColor: "#8B5CF6",
  },
  // 4. Warm Terracotta / Amber
  {
    primaryBg: "linear-gradient(135deg, #78350F 0%, #451A03 100%)",
    spineBg: "#2B1102",
    pagesBg: "#FFF6E8",
    goldTrim: "#FBBF24",
    textColor: "#FFFBF2",
    subtextColor: "#FDE68A",
    accentBadge: "#F59E0B",
    glowColor: "#D97706",
  },
  // 5. Deep Indigo
  {
    primaryBg: "linear-gradient(135deg, #312E81 0%, #1E1B4B 100%)",
    spineBg: "#141238",
    pagesBg: "#FFF9F5",
    goldTrim: "#E0C37B",
    textColor: "#FFFFFF",
    subtextColor: "#C7D2FE",
    accentBadge: "#6366F1",
    glowColor: "#6366F1",
  },
  // 6. Peacock Teal
  {
    primaryBg: "linear-gradient(135deg, #134E4A 0%, #042F2E 100%)",
    spineBg: "#02201F",
    pagesBg: "#FFF8EE",
    goldTrim: "#E5C07B",
    textColor: "#F0FDFA",
    subtextColor: "#99F6E4",
    accentBadge: "#14B8A6",
    glowColor: "#14B8A6",
  },
  // 7. Aged Mahogany Umber
  {
    primaryBg: "linear-gradient(135deg, #422006 0%, #1C0A00 100%)",
    spineBg: "#130700",
    pagesBg: "#FFF7ED",
    goldTrim: "#F59E0B",
    textColor: "#FFFAF0",
    subtextColor: "#FED7AA",
    accentBadge: "#EA580C",
    glowColor: "#EA580C",
  },
];

/**
 * Deterministically picks a harmonious classical cover theme from a book's title or slug.
 */
export function getDeterministicBookTheme(seed: string): BookCoverTheme {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash << 5) - hash + seed.charCodeAt(i);
    hash |= 0;
  }
  const index = Math.abs(hash) % DYNAMIC_COVER_PALETTES.length;
  return DYNAMIC_COVER_PALETTES[index];
}

/**
 * Universal helper that retrieves the dedicated atmospheric glow color for any book,
 * ensuring the glow always perfectly adapts to the physical book cover color.
 */
export function getBookGlowColor(book: BookMetadata): string {
  if (book?.coverTheme?.glowColor) {
    return book.coverTheme.glowColor;
  }
  if (book?.coverTheme?.accentBadge) {
    return book.coverTheme.accentBadge;
  }
  if (book?.coverTheme?.goldTrim) {
    return book.coverTheme.goldTrim;
  }
  return "#6750A4"; // Bandish Wiki M3 primary fallback
}

export function getBookBySlug(slug: string, fallbackTitle?: string): BookMetadata {
  const normalizedSlug = slugifyBookTitle(slug);
  if (CURATED_BOOKS[normalizedSlug]) {
    return CURATED_BOOKS[normalizedSlug];
  }

  // Handle book volumes and editions mapping to curated treatises (e.g. "sangita-raga-kalpadruma-vol-1")
  const baseCuratedSlug = Object.keys(CURATED_BOOKS).find(
    (curatedKey) => normalizedSlug.startsWith(curatedKey)
  );
  if (baseCuratedSlug) {
    return {
      ...CURATED_BOOKS[baseCuratedSlug],
      slug: normalizedSlug,
      title: fallbackTitle || CURATED_BOOKS[baseCuratedSlug].title,
    };
  }

  // Dynamic deterministic generation for any uncatalogued book added in Supabase
  const displayTitle = fallbackTitle || slug
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");

  const generatedTheme = getDeterministicBookTheme(normalizedSlug);

  return {
    slug: normalizedSlug,
    title: displayTitle,
    originalTitleDevanagari: displayTitle,
    authors: ["Traditional Anthology / Archival Compilation"],
    publisher: "Hindustani Classical Music Archival Publication",
    isPublicDomain: false,
    language: "Hindi & Sanskrit",
    notationSystem: "Traditional Hindustani Notation",
    description: `A celebrated repository of Hindustani classical compositions preserved in the canonical literature of "${displayTitle}".`,
    coverTheme: generatedTheme,
    purchaseLinks: [
      {
        label: `Search "${displayTitle}" on Amazon`,
        url: `https://www.amazon.in/s?k=${encodeURIComponent(displayTitle)}`,
        vendor: "amazon",
        isAvailable: true,
      },
      {
        label: `Search on Exotic India`,
        url: `https://www.exoticindiaart.com/book/search/?q=${encodeURIComponent(displayTitle)}`,
        vendor: "exoticindia",
        isAvailable: true,
      },
    ],
  };
}

export function getAllKnownBookSlugs(): string[] {
  return Object.keys(CURATED_BOOKS);
}

/**
 * Resolves a raw book title (including volume/edition suffixes like "Kramik Pustak Malika, Vol. 2"
 * or "Raag Sarita (2nd Ed.)") to its curated metadata if known.
 */
export function findCuratedBook(bookTitle?: string | null): BookMetadata | null {
  if (!bookTitle || !bookTitle.trim() || bookTitle.trim().toLowerCase() === "n/a") {
    return null;
  }
  const normalizedSlug = slugifyBookTitle(bookTitle);
  if (!normalizedSlug) return null;

  if (CURATED_BOOKS[normalizedSlug]) {
    return CURATED_BOOKS[normalizedSlug];
  }

  // Strip trailing volume/edition qualifiers before checking exact or prefix matches
  const baseTitle = bookTitle.split(/[,(]/)[0]?.trim() || bookTitle;
  const baseSlug = slugifyBookTitle(baseTitle);
  if (baseSlug && CURATED_BOOKS[baseSlug]) {
    return CURATED_BOOKS[baseSlug];
  }

  const matchedKey = Object.keys(CURATED_BOOKS).find(
    (curatedKey) =>
      normalizedSlug.startsWith(`${curatedKey}-`) ||
      (baseSlug && baseSlug.startsWith(`${curatedKey}-`))
  );
  return matchedKey ? CURATED_BOOKS[matchedKey] : null;
}

/**
 * Returns true ONLY when the source book is explicitly marked public domain in CURATED_BOOKS.
 * Unknown or uncatalogued books default to false (fail-closed) so copyrighted scans never leak.
 */
export function isBookPublicDomain(bookTitle?: string | null): boolean {
  const curated = findCuratedBook(bookTitle);
  return curated?.isPublicDomain === true;
}

/**
 * Determines whether the original OCR scan PNG for a given book may be displayed to the viewer.
 * Admins can always inspect scans (including copyrighted books like Raag Sarita); public/non-admin
 * users can only see scans from verified public-domain books.
 */
export function canViewBookScan(
  bookTitle?: string | null,
  isAdmin: boolean = false
): boolean {
  if (isAdmin) return true;
  return isBookPublicDomain(bookTitle);
}

interface ScannableVersion {
  source_book?: string | null;
  label?: string | null;
  scan_image_url?: string | null;
}

interface ScannableBandish {
  book?: string | null;
  scan_image_url?: string | null;
  lyric_versions?: ScannableVersion[] | null;
}

/**
 * Strips copyrighted `scan_image_url` values from a bandish (and any alternate lyric_versions)
 * for non-admin viewers so copyrighted scan PNG URLs are never leaked in RSC payloads or state.
 */
export function sanitizeBandishScans<T extends ScannableBandish>(
  bandish: T,
  isAdmin: boolean
): T {
  if (isAdmin) return bandish;

  const primaryAllowed = isBookPublicDomain(bandish.book);
  const nextScanUrl = primaryAllowed ? bandish.scan_image_url ?? null : null;

  const nextVersions = Array.isArray(bandish.lyric_versions)
    ? bandish.lyric_versions.map((ver) => {
        const versionBook = ver.source_book || ver.label || bandish.book;
        if (isBookPublicDomain(versionBook)) return ver;
        return { ...ver, scan_image_url: null };
      })
    : bandish.lyric_versions;

  return {
    ...bandish,
    scan_image_url: nextScanUrl,
    lyric_versions: nextVersions,
  };
}
