/**
 * iwulo visual brand tokens — single source of truth for design & eng.
 * Mirror kept at brand/tokens.ts for the brand book folder.
 * Regenerate the brand book with: node scripts/build-brand-guidelines.cjs
 */

export const BRAND_NAME = "iwulo" as const;
export const BRAND_TAGLINE = "Your money assistant on WhatsApp";
export const BRAND_DOMAIN = "iwulo.app";
export const BRAND_EMAIL_DOMAIN = "iwulo.app";

/** Hex without `#` for pptxgenjs; with `#` for CSS. */
export const colors = {
  navy: { hex: "#041528", hexBare: "041528", rgb: "4, 21, 40", role: "Primary dark / hero / trust" },
  navy2: { hex: "#0A2A52", hexBare: "0A2A52", rgb: "10, 42, 82", role: "Header / elevated dark" },
  card: { hex: "#0C2E5C", hexBare: "0C2E5C", rgb: "12, 46, 92", role: "Dark card fill" },
  card2: { hex: "#071E3B", hexBare: "071E3B", rgb: "7, 30, 59", role: "Darker card / section" },
  blue: { hex: "#096CF2", hexBare: "096CF2", rgb: "9, 108, 242", role: "Primary action / links on light" },
  cyan: { hex: "#4DA3FF", hexBare: "4DA3FF", rgb: "77, 163, 255", role: "Gradient highlight" },
  green: { hex: "#03C678", hexBare: "03C678", rgb: "3, 198, 120", role: "Accent / success / CTAs" },
  coolWhite: { hex: "#F5F8FC", hexBare: "F5F8FC", rgb: "245, 248, 252", role: "Light section backgrounds" },
  ink: { hex: "#0A1B33", hexBare: "0A1B33", rgb: "10, 27, 51", role: "Body text on light" },
  muted: { hex: "#9FB3CE", hexBare: "9FB3CE", rgb: "159, 179, 206", role: "Secondary text on dark" },
  white: { hex: "#FFFFFF", hexBare: "FFFFFF", rgb: "255, 255, 255", role: "Primary text on dark" },
  borderDark: { hex: "#1B3A66", hexBare: "1B3A66", rgb: "27, 58, 102", role: "Borders on dark cards" },
} as const;

export const gradients = {
  cta: "linear-gradient(90deg, #096CF2 0%, #03C678 100%)",
  headline: "linear-gradient(90deg, #4DA3FF 0%, #03C678 100%)",
  glowBlue: "radial-gradient(circle, rgba(9,108,242,0.32), transparent 70%)",
  glowGreen: "radial-gradient(circle, rgba(3,198,120,0.22), transparent 70%)",
} as const;

export const typography = {
  display: '"Space Grotesk", "Manrope", ui-sans-serif, sans-serif',
  body: '"Manrope", ui-sans-serif, sans-serif',
  displayName: "Space Grotesk",
  bodyName: "Manrope",
  /** Safe fallback for PPT/PDF generators without webfonts */
  deckSafe: "Arial",
  scale: {
    h1: { sizePx: 48, weight: 600, family: "display" as const },
    h2: { sizePx: 32, weight: 600, family: "display" as const },
    h3: { sizePx: 20, weight: 600, family: "display" as const },
    body: { sizePx: 16, weight: 400, family: "body" as const },
    caption: { sizePx: 12, weight: 500, family: "body" as const },
    eyebrow: { sizePx: 12, weight: 600, tracking: "0.2em", family: "body" as const },
  },
} as const;

export const logo = {
  clearSpaceRatio: 0.25,
  minDigitalPx: 24,
  minPrintMm: 8,
  faviconPx: 32,
  socialAvatarPx: 400,
  wordmarkCase: "lowercase" as const,
  lockupGapEm: 0.35,
};

export const naming = {
  correct: ["iwulo"],
  incorrect: ["Iwulo", "IWULO", "Iwulo App", "iWulo"],
  rule: "Product UI and marketing always use lowercase iwulo. Sentence case for headlines is fine around the wordmark.",
};

export const voice = {
  onBrand: [
    "Pay your light bill in the chat you already have open.",
    "Print one QR. Get paid.",
    "No app to download. No wahala.",
  ],
  offBrand: [
    "Leverage our synergistic fintech ecosystem.",
    "Powered by [payment partner] and [bill aggregator].",
    "Disrupt banking for the next billion users!!!",
  ],
};

export const photography = {
  do: [
    "Nigerian people in real shops, streets, and homes",
    "Phones and chat as the product moment",
    "Warm natural light; navy/green accents in wardrobe when possible",
  ],
  dont: [
    "Generic stock handshakes or glass-tower skylines",
    "Partner logos on aprons, cards, or signage",
    "Heavy purple glow / cream-serif poster looks",
  ],
};
