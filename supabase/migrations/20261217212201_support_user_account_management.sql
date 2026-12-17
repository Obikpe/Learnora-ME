insert into public.learnora_permissions (permission_key, name, description, category)
values
  ('users.support', 'Customer support', 'Send account verification and password reset emails to learners.', 'users'),
  ('users.delete', 'Initiate account deletion', 'Initiate a learner-requested account deletion with email confirmation and recovery period.', 'users')
on conflict (permission_key) do update
set name = excluded.name, description = excluded.description, category = excluded.category;

insert into public.learnora_staff_role_permissions (role_id, permission_id)
select r.id, p.id
from public.learnora_staff_roles r
cross join public.learnora_permissions p
where r.slug = 'support'
  and p.permission_key in ('users.view', 'users.support', 'users.delete')
  and not exists (
    select 1 from public.learnora_staff_role_permissions existing
    where existing.role_id = r.id and existing.permission_id = p.id
  );
