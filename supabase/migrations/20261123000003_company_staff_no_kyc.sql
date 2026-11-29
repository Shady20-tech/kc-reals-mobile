-- KYC is for customers outside KC Technology. Internal staff accounts
-- (real estate agents, staff, admins, department staff and super admins)
-- must not create identity applications.
--
-- The app hides and blocks the KYC surface for those roles. This trigger is
-- the database boundary for a direct PostgREST insert.

create or replace function public.forbid_company_staff_kyc()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  applicant_role public.user_role;
begin
  select role into applicant_role from public.profiles where id = new.user_id;

  -- Block the staff member's own write. A reviewer (service role or a
  -- different signed-in user) may still process an application that already
  -- existed before this rule.
  if applicant_role is not null
     and applicant_role <> 'customer'
     and auth.uid() = new.user_id then
    raise exception 'KYC is only for landlords and agents outside KC Technology.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists forbid_company_staff_kyc on public.real_estate_kyc_applications;

create trigger forbid_company_staff_kyc
before insert or update on public.real_estate_kyc_applications
for each row execute function public.forbid_company_staff_kyc();

revoke all on function public.forbid_company_staff_kyc() from public, anon, authenticated;
