insert into public.learnora_staff_role_permissions (role_id, permission_id)
select r.id, p.id
from public.learnora_staff_roles r
cross join public.learnora_permissions p
where r.slug = 'super_admin'
  and p.permission_key in ('users.support', 'users.delete')
  and not exists (
    select 1 from public.learnora_staff_role_permissions existing
    where existing.role_id = r.id and existing.permission_id = p.id
  );