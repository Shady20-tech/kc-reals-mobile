export const colors = {
  ink950: "#06090B",
  ink900: "#0C1316",
  ink800: "#162226",
  ink700: "#243237",
  ink600: "#3A4A4F",
  ink500: "#5C6B70",
  ink400: "#7D8B8F",
  ink300: "#A9B4B6",
  ink200: "#CDD5D5",
  ink100: "#E7ECEB",
  ink50: "#F3F6F5",
  paper: "#F7F8F5",
  surface: "#FFFFFF",
  teal700: "#006E6A",
  teal600: "#00837E",
  teal500: "#0B9B95",
  teal300: "#4ED9D4",
  teal100: "#D9F4F1",
  gold: "#A8792A",
  goldSoft: "#F4E8D3",
  danger: "#B42318",
  dangerSoft: "#FEECEA",
  warning: "#B54708",
  warningSoft: "#FEF3E7",
  success: "#067647",
  successSoft: "#E8F6EF",
  white: "#FFFFFF",
  black: "#000000",
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 18,
  xl: 26,
  pill: 999,
} as const;

export const shadow = {
  card: {
    shadowColor: "#06090B",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.06,
    shadowRadius: 20,
    elevation: 3,
  },
  floating: {
    shadowColor: "#06090B",
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.12,
    shadowRadius: 30,
    elevation: 8,
  },
} as const;
