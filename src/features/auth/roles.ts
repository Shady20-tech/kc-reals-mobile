import type { AgentProfile, Membership, MembershipType, UserRole } from "@/lib/types";

export const TEAM_ROLES: readonly UserRole[] = [
  "real_estate_staff",
  "real_estate_admin",
  "super_admin",
];

export const REAL_ESTATE_ADMIN_ROLES: readonly UserRole[] = ["real_estate_admin", "super_admin"];

export const KYC_REVIEWER_ROLES: readonly UserRole[] = ["super_admin"];

/** Internal KC Technology accounts. KYC is for customers outside the company. */
export const COMPANY_STAFF_ROLES: readonly UserRole[] = [
  "real_estate_agent",
  "real_estate_staff",
  "real_estate_admin",
  "digital_marketing_staff",
  "digital_marketing_admin",
  "electrical_staff",
  "electrical_admin",
  "department_staff",
  "super_admin",
];

export function isCompanyStaffRole(role: UserRole | null | undefined): boolean {
  return Boolean(role && COMPANY_STAFF_ROLES.includes(role));
}

export function isTeamRole(role: UserRole | null | undefined): boolean {
  return Boolean(role && TEAM_ROLES.includes(role));
}

export function isRealEstateAdminRole(role: UserRole | null | undefined): boolean {
  return Boolean(role && REAL_ESTATE_ADMIN_ROLES.includes(role));
}

export function isKycReviewerRole(role: UserRole | null | undefined): boolean {
  return Boolean(role && KYC_REVIEWER_ROLES.includes(role));
}

export function isSuperAdminRole(role: UserRole | null | undefined): boolean {
  return role === "super_admin";
}

export function activeMembership(
  memberships: readonly Membership[],
  type: MembershipType,
): Membership | null {
  return (
    memberships.find(
      (membership) => membership.membership_type === type && membership.status === "approved",
    ) ?? null
  );
}

export function membershipFor(
  memberships: readonly Membership[],
  type: MembershipType,
): Membership | null {
  return memberships.find((membership) => membership.membership_type === type) ?? null;
}

export function hasCapability(memberships: readonly Membership[], type: MembershipType): boolean {
  return activeMembership(memberships, type) !== null;
}

export function canCreateListings(
  role: UserRole | null | undefined,
  memberships: readonly Membership[],
  agentProfile: AgentProfile | null,
): boolean {
  if (role === "real_estate_agent") return Boolean(agentProfile);
  return (
    hasCapability(memberships, "landlord") ||
    (hasCapability(memberships, "agent") && Boolean(agentProfile))
  );
}

export function isVerifiedPublisher(memberships: readonly Membership[]): boolean {
  return memberships.some(
    (membership) => membership.status === "approved" && membership.verified_at !== null,
  );
}

export function membershipLabel(type: MembershipType): string {
  return type === "agent" ? "Real estate agent" : "Landlord / property owner";
}

export function roleLabel(role: UserRole): string {
  return role.replace(/_/g, " ").replace(/\b\w/g, (character) => character.toUpperCase());
}
