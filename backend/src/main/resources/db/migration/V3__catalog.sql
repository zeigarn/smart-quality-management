-- Nothing here is ever deleted, because old records refer to it. "active = false" takes it out of use.
create table product (
  id      uuid primary key default uuidv7(),
  code    text not null,
  name    text not null,
  active  boolean not null default true,
  version integer not null default 0
);
create unique index product_code_key on product (lower(code));

create table defect_type (
  id      uuid primary key default uuidv7(),
  code    text not null,
  name    text not null,
  active  boolean not null default true,
  version integer not null default 0
);
create unique index defect_type_code_key on defect_type (lower(code));

create table inspection_plan (
  id          uuid primary key default uuidv7(),
  product_id  uuid not null references product,
  revision    integer not null check (revision > 0),
  status      text not null default 'DRAFT' check (status in ('DRAFT', 'RELEASED', 'RETIRED')),
  created_by  uuid not null references app_user,
  created_at  timestamptz not null default now(),
  released_by uuid references app_user,
  released_at timestamptz,
  version     integer not null default 0,
  unique (product_id, revision),
  unique (id, product_id),
  check ((status = 'DRAFT') = (released_at is null)),
  check ((released_at is null) = (released_by is null))
);
-- At most one plan of a product is in use, and at most one is being prepared.
create unique index inspection_plan_one_released on inspection_plan (product_id) where status = 'RELEASED';
create unique index inspection_plan_one_draft on inspection_plan (product_id) where status = 'DRAFT';

create table characteristic (
  id          uuid primary key default uuidv7(),
  plan_id     uuid not null references inspection_plan,
  position    integer not null check (position > 0),
  name        text not null,
  kind        text not null check (kind in ('NUMERIC', 'ATTRIBUTE')),
  unit        text,
  lower_limit numeric(12, 4),
  upper_limit numeric(12, 4),
  sample_size integer not null check (sample_size between 1 and 200),
  unique (plan_id, position),
  unique (id, plan_id),
  check (lower_limit <= upper_limit),
  check (case kind
           when 'NUMERIC' then unit is not null and (lower_limit is not null or upper_limit is not null)
           else unit is null and lower_limit is null and upper_limit is null
         end)
);

-- A released plan never changes, so an old result can always be read against the limits of its time.
create function protect_plan() returns trigger language plpgsql as $$
begin
  if old.status = 'DRAFT' and tg_op = 'UPDATE' then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.status = 'RELEASED' and new.status = 'RETIRED'
     and (new.id, new.product_id, new.revision, new.released_at, new.released_by)
       = (old.id, old.product_id, old.revision, old.released_at, old.released_by) then
    return new;
  end if;
  raise exception 'A released inspection plan cannot be changed' using errcode = 'restrict_violation';
end $$;
create trigger inspection_plan_protected before update or delete on inspection_plan
  for each row execute function protect_plan();

-- "for share" waits for a release that is under way in another transaction, and then sees its result.
create function protect_characteristic() returns trigger language plpgsql as $$
declare
  plan_status text;
begin
  select status into plan_status from inspection_plan
    where id = case tg_op when 'INSERT' then new.plan_id else old.plan_id end for share;
  if plan_status <> 'DRAFT' or (tg_op = 'UPDATE' and new.plan_id <> old.plan_id) then
    raise exception 'The characteristics of a released plan cannot be changed' using errcode = 'restrict_violation';
  end if;
  return case tg_op when 'DELETE' then old else new end;
end $$;
create trigger characteristic_protected before insert or update or delete on characteristic
  for each row execute function protect_characteristic();
