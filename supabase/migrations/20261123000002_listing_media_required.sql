-- A listing cannot enter review or go live without at least one photograph.
-- The app and the Edge Functions check this too, but this trigger is the
-- database boundary for a direct PostgREST write.

create or replace function public.enforce_listing_has_media()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status in ('pending_review', 'published')
     and not exists (
       select 1 from public.listing_media where listing_id = new.id
     ) then
    raise exception 'A listing needs at least one photograph before it can be submitted for review or published.'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists enforce_listing_has_media on public.property_listings;

create trigger enforce_listing_has_media
before insert or update of status on public.property_listings
for each row execute function public.enforce_listing_has_media();

revoke all on function public.enforce_listing_has_media() from public, anon, authenticated;
