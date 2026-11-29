import type { Database } from "./database.types";

export type Tables = Database["public"]["Tables"];
export type Enums = Database["public"]["Enums"];

export type Profile = Tables["profiles"]["Row"];
export type Membership = Tables["real_estate_memberships"]["Row"];
export type AgentProfile = Tables["agent_profiles"]["Row"];
export type PropertyListing = Tables["property_listings"]["Row"];
export type ListingMedia = Tables["listing_media"]["Row"];
export type ListingSubmission = Tables["listing_submissions"]["Row"];
export type Region = Tables["regions"]["Row"];
export type Division = Tables["divisions"]["Row"];
export type Subdivision = Tables["subdivisions"]["Row"];
export type KycApplication = Tables["real_estate_kyc_applications"]["Row"];
export type KycDocument = Tables["real_estate_kyc_documents"]["Row"];
export type Inquiry = Tables["inquiries"]["Row"];

export type UserRole = Enums["user_role"];
export type ListingStatus = Enums["listing_status"];
export type ListingType = Enums["listing_type"];
export type PropertyKind = Enums["listing_property_kind"];
export type PropertyType = Enums["property_type"];
export type PricePeriod = Enums["price_period"];
export type MembershipType = Enums["membership_type"];
export type MembershipStatus = Enums["membership_status"];
export type KycStatus = Enums["kyc_status"];
export type SubmissionStatus = Enums["submission_status"];
export type KycDocumentKind = Enums["kyc_document_kind"];
export type KycIdType = Enums["kyc_id_type"];

export type ListingImage = {
  id: string;
  path: string;
  url: string;
  alt: string;
  caption: string | null;
  isPrimary: boolean;
  position: number;
};

export type ListingCardModel = {
  id: string;
  reference: string;
  slug: string;
  title: string;
  listingType: ListingType;
  propertyKind: PropertyKind;
  propertyType: PropertyType;
  status: ListingStatus;
  priceMinor: number | null;
  currency: string;
  pricePeriod: PricePeriod;
  priceOnRequest: boolean;
  bedrooms: number | null;
  bathrooms: number | null;
  landAreaSqm: number | null;
  buildingAreaSqm: number | null;
  locality: string | null;
  regionName: string;
  regionSlug: string;
  imageUrl: string | null;
  isFeatured: boolean;
  publisherVerified: boolean;
  publishedAt: string | null;
  createdAt: string;
  agentName: string | null;
};

export type ListingDetailModel = ListingCardModel & {
  description: string;
  highlights: string[];
  amenities: string[];
  images: ListingImage[];
  agentId: string | null;
  agentPhone: string | null;
  agentEmail: string | null;
  regionId: string;
  divisionId: string | null;
  subdivisionId: string | null;
  location: { latitude: number; longitude: number; precisionMetres: number } | null;
  viewCount: number;
  inquiryCount: number;
  source: string;
  ownerId: string | null;
  managedBy: string | null;
  createdBy?: string | null;
};

export type DashboardListing = ListingCardModel & {
  description: string;
  regionId: string;
  divisionId: string | null;
  subdivisionId: string | null;
  highlights: string[];
  amenities: string[];
  yearBuilt: number | null;
  source: string;
  ownerId: string | null;
  managedBy: string | null;
  agentId: string | null;
  createdBy?: string | null;
  submissionStatus: SubmissionStatus | null;
  submissionId: string | null;
};

export type TeamSubmission = {
  id: string;
  listingId: string;
  status: SubmissionStatus;
  submitterName: string;
  submitterEmail: string | null;
  submitterPhone: string | null;
  notes: string | null;
  reviewNotes: string | null;
  createdAt: string;
  listing: {
    id: string;
    reference: string;
    title: string;
    slug: string;
    description: string;
    highlights: string[];
    amenities: string[];
    status: ListingStatus;
    priceMinor: number | null;
    currency: string;
    regionName: string;
    imageUrl: string | null;
    images: string[];
  };
};

export type TeamKycApplication = KycApplication & {
  profileName: string | null;
  profileEmail: string | null;
  documents: KycDocument[];
};

export type TeamInquiry = Inquiry & {
  listingReference: string | null;
  listingTitle: string | null;
};

export type TeamQueue = {
  submissions: TeamSubmission[];
  kycApplications: TeamKycApplication[];
  memberships: (Membership & { profileName: string | null; profileEmail: string | null })[];
  inquiries: TeamInquiry[];
  counts: {
    pendingSubmissions: number;
    pendingKyc: number;
    unverifiedApproved: number;
    newInquiries: number;
  };
};

export type AccountDashboard = {
  profile: Profile;
  memberships: Membership[];
  agentProfile: AgentProfile | null;
  kycApplications: KycApplication[];
  listingCounts: {
    total: number;
    draft: number;
    pending: number;
    published: number;
    archived: number;
  };
};
