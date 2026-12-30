-- Bind each prospect signature to the immutable contract version shown at signing time.
-- Additive only; historical signatures remain explicitly unbound until separately reconciled.

alter table public.learnora_contracts
  add column if not exists signed_version_id uuid references public.learnora_contract_versions(id) on delete restrict,
  add column if not exists signed_version_number integer,
  add column if not exists signed_version_sha256 text;

alter table public.learnora_contracts
  add constraint learnora_contracts_signed_version_number_nonnegative
  check (signed_version_number is null or signed_version_number > 0);

alter table public.learnora_contracts
  add constraint learnora_contracts_signed_version_sha256_format
  check (signed_version_sha256 is null or signed_version_sha256 ~ '^[0-9a-f]{64}$');

comment on column public.learnora_contracts.signed_version_id
  is 'Exact learnora_contract_versions row acknowledged by the prospect signer.';
comment on column public.learnora_contracts.signed_version_number
  is 'Version number displayed and acknowledged at signature time.';
comment on column public.learnora_contracts.signed_version_sha256
  is 'SHA-256 digest of the exact UTF-8 draft_content acknowledged by the signer.';
