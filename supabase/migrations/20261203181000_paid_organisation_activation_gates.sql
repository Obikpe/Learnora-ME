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
  add column if not exists slot_confirmed_by uuid references public.users(id) on delete restrict;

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
