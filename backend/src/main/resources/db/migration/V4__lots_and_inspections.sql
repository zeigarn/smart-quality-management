create table lot (
  id            uuid primary key default uuidv7(),
  lot_number    text not null,
  product_id    uuid not null references product,
  quantity      integer not null check (quantity > 0),
  produced_on   date not null,
  status        text not null default 'PENDING' check (status in ('PENDING', 'ON_HOLD', 'RELEASED', 'REJECTED')),
  created_by    uuid not null references app_user,
  created_at    timestamptz not null default now(),
  -- The last decision to release or reject.
  decided_by    uuid references app_user,
  decided_at    timestamptz,
  decision_note text,
  version       integer not null default 0,
  unique (id, product_id),
  check ((status in ('RELEASED', 'REJECTED')) = (decided_at is not null)),
  check ((decided_at is null) = (decided_by is null))
);
create unique index lot_number_key on lot (lower(lot_number));
create index lot_created_idx on lot (created_at desc);
create index lot_status_idx on lot (status, created_at desc);

create table inspection (
  id            uuid primary key default uuidv7(),
  lot_id        uuid not null,
  plan_id       uuid not null,
  product_id    uuid not null,
  status        text not null default 'IN_PROGRESS' check (status in ('IN_PROGRESS', 'COMPLETED', 'CANCELLED')),
  result        text check (result in ('ACCEPTED', 'REJECTED')),
  started_by    uuid not null references app_user,
  started_at    timestamptz not null default now(),
  finished_by   uuid references app_user,
  finished_at   timestamptz,
  cancel_reason text,
  version       integer not null default 0,
  unique (id, plan_id),
  unique (id, lot_id),
  -- The product of the lot and the product of the plan are the same one.
  foreign key (lot_id, product_id) references lot (id, product_id),
  foreign key (plan_id, product_id) references inspection_plan (id, product_id),
  check ((status = 'IN_PROGRESS') = (finished_at is null)),
  check ((finished_at is null) = (finished_by is null)),
  check ((status = 'COMPLETED') = (result is not null)),
  check ((status = 'CANCELLED') = (cancel_reason is not null))
);
-- Two people cannot inspect the same lot at the same time without knowing it.
create unique index inspection_one_open_per_lot on inspection (lot_id) where status = 'IN_PROGRESS';
create index inspection_lot_idx on inspection (lot_id, started_at desc);

create table measurement (
  inspection_id     uuid not null,
  plan_id           uuid not null,
  characteristic_id uuid not null,
  sample_no         integer not null check (sample_no > 0),
  numeric_value     numeric(12, 4),
  attribute_ok      boolean,
  conforming        boolean not null,
  recorded_by       uuid not null references app_user,
  recorded_at       timestamptz not null default now(),
  primary key (inspection_id, characteristic_id, sample_no),
  -- What is measured belongs to the plan of this inspection.
  foreign key (inspection_id, plan_id) references inspection (id, plan_id),
  foreign key (characteristic_id, plan_id) references characteristic (id, plan_id),
  check (num_nonnulls(numeric_value, attribute_ok) = 1)
);

create function protect_inspection() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' or old.status <> 'IN_PROGRESS' then
    raise exception 'A finished inspection cannot be changed' using errcode = 'restrict_violation';
  end if;
  return new;
end $$;
create trigger inspection_protected before update or delete on inspection
  for each row execute function protect_inspection();

-- "for share" waits for a completion that is under way in another transaction, and then sees its result.
-- So no measurement can slip in while the result is being computed.
create function protect_measurement() returns trigger language plpgsql as $$
declare
  inspection_status text;
begin
  select status into inspection_status from inspection
    where id = case tg_op when 'INSERT' then new.inspection_id else old.inspection_id end for share;
  if inspection_status <> 'IN_PROGRESS' or (tg_op = 'UPDATE' and new.inspection_id <> old.inspection_id) then
    raise exception 'The measurements of a finished inspection cannot be changed' using errcode = 'restrict_violation';
  end if;
  return case tg_op when 'DELETE' then old else new end;
end $$;
create trigger measurement_protected before insert or update or delete on measurement
  for each row execute function protect_measurement();
