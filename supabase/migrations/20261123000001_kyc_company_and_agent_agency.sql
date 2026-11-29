-- The mobile client lets an agent applicant name their agency at application
-- time, and the public agent profile carries that agency name. The website's
-- KYC form has no company field, so both columns are additive and nullable.

alter table public.real_estate_kyc_applications
  add column if not exists company_name text;

alter table public.agent_profiles
  add column if not exists agency_name text;

alter table public.real_estate_kyc_applications
  drop constraint if exists real_estate_kyc_applications_company_name_length;
alter table public.real_estate_kyc_applications
  add constraint real_estate_kyc_applications_company_name_length
  check (company_name is null or char_length(btrim(company_name)) between 1 and 160);

alter table public.agent_profiles
  drop constraint if exists agent_profiles_agency_name_length;
alter table public.agent_profiles
  add constraint agent_profiles_agency_name_length
  check (agency_name is null or char_length(btrim(agency_name)) between 1 and 160);

comment on column public.real_estate_kyc_applications.company_name is
  'Agency or company stated by an agent applicant. Null for a landlord applicant.';
comment on column public.agent_profiles.agency_name is
  'Public agency name for an agent profile. Null for an independent agent.';
