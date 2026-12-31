-- The numbers people use. A cancelled transaction can leave a gap.
create sequence corrective_action_number;
create sequence nonconformity_number;

create table corrective_action (
  id                uuid primary key default uuidv7(),
  number            bigint not null unique default nextval('corrective_action_number'),
  title             text not null,
  status            text not null default 'ANALYSIS'
                    check (status in ('ANALYSIS', 'IN_PROGRESS', 'VERIFICATION', 'CLOSED')),
  root_cause        text,
  owner_id          uuid not null references app_user,
  opened_by         uuid not null references app_user,
  opened_at         timestamptz not null default now(),
  verified_by       uuid references app_user,
  verified_at       timestamptz,
  verification_note text,
  version           integer not null default 0,
  check (status = 'ANALYSIS' or root_cause is not null),
  check ((status = 'CLOSED') = (verified_at is not null)),
  check ((verified_at is null) = (verified_by is null)),
  -- Nobody verifies their own work.
  check (verified_by <> owner_id)
);

create table action_task (
  id                   uuid primary key default uuidv7(),
  corrective_action_id uuid not null references corrective_action,
  description          text not null,
  assignee_id          uuid not null references app_user,
  due_on               date not null,
  completed_by         uuid references app_user,
  completed_at         timestamptz,
  completion_note      text,
  check ((completed_at is null) = (completed_by is null))
);
create index action_task_action_idx on action_task (corrective_action_id);
create index action_task_open_idx on action_task (assignee_id, due_on) where completed_at is null;

create table nonconformity (
  id                   uuid primary key default uuidv7(),
  number               bigint not null unique default nextval('nonconformity_number'),
  lot_id               uuid not null references lot,
  inspection_id        uuid,
  defect_type_id       uuid not null references defect_type,
  corrective_action_id uuid references corrective_action,
  severity             text not null check (severity in ('MINOR', 'MAJOR', 'CRITICAL')),
  quantity_affected    integer not null check (quantity_affected > 0),
  description          text not null,
  status               text not null default 'OPEN'
                       check (status in ('OPEN', 'AWAITING_APPROVAL', 'IN_PROGRESS', 'CLOSED', 'CANCELLED')),
  disposition          text check (disposition in ('REWORK', 'SCRAP', 'RETURN', 'USE_AS_IS')),
  disposition_reason   text,
  decided_by           uuid references app_user,
  decided_at           timestamptz,
  approved_by          uuid references app_user,
  approved_at          timestamptz,
  reported_by          uuid not null references app_user,
  reported_at          timestamptz not null default now(),
  closed_by            uuid references app_user,
  closed_at            timestamptz,
  closing_note         text,
  version              integer not null default 0,
  -- An inspection leads to one nonconformity at most, and to one of the same lot.
  unique (inspection_id),
  foreign key (inspection_id, lot_id) references inspection (id, lot_id),
  check (case when status in ('AWAITING_APPROVAL', 'IN_PROGRESS', 'CLOSED') then disposition is not null
              else disposition is null end),
  check (status <> 'AWAITING_APPROVAL' or disposition = 'USE_AS_IS'),
  check ((disposition is null) = (decided_by is null)),
  check ((disposition is null) = (disposition_reason is null)),
  check ((decided_at is null) = (decided_by is null)),
  check ((approved_at is null) = (approved_by is null)),
  -- Using defective parts as they are takes a second person.
  check (not (disposition = 'USE_AS_IS' and status in ('IN_PROGRESS', 'CLOSED')) or approved_by is not null),
  check (approved_by <> decided_by),
  check ((status in ('CLOSED', 'CANCELLED')) = (closed_at is not null)),
  check ((closed_at is null) = (closed_by is null)),
  check ((closed_at is null) = (closing_note is null)),
  -- The finding of an inspection is a fact. Only a report by hand can be a mistake.
  check (status <> 'CANCELLED' or inspection_id is null)
);
create index nonconformity_lot_idx on nonconformity (lot_id);
create index nonconformity_action_idx on nonconformity (corrective_action_id);
create index nonconformity_reported_idx on nonconformity (reported_at desc);

-- After the end only the link to a corrective action may still change.
create function protect_nonconformity() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' or (old.status in ('CLOSED', 'CANCELLED')
     and to_jsonb(new) - 'corrective_action_id' - 'version' <> to_jsonb(old) - 'corrective_action_id' - 'version') then
    raise exception 'A closed nonconformity cannot be changed' using errcode = 'restrict_violation';
  end if;
  return new;
end $$;
create trigger nonconformity_protected before update or delete on nonconformity
  for each row execute function protect_nonconformity();

create function protect_corrective_action() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' or old.status = 'CLOSED' then
    raise exception 'A closed corrective action cannot be changed' using errcode = 'restrict_violation';
  end if;
  return new;
end $$;
create trigger corrective_action_protected before update or delete on corrective_action
  for each row execute function protect_corrective_action();

create function protect_action_task() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' or old.completed_at is not null then
    raise exception 'A completed task cannot be changed' using errcode = 'restrict_violation';
  end if;
  return new;
end $$;
create trigger action_task_protected before update or delete on action_task
  for each row execute function protect_action_task();
