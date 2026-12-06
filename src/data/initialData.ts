import {
  EducationItem,
  ExperienceItem,
  MediaAsset,
  Project,
  SiteSettings
} from '../types';

export const initialSiteSettings: SiteSettings = {
  siteTitle: 'Yogendra Chaudhary — UI/UX & Product Designer Portfolio',
  brandName: 'YOGENDRA',
  brandRole: 'PRODUCT DESIGNER',
  email: 'yogendrachaudhary2061@gmail.com',
  phone: '+977 9800000000',
  location: 'Kathmandu, Nepal',
  aboutIntro:
    'I am a UI/UX & Product Designer focused on turning complex workflows into clear, structured, implementation-ready interfaces.',
  aboutDetails:
    'I partner with product teams and founders to design scalable web platforms, multi-step user journeys, and reusable Figma component libraries built for seamless engineering handoff.',
  homeSections: {
    hero: true,
    work: true,
    about: true,
    connect: true
  },
  homeSectionOrder: ['hero', 'work', 'about', 'connect'],
  aboutSections: {
    profile: true,
    experience: true,
    education: true
  },
  aboutSectionOrder: ['profile', 'experience', 'education'],
  profileImage: '/assets/media/hero-id-portrait.jpeg',
  aboutVideo: '/assets/media/about-profile-video.mp4',
  behanceUrl: 'https://www.behance.net/yogendrachaudhary1',
  linkedinUrl: 'https://www.linkedin.com/in/yogendrach',
  availabilityText: 'Available for\nFull-time & Freelance',
  availabilityStatus: 'available',
  footerText: '© 2026 Yogendra Chaudhary. All rights reserved.',
  footerSubtitle: 'UI/UX & Product Designer',
  resumeUrl: '/assets/Yogendra_Chaudhary_CV.pdf',
  seo: {
    title: 'Yogendra Chaudhary — UI/UX & Product Designer Portfolio',
    description:
      'UI/UX and Product Designer creating clear software interfaces, reusable components, user-centered workflows, and implementation-ready product experiences.',
    canonicalUrl: 'https://yogendrach.vercel.app/',
    ogImage: '/og-portfolio.jpg',
    robots: 'index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1'
  },
  siteCopy: {
    navHome: 'Home',
    navWork: 'Work',
    navAbout: 'About',
    navResume: 'Resume',
    navContact: 'Get in touch',
    navMenuOpen: 'Open menu',
    navMenuClose: 'Close menu',

    heroFirstName: 'YOGENDRA',
    heroLastName: 'CHAUDHARY',
    heroRole: 'UI/UX & PRODUCT DESIGNER',
    heroDescription:
      'Designing clear software interfaces, reusable design systems, and user-centered product experiences built for real-world scale.',
    heroAboutButton: 'About me',
    heroWorkButton: 'Selected work',

    idCardName: 'YOGENDRA CHAUDHARY',
    idCardTopline: 'KATHMANDU · NP',
    idCardRole: 'UI/UX & Product Designer',
    idCardMicroline: 'Design Systems & Flows',
    idCardDescription: 'Desktop & Mobile Products',

    orbitFigma: 'Figma',
    orbitPhotoshop: 'Photoshop',
    orbitIllustrator: 'Illustrator',
    orbitPremiere: 'Premiere',
    orbitFramer: 'Framer',
    orbitChatGPT: 'ChatGPT',
    orbitCanva: 'Canva',
    orbitClaude: 'Claude',
    orbitPhotoshopMark: 'Ps',
    orbitIllustratorMark: 'Ai',
    orbitPremiereMark: 'Pr',
    orbitFramerMark: 'Fr',

    workHeading: 'Selected Work',
    workDescription:
      'Case studies spanning institutional platforms, booking flows, and tokenized design systems across desktop and mobile.',
    filterAll: 'All',
    filterProduct: 'Product Design',
    filterArchive: 'Design Practice',
    emptyProjectsHeading: 'No published projects yet',
    emptyProjectsDescription:
      'Published case studies will appear here as soon as they are added in the studio.',
    emptyProjectsButton: 'Open Studio',

    aboutHeading: 'About Me',
    aboutCaption: 'Product Designer · Kathmandu',
    aboutNavAbout: 'Profile',
    aboutNavExperience: 'Experience',
    aboutNavEducation: 'Education',
    viewResume: 'View Resume',
    downloadCv: 'Download CV',
    behance: 'Behance',
    linkedIn: 'LinkedIn',
    experienceHeading: 'Experience',
    certificatesHeading: 'Certificates',
    certificateView: 'View certificate',
    educationHeading: 'Education',
    currentLabel: 'Present',
    connectHeading: "Let's work together",
    footerEmail: 'Email',
    footerResume: 'Resume',

    backToOverview: 'Back to overview',
    backToProjects: 'Back to projects',
    backToTop: 'Back to top',
    viewNextProject: 'Next project',
    caseStudyLabel: 'Case Study',
    roleLabel: 'Role',
    durationLabel: 'Duration',
    deliverablesLabel: 'Deliverables',
    figmaButton: 'View Figma File',
    liveProjectButton: 'Visit Live Site',
    jumpTo: 'Jump to',
    sectionsFallback: 'Sections',

    comparisonFirstAttempt: 'First Attempt',
    comparisonProblem: 'The Problem',
    comparisonFix: 'The Fix',
    comparisonLearning: 'Key Learning',
    decisionConstraint: 'Constraint',
    decisionAction: 'What I Did',
    decisionWhy: 'Why It Works'
  }
};

export const initialProjects: Project[] = [
  {
    id: 'somtu',
    title: 'SOMTU Website',
    slug: 'somtu',
    shortSummary:
      'Designing the complete School of Management, Tribhuvan University digital platform across 87 responsive screens and 81 component variants.',
    heroSubtitle:
      'A full-scale digital redesign for the School of Management at Tribhuvan University — unifying admissions, academic programs, notices, and faculty workflows across desktop and mobile.',
    introduction:
      'The School of Management at Tribhuvan University (SOMTU) needed a modern, trustworthy public web platform where prospective applicants, current students, and faculty could find academic programs, admission timelines, notices, and event updates without friction.',
    summary:
      'End-to-end UX architecture, 87 responsive screens, and a tokenized Figma component library for Tribhuvan University’s flagship management school.',
    heroImage: {
      url: '/assets/media/somtu-cover.webp',
      alt: 'SOMTU Website desktop and mobile responsive overview'
    },
    coverImage: '/assets/media/somtu-cover.webp',
    category: 'product',
    categoryLabel: 'Product Design',
    mediaNote: '87 Screens · 81 Component Variants',
    year: '2025',
    order: 1,
    displayOrder: 1,
    status: 'published',
    featured: true,
    route: '/somtu',
    role: 'Lead UI/UX & Product Designer',
    duration: '8 Weeks',
    deliverables: [
      'Information architecture & sitemap overhaul',
      '87 responsive screens (1440 px desktop & 428 px mobile)',
      '81-variant tokenized Figma design system',
      'Interactive admissions & program discovery prototype'
    ],
    figmaUrl: 'https://www.figma.com',
    figmaButtonText: 'View Figma File',
    showFigmaButton: true,
    externalProjectUrl: 'https://somtu.edu.np',
    showExternalProjectButton: true,
    theme: {
      preset: 'default'
    },
    seo: {
      title: 'SOMTU Website Case Study — Yogendra Chaudhary',
      description:
        'UX case study on designing the complete School of Management, Tribhuvan University website across desktop and mobile.',
      image: '/assets/media/somtu-cover.webp'
    },
    createdAt: '2025-02-01T00:00:00.000Z',
    updatedAt: '2025-02-15T00:00:00.000Z',
    sections: [
      {
        id: 'the-problem',
        type: 'problem',
        navigationLabel: 'The Problem',
        heading: 'THE PROBLEM',
        intro:
          'Prospective students and faculty struggled to navigate fragmented program pages, buried admission notices, and non-responsive layouts.',
        visible: true,
        order: 1,
        blocks: [
          {
            id: 'somtu-prob-cg',
            type: 'cardGrid',
            columns: 2,
            cards: [
              {
                title: 'Applicants needed clarity',
                items: [
                  'Program requirements and fee structures were scattered across PDFs',
                  'Admission deadlines were buried under generic announcement lists',
                  'Mobile navigation collapsed unpredictably on smaller viewports'
                ]
              },
              {
                title: 'Students & faculty needed speed',
                items: [
                  'Frequent academic calendar and exam notice lookups',
                  'Consistent filtering for notices, research, and events',
                  'Clear visual hierarchy for urgent administrative updates'
                ]
              }
            ]
          },
          {
            id: 'somtu-prob-img',
            type: 'fullWidthImage',
            url: '/assets/media/somtu-architecture.webp',
            alt: 'SOMTU information architecture and user flow mapping'
          }
        ]
      },
      {
        id: 'my-challenge',
        type: 'challenge',
        navigationLabel: 'My Challenge',
        heading: 'MY CHALLENGE',
        visible: true,
        order: 2,
        blocks: [
          {
            id: 'somtu-chal-p',
            type: 'paragraph',
            text: 'Consolidate dozens of academic programs, admission portals, and administrative announcements into one cohesive interface that feels authoritative on desktop while remaining effortless on mobile.'
          },
          {
            id: 'somtu-chal-bl',
            type: 'bulletList',
            title: 'Key Constraints:',
            items: [
              'Preserve institutional credibility and Tribhuvan University brand equity',
              'Support high-volume dynamic notices, downloadable circulars, and event timelines',
              'Deliver parity across desktop (1440 px) and mobile (428 px) breakpoints',
              'Document every state and token for clean developer handoff'
            ]
          }
        ]
      },
      {
        id: 'insights',
        type: 'insights',
        navigationLabel: 'Insights',
        heading: 'The aha moment - insights',
        visible: true,
        order: 3,
        blocks: [
          {
            id: 'somtu-ins-tag',
            type: 'paragraph',
            text: 'Institutional trust comes from predictable navigation, not visual noise.',
            highlight: true
          },
          {
            id: 'somtu-ins-cg',
            type: 'cardGrid',
            columns: 3,
            cards: [
              {
                title: 'Lead with intent',
                desc: 'Every visitor arrives either to explore a degree program or check a recent notice — surface both immediately.'
              },
              {
                title: 'Standardize list patterns',
                desc: 'Shared filter bars, notice rows, and badge treatments cut learning time across every section.'
              },
              {
                title: 'Structure dense forms',
                desc: 'Multi-step admission and inquiry flows prevent fatigue when gathering academic history.'
              }
            ]
          }
        ]
      },
      {
        id: 'key-decisions',
        type: 'keyDecisions',
        navigationLabel: 'Key Decisions & Why?',
        heading: 'KEY DECISIONS & WHY?',
        visible: true,
        order: 4,
        blocks: [
          {
            id: 'somtu-dec-list',
            type: 'decisionList',
            decisions: [
              {
                title: 'Unified academic navigation shell',
                constraint: 'Multiple degree tracks (MBA, BBM, MPhil, PhD) and campus resources competing for top-level space.',
                whatIDid: 'Grouped offerings into a structured mega-menu with persistent Apply & Notices utility triggers.',
                why: 'Visitors locate any program or circular within two clicks without losing orientation.'
              },
              {
                title: 'Actionable notice & event cards',
                constraint: 'Urgent exam schedules and admission calls were indistinguishable from archived announcements.',
                whatIDid: 'Introduced category tags, date badges, and inline document download triggers.',
                why: 'Returning students scan critical updates in seconds instead of opening multiple pages.'
              }
            ]
          }
        ]
      },
      {
        id: 'what-didnt-work',
        type: 'whatDidNotWork',
        navigationLabel: 'What didn’t work',
        heading: 'but.. WHAT NEEDED WORK?',
        visible: true,
        order: 5,
        blocks: [
          {
            id: 'somtu-comp',
            type: 'twoColumnComparison',
            firstAttempt: 'Showing all program comparison columns side by side on tablet and mobile.',
            problem: 'Wide curriculum tables clipped horizontally and hid tuition and eligibility details.',
            fix: 'Converted curriculum matrices into tabbed accordion modules with sticky semester summaries on mobile.',
            learning: 'Dense academic tables need progressive disclosure on narrow viewports.'
          }
        ]
      },
      {
        id: 'design-system',
        type: 'designSystem',
        navigationLabel: 'Design System',
        heading: 'DESIGN SYSTEM',
        visible: true,
        order: 6,
        blocks: [
          {
            id: 'somtu-ds-car',
            type: 'carousel',
            slides: [
              {
                url: '/assets/media/somtu-cover.webp',
                title: 'Component Library & Variants',
                alt: 'SOMTU Component Library & Variants'
              },
              {
                url: '/assets/media/somtu-design-system.webp',
                title: 'Typography & Elevation Tokens',
                alt: 'SOMTU Typography & Elevation Tokens'
              },
              {
                url: '/assets/media/somtu-mobile-screens.webp',
                title: 'Layout Guidelines & Navigation',
                alt: 'SOMTU Layout Guidelines & Navigation'
              }
            ]
          }
        ]
      },
      {
        id: 'the-product',
        type: 'product',
        navigationLabel: 'The Product',
        heading: 'THE PRODUCT',
        visible: true,
        order: 7,
        blocks: [
          {
            id: 'somtu-prod-desc',
            type: 'paragraph',
            text: 'Final responsive production screens covering program discovery, admissions, and campus life across desktop and mobile.'
          },
          {
            id: 'somtu-prod-1',
            type: 'fullWidthImage',
            url: '/assets/media/somtu-cover.webp',
            alt: 'SOMTU Website desktop screens'
          },
          {
            id: 'somtu-prod-2',
            type: 'fullWidthImage',
            url: '/assets/media/somtu-mobile-screens.webp',
            alt: 'SOMTU Website mobile screens'
          }
        ]
      }
    ]
  },
  {
    id: 'the-vedic-sewa',
    title: 'The Vedic Sewa',
    slug: 'the-vedic-sewa',
    shortSummary:
      'Designing an end-to-end spiritual & Vedic service booking platform with guided ritual customization, transparent pricing, and practitioner scheduling.',
    heroSubtitle:
      'A serene, conversion-focused service platform enabling families to discover, customize, and book verified Vedic rituals and consultations online.',
    introduction:
      'The Vedic Sewa connects households with experienced Vedic practitioners for ceremonies, pujas, and consultations. The challenge was translating deeply traditional rituals into a transparent, modern digital booking flow.',
    summary:
      'Service discovery, ritual booking stepper, and cohesive design tokens for a modern Vedic services platform.',
    heroImage: {
      url: '/assets/media/vedic-sewa-cover.png',
      alt: 'The Vedic Sewa platform showcase'
    },
    coverImage: '/assets/media/vedic-sewa-cover.png',
    category: 'product',
    categoryLabel: 'Product Design',
    mediaNote: 'Service Platform · Design System',
    year: '2025',
    order: 2,
    displayOrder: 2,
    status: 'published',
    featured: true,
    route: '/the-vedic-sewa',
    role: 'Product & UI/UX Designer',
    duration: '6 Weeks',
    deliverables: [
      'Service catalog & ritual detail architecture',
      'Guided multi-step booking & samagri checklist flow',
      'Warm editorial design tokens & component kit',
      'Responsive desktop & mobile experience'
    ],
    figmaUrl: 'https://www.figma.com',
    figmaButtonText: 'View Figma File',
    showFigmaButton: true,
    externalProjectUrl: '',
    showExternalProjectButton: false,
    theme: {
      preset: 'amber'
    },
    seo: {
      title: 'The Vedic Sewa Case Study — Yogendra Chaudhary',
      description:
        'UX case study for The Vedic Sewa service discovery and ritual booking platform.',
      image: '/assets/media/vedic-sewa-cover.png'
    },
    createdAt: '2025-01-10T00:00:00.000Z',
    updatedAt: '2025-01-28T00:00:00.000Z',
    sections: [
      {
        id: 'the-problem',
        type: 'problem',
        navigationLabel: 'The Problem',
        heading: 'THE PROBLEM',
        intro:
          'Booking authentic Vedic ceremonies traditionally relied on informal phone referrals with unclear pricing, duration, and preparation checklists.',
        visible: true,
        order: 1,
        blocks: [
          {
            id: 'vedic-prob-cg',
            type: 'cardGrid',
            columns: 2,
            cards: [
              {
                title: 'Lack of ritual transparency',
                items: [
                  'Families were unsure what items (samagri) were included vs. self-arranged',
                  'Pricing and ceremony duration varied wildly without upfront breakdown',
                  'Language and regional preferences were difficult to specify'
                ]
              },
              {
                title: 'Fragmented scheduling experience',
                items: [
                  'Auspicious date selection required repeated back-and-forth calls',
                  'No clear booking confirmation or preparation reminders',
                  'Mobile visitors needed quick trust signals before booking'
                ]
              }
            ]
          }
        ]
      },
      {
        id: 'key-decisions',
        type: 'keyDecisions',
        navigationLabel: 'Key Decisions & Why?',
        heading: 'KEY DECISIONS & WHY?',
        visible: true,
        order: 2,
        blocks: [
          {
            id: 'vedic-dec-list',
            type: 'decisionList',
            decisions: [
              {
                title: 'Guided ritual configuration stepper',
                constraint: 'Each ceremony varies by samagri inclusion, number of priests, and preferred language.',
                whatIDid: 'Designed a step-by-step booking drawer showing live price updates and included items at each stage.',
                why: 'Eliminates surprises at checkout and gives families confidence in what is covered.'
              },
              {
                title: 'Warm editorial visual language',
                constraint: 'Avoid generic SaaS aesthetics while maintaining crisp legibility and modern usability.',
                whatIDid: 'Paired warm saffron accents with structured cards, clear iconography, and generous breathing room.',
                why: 'Honors cultural reverence while preserving instant comprehension.'
              }
            ]
          }
        ]
      },
      {
        id: 'design-system',
        type: 'designSystem',
        navigationLabel: 'Design System',
        heading: 'DESIGN SYSTEM',
        visible: true,
        order: 3,
        blocks: [
          {
            id: 'vedic-ds-car',
            type: 'carousel',
            slides: [
              {
                url: '/assets/media/vedic-sewa-tokens.webp',
                title: 'Color, Typography & Surface Tokens',
                alt: 'The Vedic Sewa design tokens'
              },
              {
                url: '/assets/media/vedic-sewa-platform.webp',
                title: 'Platform Components & Booking Cards',
                alt: 'The Vedic Sewa platform components'
              }
            ]
          }
        ]
      },
      {
        id: 'the-product',
        type: 'product',
        navigationLabel: 'The Product',
        heading: 'THE PRODUCT',
        visible: true,
        order: 4,
        blocks: [
          {
            id: 'vedic-prod-desc',
            type: 'paragraph',
            text: 'Core service discovery, ceremony details, and guided booking screens crafted for clarity and trust.'
          },
          {
            id: 'vedic-prod-1',
            type: 'fullWidthImage',
            url: '/assets/media/vedic-sewa-platform.webp',
            alt: 'The Vedic Sewa responsive platform screens'
          },
          {
            id: 'vedic-prod-2',
            type: 'fullWidthImage',
            url: '/assets/media/vedic-sewa-tokens.webp',
            alt: 'The Vedic Sewa component tokens'
          }
        ]
      }
    ]
  }
];

export const initialExperience: ExperienceItem[] = [
  {
    id: 'exp-product-designer',
    role: 'UI/UX & Product Designer',
    company: 'Independent & Product Studio Collaborations',
    dates: '2024 – Present',
    duration: '1+ yr',
    current: true,
    headline: 'Leading end-to-end UX architecture and design systems.',
    description:
      'Designing responsive web applications, institutional portals, and multi-step SaaS workflows from discovery wireframes to developer-ready Figma component libraries.',
    tags: ['Product Design', 'Design Systems', 'Figma', 'Prototyping', 'UX Research'],
    certificates: [],
    order: 1,
    visible: true
  },
  {
    id: 'exp-uiux-intern',
    role: 'UI/UX Designer',
    company: 'Digital Product & Web Teams',
    dates: '2023 – 2024',
    duration: '1 yr',
    current: false,
    headline: 'Crafting user flows, responsive grids, and interactive prototypes.',
    description:
      'Partnered with front-end engineers to ship accessible web interfaces, standardize UI tokens, and iterate on usability findings across desktop and mobile viewports.',
    tags: ['UI Design', 'Wireframing', 'Responsive Web', 'Developer Handoff'],
    certificates: [],
    order: 2,
    visible: true
  }
];

export const initialEducation: EducationItem[] = [
  {
    id: 'edu-bachelor',
    title: 'Bachelor in Information & Technology / Management Studies',
    institution: 'Tribhuvan University',
    location: 'Kathmandu, Nepal',
    dates: '2021 – Present',
    status: 'Pursuing',
    program: 'Undergraduate',
    year: '2026',
    description:
      'Focused on human-computer interaction, software product architecture, and digital systems design.',
    tags: ['HCI', 'Software Systems', 'Product Thinking'],
    order: 1,
    visible: true
  }
];

export const initialMediaAssets: MediaAsset[] = [
  {
    id: 'media-hero-portrait',
    name: 'Hero ID Portrait',
    url: '/assets/media/hero-id-portrait.jpeg',
    mimeType: 'image/jpeg',
    size: 145000,
    uploadedAt: '2025-02-01T00:00:00.000Z'
  },
  {
    id: 'media-about-video',
    name: 'About Profile Video',
    url: '/assets/media/about-profile-video.mp4',
    mimeType: 'video/mp4',
    size: 1850000,
    uploadedAt: '2025-02-01T00:00:00.000Z'
  },
  {
    id: 'media-somtu-cover',
    name: 'SOMTU Cover',
    url: '/assets/media/somtu-cover.webp',
    mimeType: 'image/webp',
    size: 240000,
    uploadedAt: '2025-02-01T00:00:00.000Z'
  },
  {
    id: 'media-somtu-ds',
    name: 'SOMTU Design System',
    url: '/assets/media/somtu-design-system.webp',
    mimeType: 'image/webp',
    size: 220000,
    uploadedAt: '2025-02-01T00:00:00.000Z'
  },
  {
    id: 'media-somtu-mobile',
    name: 'SOMTU Mobile Screens',
    url: '/assets/media/somtu-mobile-screens.webp',
    mimeType: 'image/webp',
    size: 210000,
    uploadedAt: '2025-02-01T00:00:00.000Z'
  },
  {
    id: 'media-somtu-arch',
    name: 'SOMTU Architecture',
    url: '/assets/media/somtu-architecture.webp',
    mimeType: 'image/webp',
    size: 195000,
    uploadedAt: '2025-02-01T00:00:00.000Z'
  },
  {
    id: 'media-vedic-cover',
    name: 'The Vedic Sewa Cover',
    url: '/assets/media/vedic-sewa-cover.png',
    mimeType: 'image/png',
    size: 310000,
    uploadedAt: '2025-01-28T00:00:00.000Z'
  },
  {
    id: 'media-vedic-platform',
    name: 'The Vedic Sewa Platform',
    url: '/assets/media/vedic-sewa-platform.webp',
    mimeType: 'image/webp',
    size: 245000,
    uploadedAt: '2025-01-28T00:00:00.000Z'
  },
  {
    id: 'media-vedic-tokens',
    name: 'The Vedic Sewa Tokens',
    url: '/assets/media/vedic-sewa-tokens.webp',
    mimeType: 'image/webp',
    size: 185000,
    uploadedAt: '2025-01-28T00:00:00.000Z'
  },
  {
    id: 'media-resume-pdf',
    name: 'Yogendra Chaudhary CV',
    url: '/assets/Yogendra_Chaudhary_CV.pdf',
    mimeType: 'application/pdf',
    size: 420000,
    uploadedAt: '2025-02-01T00:00:00.000Z'
  }
];
