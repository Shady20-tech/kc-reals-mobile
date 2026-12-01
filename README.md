# KC Reals — mobile client

Expo / React Native client for the KC Technology real estate marketplace. It uses the
same Supabase project, RLS policies and storage buckets as `kctechc-website`, so a
listing, KYC application or enquiry created here is the same record the website sees.

The app is a client, not a second backend. Every privileged decision (publishing a
listing, approving KYC, granting the verified badge) is made by a database function or
an Edge Function that re-checks the caller's role with the service role. A hidden button
is never the control.

## What is implemented

- **Auth** — email/password sign-in, sign-up with account type and residency, password
  recovery (link and six-digit code), Google/Facebook OAuth, session restoration and
  refresh. Sign-up never grants a role or a capability; `handle_new_user` owns that.
- **Explore** — featured published listings, category shortcuts, saved count, capability
  summary and an honest empty state when the marketplace has no inventory.
- **Search** — keyword, region → division → subdivision, listing type, property kind,
  currency-scoped price range, bedrooms, bathrooms, verified-publisher filter, sorting
  and pagination. The filters are a URL-shaped state; results come from the
  `search_property_listings` RPC, never from filtering a downloaded array.
- **Listing detail** — gallery, price, location, highlights, amenities, facts, map,
  publisher badge, save control, share, agent contact and an enquiry/viewing form.
- **Saved property** — per-account favourites with optimistic invalidation.
- **Landlord and agent workspace** — create, edit, submit, withdraw and restore listings;
  multi-image upload; private coordinates/owner contact; KYC status and agent profile.
- **KYC** — capability choice, identity fields, private document upload (ID front/back,
  proof of address, face video), declaration, draft and submit states.
- **Team console** — listing submissions, KYC queue, publisher verification and customer
  enquiries. Listing review and authoring are `real_estate_admin`/`super_admin`; KYC
  review and publisher verification are `super_admin` only, matching the website.
- **Account** — profile editing, avatar upload, memberships, support/legal links and sign
  out.

## Requirements

- Node.js 20.19 or newer
- Expo Go for a quick device preview, or a development build for native modules
- A Supabase project (the website's project is the intended target)
- Supabase CLI for applying migrations and deploying Edge Functions

## Setup

```bash
npm install
cp .env.example .env
# fill EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY
npm start
```

Only the anon/publishable key belongs in the app. **Never put a service-role key in an
`EXPO_PUBLIC_*` variable** — Expo inlines those values into the client bundle.

### Environment

| Variable                                           | Purpose                                                             |
| -------------------------------------------------- | ------------------------------------------------------------------- |
| `EXPO_PUBLIC_SUPABASE_URL`                         | Same project URL as the website                                     |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY`                    | Anon/publishable key                                                |
| `EXPO_PUBLIC_AUTH_OAUTH_PROVIDERS`                 | `google,facebook` to show social sign-in                            |
| `EXPO_PUBLIC_MAP_STYLE_URL`                        | MapLibre/MapLibre-compatible style; defaults to OpenFreeMap Liberty |
| `EXPO_PUBLIC_ENABLE_VERIFIED_DIRECT_PUBLISH`       | Only `true` after `publish-verified-listing` is deployed            |
| `EXPO_PUBLIC_SUPPORT_EMAIL`                        | Support address shown in Account                                    |
| `EXPO_PUBLIC_PRIVACY_URL`, `EXPO_PUBLIC_TERMS_URL` | Legal links                                                         |

Server-only Edge Function secrets:

- `VERIFIED_AUTO_REVIEWER_ID` — UUID of the super-admin/reviewer recorded when a verified
  publisher self-publishes. Required only for `publish-verified-listing`; the function
  refuses to run unless that profile is a super administrator.
- `RESEND_API_KEY` and `EMAIL_FROM` — optional enquiry email notification. Without them
  the enquiry is still stored and appears in the team console; the function reports
  `unconfigured` in its log rather than pretending to send.
- `INQUIRY_NOTIFY_TO` — optional comma-separated recipient list. Defaults to
  `kcrealestate@kctechc.com`.

### OAuth and email links

The app scheme is `kcreals`, and both flows return to `kcreals://auth/callback`.

1. In Supabase **Authentication → URL Configuration**, add `kcreals://auth/callback` to
   the redirect allow-list.
2. Enable Google and/or Facebook under **Authentication → Providers**. Use the native
   client IDs/secret for the provider and the Supabase callback URL shown there.
3. Email confirmation and recovery links use the same redirect. The callback route
   exchanges the `code` for a session; recovery links continue to the reset-password
   screen.
4. If you prefer the six-digit recovery-code flow, edit the Recovery email template to
   include `{{ .Token }}`. Both flows are supported.

Expo Go cannot always open a custom scheme; use a development build or a simulator for
OAuth and email-link testing.

## Backend deployment

Apply the additive migration and deploy the functions:

```bash
supabase link --project-ref <project-ref>
supabase db push
supabase functions deploy submit-inquiry
supabase functions deploy create-upload-url
supabase functions deploy remove-avatar
supabase functions deploy team-queue
supabase functions deploy team-review-listing
supabase functions deploy team-review-kyc
supabase functions deploy team-document-url
supabase functions deploy team-set-verification
supabase functions deploy team-save-listing
supabase functions deploy ensure-agent-profile
supabase functions deploy publish-verified-listing
supabase secrets set VERIFIED_AUTO_REVIEWER_ID=<reviewer-uuid>
# optional enquiry email
supabase secrets set RESEND_API_KEY=<key> EMAIL_FROM="KC Reals <kcrealestate@kctechc.com>"
```

`submit-inquiry` is public (`verify_jwt = false`) because a visitor can enquire before
signing in. Every other function requires a JWT; each one also re-reads the caller's
profile role and refuses a caller who is not allowed.

### What the migration adds

`supabase/migrations/20261123000001_kyc_company_and_agent_agency.sql` adds two nullable
columns the mobile UI needs:

- `real_estate_kyc_applications.company_name`
- `agent_profiles.agency_name`

Both have length checks and comments. They are additive, so the website is unaffected.
No function is created, so the website's function-EXECUTE allow-list is unchanged.

The website repository is the canonical migration source for this database. When a change
has to apply to both clients, add it there, dated after every existing file in both
repositories, and keep the policy or trigger the single boundary — `kctechc-website`
carries `2026120100000{1,2,3}` for exactly that reason (restored administrator listing
policies, KYC evidence before approval, and an audit row for every review decision).

### Buckets

The functions write to buckets the website already declares:

| Bucket           | Visibility | Used for                          |
| ---------------- | ---------- | --------------------------------- |
| `property-media` | public     | Listing photographs               |
| `kyc-documents`  | private    | Identity documents and face video |
| `avatars`        | public     | Profile pictures                  |

If a bucket is missing, `create-upload-url` returns a failure and the form shows an
error. Do not create a second set of buckets for the app.

## Security model

- **Role vs capability.** `profiles.role` is authorization. A
  `real_estate_memberships` row is a capability. Signing up as a landlord or agent does
  not grant either; a super-admin KYC approval writes the capability.
- **RLS is the boundary.** Listing, favourite, KYC and profile writes use the
  cookie/session client. The Edge Functions use the service role only where a decision
  cannot be expressed as a row policy, and each re-checks the role itself.
- **KYC documents are private.** They are read only through a five-minute signed URL
  minted by `team-document-url`, which also records `document_viewed`.
- **The verified badge is not a title guarantee.** The copy in the listing detail and
  search filters says KC Technology reviewed the publisher's identity and that this is
  not a government guarantee of land title.
- **No payment is taken in the app.** This client is for property discovery and
  enquiries. Store checkout remains on the website.
- **No service-role key in the client.** The only Supabase key in the bundle is the anon
  key, protected by RLS.

## Verification

```bash
npm run typecheck
npm run lint
npm run format:check
npm run check:functions
npx expo export --platform android
npx expo export --platform ios
```

`tsconfig.json` excludes `supabase/functions` and ESLint ignores it, so `typecheck` and
`lint` say nothing about the Edge Functions. `check:functions` is their gate: it runs
`deno check` against the generated `Database` type, so a query naming a column the schema
does not have fails here instead of returning 42703 at request time. That is how
`submit-inquiry` came to select a `property_listings.department_id` that has never
existed, and it is why `_shared/supabase.ts` types both clients with `Database`.

The two exports exercise Metro and catch a missing native module or an import that only
fails at bundle time. They do not replace testing on a device.

## Known limitations

- **Push notifications are not implemented.** No notification package is installed, no
  device token is registered and no function sends a push. The website's email
  notifications remain the notification path.
- **No offline cache.** React Query keeps responses for the session; nothing is persisted
  to disk. A cold start with no network shows the error/empty state rather than stale
  data.
- **Maps need a network connection and a style provider.** The map is a convenience; the
  list below it is the complete, accessible path to every listing.
- **KYC face video is selected from the library, not recorded in-app.** This keeps the
  first release simple and avoids a second camera permission flow. A reviewer still sees
  a real video and the consent checkbox records that the applicant agreed.
- **The team console is a review surface, not a full CMS.** It covers submissions, KYC,
  publisher verification and enquiries. Product, insight and Work Done authoring remain
  on the website.
- **Apple sign-in is not offered.** Only Google and Facebook are exposed because those
  are the providers configured for the website. Apple requires an Apple Developer
  account and a separate provider setup; adding it is a config change plus an icon, not
  a code change.

## Project layout

```
app/
  (auth)/                 sign-in, sign-up, recovery
  (tabs)/                 explore, search, saved, my listings, team, account
  listing/[id]/           detail and edit
  listing/new.tsx         create
  agent/                  KYC onboarding and public agent profile
  team/                   KYC detail and listing review
src/
  components/ui.tsx       shared primitives
  features/auth/          session, roles, auth shell
  features/listings/      search, CRUD, cards, map, form
  features/{favorites,inquiries,agent,account,team,uploads}/
  lib/                    env, theme, types, format, validation, Supabase
supabase/
  functions/              Edge Functions
  migrations/             additive mobile migration
```
