-- BriefReady Supabase Schema (Auth + Projects + Client Forms + Notifications)
-- Run this in your Supabase Dashboard -> SQL Editor.

create extension if not exists pgcrypto;

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  client_name text not null default '',
  categories jsonb not null default '[]'::jsonb,
  sources jsonb not null default '[]'::jsonb,
  brief jsonb not null default '[]'::jsonb,
  brief_edits jsonb not null default '{}'::jsonb,
  checklist jsonb not null default '[]'::jsonb,
  checked_items jsonb not null default '{}'::jsonb,
  questions jsonb not null default '[]'::jsonb,
  question_edits jsonb not null default '{}'::jsonb,
  workflows jsonb not null default '[]'::jsonb,
  rejected_quotes jsonb not null default '[]'::jsonb,
  warnings jsonb not null default '[]'::jsonb,
  updated_fields jsonb not null default '[]'::jsonb,
  update_history jsonb not null default '[]'::jsonb,
  meta jsonb,
  partial boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_projects_user_updated
  on public.projects(user_id, updated_at desc);

create table if not exists public.project_forms (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  share_token text not null unique,
  title text not null,
  intro text not null default '',
  questions jsonb not null default '[]'::jsonb,
  is_active boolean not null default true,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Safe migration for existing databases created before expires_at was added:
alter table public.project_forms add column if not exists expires_at timestamptz;

create unique index if not exists idx_project_forms_project
  on public.project_forms(project_id);

create index if not exists idx_project_forms_token
  on public.project_forms(share_token);

create table if not exists public.form_submissions (
  id uuid primary key default gen_random_uuid(),
  form_id uuid not null references public.project_forms(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  client_name text not null default '',
  client_note text not null default '',
  answers jsonb not null default '[]'::jsonb,
  applied_fields jsonb not null default '[]'::jsonb,
  submitted_at timestamptz not null default now()
);

create index if not exists idx_form_submissions_project_time
  on public.form_submissions(project_id, submitted_at desc);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid references public.projects(id) on delete cascade,
  submission_id uuid references public.form_submissions(id) on delete set null,
  type text not null default 'form_submission',
  title text not null,
  message text not null,
  updated_fields jsonb not null default '[]'::jsonb,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_user_unread
  on public.notifications(user_id, is_read, created_at desc);

-- Row Level Security
alter table public.projects enable row level security;
alter table public.project_forms enable row level security;
alter table public.form_submissions enable row level security;
alter table public.notifications enable row level security;

drop policy if exists "Users manage own projects" on public.projects;
create policy "Users manage own projects"
  on public.projects
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users manage own project forms" on public.project_forms;
create policy "Users manage own project forms"
  on public.project_forms
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users read own project submissions" on public.form_submissions;
create policy "Users read own project submissions"
  on public.form_submissions
  for select
  using (
    exists (
      select 1 from public.projects p
      where p.id = form_submissions.project_id
      and p.user_id = auth.uid()
    )
  );

drop policy if exists "Users manage own notifications" on public.notifications;
create policy "Users manage own notifications"
  on public.notifications
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Table grants (required alongside RLS policies on newer Supabase projects)
grant usage on schema public to anon, authenticated, service_role;

grant all on table public.projects to service_role;
grant all on table public.project_forms to service_role;
grant all on table public.form_submissions to service_role;
grant all on table public.notifications to service_role;

grant select, insert, update, delete on table public.projects to authenticated;
grant select, insert, update, delete on table public.project_forms to authenticated;
grant select on table public.form_submissions to authenticated;
grant select, insert, update, delete on table public.notifications to authenticated;
