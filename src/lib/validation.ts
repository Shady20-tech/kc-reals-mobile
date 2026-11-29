import { z } from "zod";

import {
  LISTING_TYPES,
  PRICE_PERIODS,
  PRICE_PERIODS_BY_TYPE,
  PROPERTY_KINDS,
  PROPERTY_TYPES,
} from "./constants";

const emailSchema = z.string().trim().email("Enter a valid email address.");
const passwordSchema = z
  .string()
  .min(8, "Use at least 8 characters.")
  .max(128, "Use 128 characters or fewer.");

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password."),
});

export const signUpSchema = z
  .object({
    fullName: z.string().trim().min(2, "Enter your full name.").max(200),
    email: emailSchema,
    phone: z
      .string()
      .trim()
      .regex(/^[0-9+ ()./-]{5,32}$/, "Enter a valid phone number."),
    password: passwordSchema,
    confirmPassword: z.string(),
    accountType: z.enum(["buyer", "landlord", "agent"]),
    dateOfBirth: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD."),
    permanentResidency: z.enum(["true", "false"]).optional(),
  })
  .refine((value) => value.password === value.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z
  .object({
    email: emailSchema,
    token: z
      .string()
      .trim()
      .regex(/^\d{6}$/, "Enter the 6-digit code."),
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((value) => value.password === value.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

export const newPasswordSchema = z
  .object({
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((value) => value.password === value.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

const optionalInteger = (min: number, max: number, message: string) =>
  z
    .string()
    .trim()
    .refine((value) => value === "" || /^\d+$/.test(value), message)
    .refine((value) => value === "" || (Number(value) >= min && Number(value) <= max), message);

export const listingFormSchema = z
  .object({
    title: z.string().trim().min(4, "Enter at least 4 characters.").max(200),
    description: z.string().trim().min(20, "Enter at least 20 characters.").max(20000),
    listingType: z.enum(LISTING_TYPES),
    propertyKind: z.enum(PROPERTY_KINDS),
    propertyType: z.enum(PROPERTY_TYPES),
    regionId: z.string().uuid("Choose a region."),
    divisionId: z.string().optional().default(""),
    subdivisionId: z.string().optional().default(""),
    locality: z.string().trim().max(160).optional().default(""),
    highlights: z.string().trim().max(4000).optional().default(""),
    amenities: z.string().trim().max(2000).optional().default(""),
    price: z
      .string()
      .trim()
      .transform((value) => value.replace(/[\s\u00a0,]/g, ""))
      .refine((value) => value === "" || /^\d+$/.test(value), {
        message: "Enter a whole number of francs.",
      }),
    pricePeriod: z.enum(PRICE_PERIODS),
    priceOnRequest: z.boolean().default(false),
    landAreaSqm: optionalInteger(1, 10000000, "Enter a whole number."),
    buildingAreaSqm: optionalInteger(1, 1000000, "Enter a whole number."),
    bedrooms: optionalInteger(0, 50, "Enter a whole number."),
    bathrooms: optionalInteger(0, 50, "Enter a whole number."),
    yearBuilt: optionalInteger(1800, 2100, "Enter a whole number."),
    longitude: z.string().trim().optional().default(""),
    latitude: z.string().trim().optional().default(""),
    exactAddress: z.string().trim().max(300).optional().default(""),
    ownerName: z.string().trim().max(200).optional().default(""),
    ownerPhone: z.string().trim().max(40).optional().default(""),
    ownerEmail: z.string().trim().max(254).optional().default(""),
    internalNotes: z.string().trim().max(4000).optional().default(""),
  })
  .superRefine((value, ctx) => {
    if (value.priceOnRequest && value.price !== "") {
      ctx.addIssue({
        code: "custom",
        path: ["price"],
        message: "Leave the price blank when it is on request.",
      });
    }
    if (!value.priceOnRequest && value.price === "") {
      ctx.addIssue({
        code: "custom",
        path: ["price"],
        message: "Enter a price, or mark it as on request.",
      });
    }
    if (!PRICE_PERIODS_BY_TYPE[value.listingType].includes(value.pricePeriod)) {
      ctx.addIssue({
        code: "custom",
        path: ["pricePeriod"],
        message: "Choose a period that suits the listing type.",
      });
    }
    if (value.subdivisionId && !value.divisionId) {
      ctx.addIssue({
        code: "custom",
        path: ["divisionId"],
        message: "Choose a division before a subdivision.",
      });
    }
    const hasLongitude = value.longitude !== "";
    const hasLatitude = value.latitude !== "";
    if (hasLongitude !== hasLatitude) {
      ctx.addIssue({
        code: "custom",
        path: [hasLongitude ? "latitude" : "longitude"],
        message: "Enter both coordinates, or neither.",
      });
    }
    for (const [field, raw] of [
      ["longitude", value.longitude],
      ["latitude", value.latitude],
    ] as const) {
      if (raw === "") continue;
      const parsed = Number(raw);
      if (!Number.isFinite(parsed)) {
        ctx.addIssue({ code: "custom", path: [field], message: "Enter a decimal number." });
      } else if (field === "longitude" && (parsed < 8 || parsed > 17)) {
        ctx.addIssue({
          code: "custom",
          path: [field],
          message: "Longitude must be between 8.0 and 17.0.",
        });
      } else if (field === "latitude" && (parsed < 1 || parsed > 13.5)) {
        ctx.addIssue({
          code: "custom",
          path: [field],
          message: "Latitude must be between 1.0 and 13.5.",
        });
      }
    }
  });

export type ListingFormValues = z.infer<typeof listingFormSchema>;

export const kycFormSchema = z.object({
  membershipType: z.enum(["landlord", "agent"]),
  companyName: z.string().trim().max(160).optional().default(""),
  fullLegalName: z.string().trim().min(2, "Enter your full legal name.").max(200),
  email: emailSchema,
  phone: z
    .string()
    .trim()
    .regex(/^[0-9+ ()./-]{5,32}$/, "Enter a valid phone number."),
  countryOfResidence: z.string().trim().min(2).max(80),
  currentLocation: z.string().trim().min(2).max(200),
  residencyStatus: z.enum(["permanent", "temporary"]),
  dateOfBirth: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD."),
  idType: z.enum([
    "national_id_card",
    "drivers_license",
    "international_passport",
    "other_government_id",
  ]),
  idIssuingCountry: z.string().trim().min(2).max(80),
  idNumberLast4: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9]{4}$/, "Enter the last 4 characters."),
  videoConsent: z.boolean(),
  declaration: z.boolean(),
});

export type KycFormValues = z.infer<typeof kycFormSchema>;

export const inquiryFormSchema = z.object({
  listingId: z.string().uuid(),
  fullName: z.string().trim().min(1, "Enter your name.").max(200),
  email: emailSchema,
  phone: z
    .string()
    .trim()
    .max(40)
    .refine(
      (value) => value === "" || /^[+()\d\s.-]{6,40}$/.test(value),
      "Enter a valid phone number.",
    ),
  message: z.string().trim().min(10, "Enter at least 10 characters.").max(5000),
  acquisitionPurpose: z.enum(["", "residence", "investment", "business", "other"]).default(""),
  viewingRequest: z.boolean().default(false),
  consent: z.boolean(),
});

export type InquiryFormValues = z.infer<typeof inquiryFormSchema>;
