-- Paid organisation activation gates.
-- Payment is recorded only after an authorised Learnora administrator verifies it
-- against an external provider/bank record. No payment provider is assumed here.

alter table public.learnora_contracts
  add column if not exists payment_provider text,
  add column if not exists payment_reference text,
  add column if not exists payment_evidence_reference text,
  add column if not exists payment_amount numeric(14,2),
  add column if not exists payment_currency text,
  add column if not exists payment_verification_note text,
  add column if not exists payment_verified_at timestamptz,
  add column if not exists payment_verified_by uuid references public.users(id) on delete restrict,
  add column if not exists slot_reference text,
  add column if not exists slot_confirmation_note text,
  add column if not exists slot_confirmed_at timestamptz,
  add column if not exists slot_confirmed_by uuid references public.users(id) on delete restrict,
  add column if not exists activated_by uuid references public.users(id) on delete restrict;

alter table public.learnora_contracts
  add constraint learnora_contracts_payment_amount_positive
  check (payment_amount is null or payment_amount > 0);

alter table public.learnora_contracts
  add constraint learnora_contracts_payment_currency_format
  check (payment_currency is null or payment_currency ~ '^[A-Z]{3}$');

comment on column public.learnora_contracts.payment_verified_at
  is 'Set only after an authorised Learnora platform administrator independently verifies the payment evidence.';
comment on column public.learnora_contracts.slot_confirmed_at
  is 'Explicit Learnora staff confirmation that contracted capacity and entitlements have been reviewed and a service slot is reserved.';

-- Prevent the same external payment reference from being applied to multiple contracts.
create unique index if not exists learnora_contracts_payment_reference_unique
  on public.learnora_contracts(payment_provider, payment_reference)
  where payment_provider is not null and payment_reference is not null;

-- Enforce paid, version-bound activation even if a future API path bypasses the
-- current FastAPI activation guard.
create or replace function public.learnora_require_paid_contract_activation()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $body$
declare
  v_new_activation boolean := false;
begin
  if tg_op = 'INSERT' then
    v_new_activation := true;
  elsif tg_op = 'UPDATE' then
    v_new_activation := old.status is distinct from 'active';
  end if;

  if new.status = 'active' and v_new_activation then
    if new.approved_at is null then
      raise exception 'A contract must be internally approved before activation'
        using errcode = '23514';
    end if;
    if new.signed_version_id is null
       or new.signed_version_sha256 is null
       or new.signed_version_sha256 !~ '^[0-9a-f]{64}$' then
      raise exception 'A version-bound contract signature is required before activation'
        using errcode = '23514';
    end if;
    if new.payment_verified_at is null or new.payment_verified_by is null
       or new.payment_reference is null or new.payment_evidence_reference is null then
      raise exception 'Verified organisation payment is required before activation'
        using errcode = '23514';
    end if;
    if new.slot_confirmed_at is null or new.slot_confirmed_by is null
       or new.slot_reference is null then
      raise exception 'An explicitly confirmed service slot is required before activation'
        using errcode = '23514';
    end if;
  end if;
  return new;
end;
$body$;drop trigger if exists learnora_paid_contract_activation_guard on public.learnora_contracts;
create trigger learnora_paid_contract_activation_guard
before insert or update of status on public.learnora_contracts
for each row execute function public.learnora_require_paid_contract_activation();

revoke all on function public.learnora_require_paid_contract_activation() from public, anon, authenticated;

-- Write the audit evidence in the same database transaction as the payment/slot
-- state change so an audit failure also rolls back the gate update.
create or replace function public.learnora_audit_paid_contract_gate_changes()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if old.status is distinct from 'active' and new.status = 'active' then
    insert into public.learnora_audit_events (
      actor_user_id, action, resource_type, resource_id, organisation_id,
      success, metadata
    ) values (
      new.activated_by,
      'organisation_contract_activated',
      'contract',
      new.id::text,
      new.organisation_id,
      true,
      jsonb_build_object(
        'signed_version_id', new.signed_version_id,
        'signed_version_number', new.signed_version_number,
        'payment_verified_at', new.payment_verified_at,
        'slot_confirmed_at', new.slot_confirmed_at
      )
    );
  end if;

  if old.payment_verified_at is null and new.payment_verified_at is not null then
    insert into public.learnora_audit_events (
      actor_user_id, action, resource_type, resource_id, organisation_id,
      success, metadata
    ) values (
      new.payment_verified_by,
      'organisation_payment_verified',
      'contract',
      new.id::text,
      new.organisation_id,
      true,
      jsonb_build_object(
        'provider', new.payment_provider,
        'reference', new.payment_reference,
        'amount', new.payment_amount,
        'currency', new.payment_currency,
        'evidence_reference', new.payment_evidence_reference
      )
    );
  end if;

  if old.slot_confirmed_at is null and new.slot_confirmed_at is not null then
    insert into public.learnora_audit_events (
      actor_user_id, action, resource_type, resource_id, organisation_id,
      success, metadata
    ) values (
      new.slot_confirmed_by,
      'organisation_slot_confirmed',
      'contract',
      new.id::text,
      new.organisation_id,
      true,
      jsonb_build_object(
        'slot_reference', new.slot_reference,
        'capacity_reviewed', true,
        'entitlements_reviewed', true
      )
    );
  end if;
  return new;
end;
$$;

revoke all on function public.learnora_audit_paid_contract_gate_changes() from public, anon, authenticated;

drop trigger if exists learnora_audit_paid_contract_gate_changes on public.learnora_contracts;
create trigger learnora_audit_paid_contract_gate_changes
after update of status, payment_verified_at, slot_confirmed_at on public.learnora_contracts
for each row execute function public.learnora_audit_paid_contract_gate_changes();
