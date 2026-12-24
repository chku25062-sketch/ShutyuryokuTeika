-- ============================================================
-- 集中力低下観察アプリ (ShutyuryokuTeika) Supabase スキーマ定義
-- 適用方法: Supabase Dashboard > SQL Editor に貼り付けて実行（冪等）
-- ============================================================

-- 1. ログインユーザー用プロフィールテーブル
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 30),
  user_category text not null check (
    user_category in (
      'university_student',
      'graduate_student',
      'high_school_student',
      'working_adult',
      'other'
    )
  ),
  age_group text,
  anonymous_stats_opt_in boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.profiles add column if not exists age_group text;

alter table public.profiles enable row level security;

drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- 2. ログインユーザー用 個人測定セッション履歴テーブル
create table if not exists public.test_sessions (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null,
  total_score smallint not null check (total_score between 0 and 100),
  sub_scores jsonb not null,
  context_tag text not null default 'normal',
  subjective_energy smallint check (subjective_energy is null or subjective_energy between 1 and 5),
  user_category text,
  age_group text,
  feedback_type text not null check (feedback_type in ('high', 'medium', 'low')),
  test_mode text not null default 'comprehensive' check (test_mode in ('quick', 'comprehensive', 'study')),
  test_version text not null default '2.0',
  duration_sec integer check (duration_sec is null or duration_sec >= 0),
  metrics jsonb
);

alter table public.test_sessions add column if not exists age_group text;
alter table public.test_sessions add column if not exists subjective_energy smallint check (subjective_energy is null or subjective_energy between 1 and 5);
alter table public.test_sessions drop constraint if exists test_sessions_test_mode_check;
alter table public.test_sessions add constraint test_sessions_test_mode_check check (test_mode in ('quick', 'comprehensive', 'study'));

create index if not exists idx_test_sessions_user_created
  on public.test_sessions (user_id, created_at desc);

alter table public.test_sessions enable row level security;

drop policy if exists "Users can view own test sessions" on public.test_sessions;
create policy "Users can view own test sessions"
  on public.test_sessions for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own test sessions" on public.test_sessions;
create policy "Users can insert own test sessions"
  on public.test_sessions for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own test sessions" on public.test_sessions;
create policy "Users can delete own test sessions"
  on public.test_sessions for delete
  using (auth.uid() = user_id);

-- 3. 未ログイン含む 匿名統計母数収集テーブル（個人特定カラムなし）
create table if not exists public.anonymous_stats (
  session_id uuid primary key,
  anonymous_client_id uuid not null,
  measured_at timestamptz not null,
  hour_of_day smallint not null check (hour_of_day between 0 and 23),
  day_of_week smallint not null check (day_of_week between 0 and 6),
  total_score smallint not null check (total_score between 0 and 100),
  sub_scores jsonb not null,
  user_category text,
  age_group text,
  context_tag text not null default 'normal',
  subjective_energy smallint check (subjective_energy is null or subjective_energy between 1 and 5),
  test_mode text not null check (test_mode in ('quick', 'comprehensive', 'study')),
  test_version text not null,
  duration_sec integer check (duration_sec is null or duration_sec between 0 and 3600),
  stability_level text check (stability_level is null or stability_level in ('stable', 'moderate', 'unstable')),
  received_at timestamptz not null default now()
);

alter table public.anonymous_stats add column if not exists age_group text;
alter table public.anonymous_stats add column if not exists subjective_energy smallint check (subjective_energy is null or subjective_energy between 1 and 5);
alter table public.anonymous_stats drop constraint if exists anonymous_stats_test_mode_check;
alter table public.anonymous_stats add constraint anonymous_stats_test_mode_check check (test_mode in ('quick', 'comprehensive', 'study'));

create index if not exists idx_anonymous_stats_energy
  on public.anonymous_stats (test_version, subjective_energy);

create index if not exists idx_anonymous_stats_version_hour
  on public.anonymous_stats (test_version, hour_of_day);

create index if not exists idx_anonymous_stats_category
  on public.anonymous_stats (test_version, user_category);

create index if not exists idx_anonymous_stats_age_group
  on public.anonymous_stats (test_version, age_group);

alter table public.anonymous_stats enable row level security;

-- 匿名・認証ユーザーはINSERTのみ許可（個別レコードの直接SELECTは不可としてプライバシー保護）
drop policy if exists "Allow anonymous telemetry insert" on public.anonymous_stats;
create policy "Allow anonymous telemetry insert"
  on public.anonymous_stats for insert
  to anon, authenticated
  with check (total_score between 0 and 100 and hour_of_day between 0 and 23);

-- 4. 「みんなの傾向」集計専用RPC関数（個別レコードを露出せず集計結果のみ安全に返却）
create or replace function public.get_community_stats(
  target_version text default '2.0',
  target_mode text default 'comprehensive'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  result jsonb;
begin
  with filtered as (
    select *
    from public.anonymous_stats
    where test_version = target_version
      and (target_mode = 'all' or test_mode = target_mode)
  ),
  overall as (
    select
      count(*)::int as total_samples,
      round(avg(total_score))::int as average_score
    from filtered
  ),
  hour_agg as (
    select
      hour_of_day,
      count(*)::int as cnt,
      round(avg(total_score))::int as avg_score
    from filtered
    group by 1
  ),
  day_hour_agg as (
    select
      (day_of_week::text || '_' || hour_of_day::text) as dh_key,
      count(*)::int as cnt,
      round(avg(total_score))::int as avg_score
    from filtered
    group by 1
  ),
  day_agg as (
    select
      day_of_week,
      count(*)::int as cnt,
      round(avg(total_score))::int as avg_score
    from filtered
    group by 1
  ),
  cat_agg as (
    select
      user_category,
      count(*)::int as cnt,
      round(avg(total_score))::int as avg_score
    from filtered
    where user_category is not null
    group by 1
  ),
  age_agg as (
    select
      age_group,
      count(*)::int as cnt,
      round(avg(total_score))::int as avg_score
    from filtered
    where age_group is not null and age_group <> 'prefer_not_to_say'
    group by 1
  ),
  energy_agg as (
    select
      subjective_energy,
      count(*)::int as cnt,
      round(avg(total_score))::int as avg_score
    from filtered
    where subjective_energy between 1 and 5
    group by 1
  )
  select jsonb_build_object(
    'totalSamples', coalesce((select total_samples from overall), 0),
    'averageScore', (select average_score from overall),
    'byHour', coalesce((
      select jsonb_object_agg(hour_of_day::text, jsonb_build_object('count', cnt, 'averageScore', avg_score))
      from hour_agg
    ), '{}'::jsonb),
    'byDayHour', coalesce((
      select jsonb_object_agg(dh_key, jsonb_build_object('count', cnt, 'averageScore', avg_score))
      from day_hour_agg
    ), '{}'::jsonb),
    'byDayOfWeek', coalesce((
      select jsonb_object_agg(day_of_week::text, jsonb_build_object('count', cnt, 'averageScore', avg_score))
      from day_agg
    ), '{}'::jsonb),
    'byCategory', coalesce((
      select jsonb_object_agg(user_category, jsonb_build_object('count', cnt, 'averageScore', avg_score))
      from cat_agg
    ), '{}'::jsonb),
    'byAgeGroup', coalesce((
      select jsonb_object_agg(age_group, jsonb_build_object('count', cnt, 'averageScore', avg_score))
      from age_agg
    ), '{}'::jsonb),
    'byEnergy', coalesce((
      select jsonb_object_agg(subjective_energy::text, jsonb_build_object('count', cnt, 'averageScore', avg_score))
      from energy_agg
    ), '{}'::jsonb)
  ) into result;

  return result;
end;
$$;

grant execute on function public.get_community_stats(text, text) to anon, authenticated;
