-- Upload intents stay pending in private quarantine until a malware scan succeeds.
alter table public.practice_submission_uploads
  alter column sha256 drop not null;

alter table public.practice_submission_uploads
  drop constraint if exists practice_submission_uploads_scan_status_check;

alter table public.practice_submission_uploads
  add constraint practice_submission_uploads_scan_status_check
  check (scan_status in ('pending', 'clean', 'infected', 'rejected'));

alter table public.practice_submission_uploads
  add constraint practice_submission_uploads_clean_requires_hash
  check (scan_status <> 'clean' or sha256 is not null);
