-- Real-estate administrators may read every listing, but they may only edit
-- the ones they own, manage or created. A review decision still works because
-- the review RPCs are SECURITY DEFINER and do not use these policies.

-- property_listings ---------------------------------------------------------
drop policy if exists "property_listings_write_admin" on public.property_listings;

create policy "property_listings_insert_admin"
  on public.property_listings for insert
  to authenticated
  with check (public.is_real_estate_admin());

create policy "property_listings_update_admin_own"
  on public.property_listings for update
  to authenticated
  using (
    public.is_real_estate_admin()
    and (
      created_by = auth.uid()
      or owner_id = auth.uid()
      or managed_by = auth.uid()
    )
  )
  with check (
    public.is_real_estate_admin()
    and (
      created_by = auth.uid()
      or owner_id = auth.uid()
      or managed_by = auth.uid()
    )
  );

create policy "property_listings_delete_admin"
  on public.property_listings for delete
  to authenticated
  using (public.is_real_estate_admin());

-- listing_media -------------------------------------------------------------
drop policy if exists "listing_media_write_admin" on public.listing_media;

create policy "listing_media_write_admin_own"
  on public.listing_media for all
  to authenticated
  using (
    public.is_real_estate_admin()
    and exists (
      select 1 from public.property_listings p
      where p.id = listing_id
        and (
          p.created_by = auth.uid()
          or p.owner_id = auth.uid()
          or p.managed_by = auth.uid()
        )
    )
  )
  with check (
    public.is_real_estate_admin()
    and exists (
      select 1 from public.property_listings p
      where p.id = listing_id
        and (
          p.created_by = auth.uid()
          or p.owner_id = auth.uid()
          or p.managed_by = auth.uid()
        )
    )
  );

-- listing_private_details ---------------------------------------------------
drop policy if exists "listing_private_details_write_admin" on public.listing_private_details;

create policy "listing_private_details_select_admin"
  on public.listing_private_details for select
  to authenticated
  using (public.is_real_estate_admin());

create policy "listing_private_details_write_admin_own"
  on public.listing_private_details for all
  to authenticated
  using (
    public.is_real_estate_admin()
    and exists (
      select 1 from public.property_listings p
      where p.id = listing_id
        and (
          p.created_by = auth.uid()
          or p.owner_id = auth.uid()
          or p.managed_by = auth.uid()
        )
    )
  )
  with check (
    public.is_real_estate_admin()
    and exists (
      select 1 from public.property_listings p
      where p.id = listing_id
        and (
          p.created_by = auth.uid()
          or p.owner_id = auth.uid()
          or p.managed_by = auth.uid()
        )
    )
  );

-- listing_slugs -------------------------------------------------------------
drop policy if exists "listing_slugs_write_admin" on public.listing_slugs;

create policy "listing_slugs_select_admin"
  on public.listing_slugs for select
  to authenticated
  using (public.is_real_estate_admin());

create policy "listing_slugs_write_admin_own"
  on public.listing_slugs for all
  to authenticated
  using (
    public.is_real_estate_admin()
    and exists (
      select 1 from public.property_listings p
      where p.id = listing_id
        and (
          p.created_by = auth.uid()
          or p.owner_id = auth.uid()
          or p.managed_by = auth.uid()
        )
    )
  )
  with check (
    public.is_real_estate_admin()
    and exists (
      select 1 from public.property_listings p
      where p.id = listing_id
        and (
          p.created_by = auth.uid()
          or p.owner_id = auth.uid()
          or p.managed_by = auth.uid()
        )
    )
  );

-- public_listing_locations --------------------------------------------------
drop policy if exists "public_listing_locations_write_admin" on public.public_listing_locations;

create policy "public_listing_locations_select_admin"
  on public.public_listing_locations for select
  to authenticated
  using (public.is_real_estate_admin());

create policy "public_listing_locations_write_admin_own"
  on public.public_listing_locations for all
  to authenticated
  using (
    public.is_real_estate_admin()
    and exists (
      select 1 from public.property_listings p
      where p.id = listing_id
        and (
          p.created_by = auth.uid()
          or p.owner_id = auth.uid()
          or p.managed_by = auth.uid()
        )
    )
  )
  with check (
    public.is_real_estate_admin()
    and exists (
      select 1 from public.property_listings p
      where p.id = listing_id
        and (
          p.created_by = auth.uid()
          or p.owner_id = auth.uid()
          or p.managed_by = auth.uid()
        )
    )
  );
