create table app_user (
  id            uuid primary key default uuidv7(),
  email         text not null,
  full_name     text not null,
  password_hash text not null,
  role          text not null check (role in ('OPERATOR', 'ENGINEER', 'MANAGER', 'ADMIN')),
  active        boolean not null default true,
  must_change_password boolean not null default true,
  created_at    timestamptz not null default now(),
  version       integer not null default 0
);

-- The same address in another case is the same person.
create unique index app_user_email_key on app_user (lower(email));
