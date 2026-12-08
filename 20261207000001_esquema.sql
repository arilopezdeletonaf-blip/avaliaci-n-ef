-- =====================================================================
-- Avaliación EF · esquema a partir do modelo entidade-correspondencia
-- Cada táboa leva o nome da entidade ou relación do diagrama.
-- Engadidos ao modelo (marcados con «ENGADIDO»): user_id para o login,
-- curso en REXISTRA, porcentaxes por defecto en AVALIACIÓN e CODIGOS_CLASE.
-- =====================================================================

-- ---------- Tipos ----------
create type public.mellor_resultado as enum ('Maior', 'Menor');
create type public.tipo_proba       as enum ('Física', 'Escrita');
create type public.marca_conta      as enum ('Mellor intento', 'Media');
create type public.sexo             as enum ('F', 'M');
create type public.valor_xesto      as enum ('up', 'down');          -- 👍 / 👎
create type public.valor_tres       as enum ('ok', 'blank', 'x');    -- ✓ / ☐ / ✗
create type public.funcion_profe    as enum ('Titular', 'Apoio');
create type public.tipo_nota        as enum ('Física', 'Escrita', 'Diaria', 'Trimestre');

-- ---------- Entidades ----------
create table public.tipo_resultado (
  medida            text primary key,
  unidade           text not null,
  mellor_resultado  public.mellor_resultado not null
);

-- MÍDESE EN (1:n) -> medida
create table public.probas (
  nome_proba           text primary key,
  tipo                 public.tipo_proba not null,
  intentos_permitidos  int  not null default 1 check (intentos_permitidos > 0),
  marca_que_conta      public.marca_conta not null default 'Mellor intento',
  medida               text not null references public.tipo_resultado (medida) on update cascade
);

-- PUNTÚASE CON (1:n, entidade débil de PROBAS)
create table public.baremo (
  nome_proba       text not null references public.probas (nome_proba) on update cascade on delete cascade,
  idade            int  not null check (idade between 3 and 25),
  sexo             public.sexo not null,
  nota             int  not null check (nota between 0 and 10),
  marca_necesaria  numeric not null,
  primary key (nome_proba, idade, sexo, nota)
);

create table public.profesores (
  dni             text primary key,
  nome            text not null,
  correo          text not null unique,
  data_nacemento  date,
  telefono        text,
  user_id         uuid unique references auth.users (id) on delete set null   -- ENGADIDO
);

create table public.alumnos (
  expediente      text primary key,            -- «DNI / Nº de expediente»
  nome_apelidos   text not null,
  data_nacemento  date not null,
  correo          text,
  telefono        text,
  enderezo        text,
  sexo            public.sexo not null,
  user_id         uuid unique references auth.users (id) on delete set null   -- ENGADIDO
);

create table public.clases_diarias (
  data_hora  timestamptz not null,
  grupo      text not null,
  obxectivo  text,
  lugar      text,
  primary key (data_hora, grupo)
);

create table public.trimestres (
  curso_academico  text not null,             -- p. ex. «2026-27»
  numero           int  not null check (numero between 1 and 3),
  data_inicio      date not null,
  data_fin         date not null,
  primary key (curso_academico, numero),
  check (data_fin > data_inicio)
);

create table public.avaliacions (
  curso_academico          text not null,
  curso                    text not null,     -- p. ex. «2º ESO»
  data_avaliacion_final    date,
  -- ENGADIDO: porcentaxes que se usan se o alumno non ten unhas propias en AVALÍANSE
  pct_fisicas_defecto      numeric not null default 40 check (pct_fisicas_defecto  between 0 and 100),
  pct_escritas_defecto     numeric not null default 20 check (pct_escritas_defecto between 0 and 100),
  pct_diaria_defecto       numeric not null default 40 check (pct_diaria_defecto   between 0 and 100),
  primary key (curso_academico, curso),
  check (pct_fisicas_defecto + pct_escritas_defecto + pct_diaria_defecto = 100)
);

-- ---------- Relacións ----------
-- REXISTRA (profesor n:m alumno)
create table public.rexistra (
  curso_academico  text not null,
  dni_profe        text not null references public.profesores (dni) on update cascade on delete cascade,
  expediente       text not null references public.alumnos (expediente) on update cascade on delete cascade,
  grupo            text not null,
  curso            text not null,             -- ENGADIDO (p. ex. «2º ESO»)
  primary key (curso_academico, dni_profe, expediente)
);
create index on public.rexistra (expediente);
create index on public.rexistra (dni_profe, grupo);

-- IMPARTE (profesor n:m clases diarias)
create table public.imparte (
  dni_profe  text not null references public.profesores (dni) on update cascade on delete cascade,
  data_hora  timestamptz not null,
  grupo      text not null,
  funcion    public.funcion_profe not null default 'Titular',
  primary key (dni_profe, data_hora, grupo),
  foreign key (data_hora, grupo) references public.clases_diarias (data_hora, grupo) on update cascade on delete cascade
);

-- ASISTEN A (alumno n:m clases diarias). Se o alumno falta, non hai fila.
create table public.asisten_a (
  expediente                text not null references public.alumnos (expediente) on update cascade on delete cascade,
  data_hora                 timestamptz not null,
  grupo                     text not null,
  puntualidade              public.valor_xesto not null default 'up',
  roupa_hixiene             public.valor_tres  not null default 'ok',
  participacion_esforzo     public.valor_tres  not null default 'ok',
  companeirismo_xogo_limpo  public.valor_xesto not null default 'up',
  coidado_material          public.valor_xesto not null default 'up',
  respecto                  public.valor_xesto not null default 'up',
  atencion_explicacions     public.valor_tres  not null default 'ok',
  primary key (expediente, data_hora, grupo),
  foreign key (data_hora, grupo) references public.clases_diarias (data_hora, grupo) on update cascade on delete cascade
);
create index on public.asisten_a (data_hora, grupo);

-- REALIZAN (alumno n:m probas). Un intento por fila.
create table public.realizan (
  expediente   text not null references public.alumnos (expediente) on update cascade on delete cascade,
  nome_proba   text not null references public.probas (nome_proba) on update cascade on delete cascade,
  data         date not null,
  n_intento    int  not null check (n_intento > 0),
  marca        numeric not null,
  primary key (expediente, nome_proba, data, n_intento)
);
create index on public.realizan (nome_proba, data);

-- AVALÍANSE (alumno n:m trimestre): porcentaxes propias (adaptacións)
create table public.avalianse (
  expediente        text not null references public.alumnos (expediente) on update cascade on delete cascade,
  curso_academico   text not null,
  numero            int  not null,
  pct_fisicas       numeric not null check (pct_fisicas  between 0 and 100),
  pct_escritas      numeric not null check (pct_escritas between 0 and 100),
  pct_diaria        numeric not null check (pct_diaria   between 0 and 100),
  primary key (expediente, curso_academico, numero),
  foreign key (curso_academico, numero) references public.trimestres (curso_academico, numero) on update cascade on delete cascade,
  check (pct_fisicas + pct_escritas + pct_diaria = 100)
);

-- PERTENCEN A (probas n:m avaliación), co trimestre e o peso
create table public.pertencen_a (
  nome_proba       text not null references public.probas (nome_proba) on update cascade on delete cascade,
  curso_academico  text not null,
  curso            text not null,
  trimestre        int  not null,
  peso_probas      numeric not null default 1 check (peso_probas > 0),
  primary key (nome_proba, curso_academico, curso, trimestre),
  foreign key (curso_academico, curso) references public.avaliacions (curso_academico, curso) on update cascade on delete cascade,
  foreign key (curso_academico, trimestre) references public.trimestres (curso_academico, numero) on update cascade on delete cascade
);

-- CONTÉN (avaliación n:m trimestre) co peso de cada trimestre
create table public.conten (
  curso_academico  text not null,
  curso            text not null,
  numero           int  not null,
  peso_trimestre   numeric not null check (peso_trimestre >= 0),
  primary key (curso_academico, curso, numero),
  foreign key (curso_academico, curso) references public.avaliacions (curso_academico, curso) on update cascade on delete cascade,
  foreign key (curso_academico, numero) references public.trimestres (curso_academico, numero) on update cascade on delete cascade
);

-- NOTAS (OBTÉN + FINALIZA EN): só a nota oficial ao pechar o trimestre
create table public.notas (
  expediente       text not null references public.alumnos (expediente) on update cascade on delete cascade,
  curso_academico  text not null,
  numero           int  not null,
  tipo_nota        public.tipo_nota not null,
  nota             numeric(4,2) not null check (nota between 0 and 10),
  data_peche       timestamptz not null default now(),
  primary key (expediente, curso_academico, numero, tipo_nota),
  foreign key (curso_academico, numero) references public.trimestres (curso_academico, numero) on update cascade on delete cascade
);

-- ENGADIDO: códigos para que o alumnado se una a un grupo
create table public.codigos_clase (
  codigo           text primary key default upper(substr(md5(gen_random_uuid()::text), 1, 6)),
  dni_profe        text not null references public.profesores (dni) on update cascade on delete cascade,
  curso_academico  text not null,
  curso            text not null,
  grupo            text not null,
  activo           boolean not null default true,
  creado           timestamptz not null default now(),
  unique (dni_profe, curso_academico, grupo)
);

-- =====================================================================
-- Funcións auxiliares para a seguridade (RLS)
-- =====================================================================
create function public.meu_dni() returns text
language sql stable security definer set search_path = '' as $$
  select dni from public.profesores where user_id = auth.uid()
$$;

create function public.meu_expediente() returns text
language sql stable security definer set search_path = '' as $$
  select expediente from public.alumnos where user_id = auth.uid()
$$;

create function public.es_meu_alumno(p_expediente text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.rexistra r
    join public.profesores p on p.dni = r.dni_profe
    where p.user_id = auth.uid() and r.expediente = p_expediente)
$$;

create function public.meus_grupos() returns setof text
language sql stable security definer set search_path = '' as $$
  select r.grupo from public.rexistra r join public.profesores p on p.dni = r.dni_profe where p.user_id = auth.uid()
  union
  select c.grupo from public.codigos_clase c join public.profesores p on p.dni = c.dni_profe where p.user_id = auth.uid()
  union
  select r.grupo from public.rexistra r join public.alumnos a on a.expediente = r.expediente where a.user_id = auth.uid()
$$;

-- =====================================================================
-- RLS
-- =====================================================================
alter table public.tipo_resultado enable row level security;
alter table public.probas         enable row level security;
alter table public.baremo         enable row level security;
alter table public.profesores     enable row level security;
alter table public.alumnos        enable row level security;
alter table public.clases_diarias enable row level security;
alter table public.trimestres     enable row level security;
alter table public.avaliacions    enable row level security;
alter table public.rexistra       enable row level security;
alter table public.imparte        enable row level security;
alter table public.asisten_a      enable row level security;
alter table public.realizan       enable row level security;
alter table public.avalianse      enable row level security;
alter table public.pertencen_a    enable row level security;
alter table public.conten         enable row level security;
alter table public.notas          enable row level security;
alter table public.codigos_clase  enable row level security;

-- Catálogos: todos len, só o profesorado escribe
do $$
declare t text;
begin
  foreach t in array array['tipo_resultado','probas','baremo','trimestres','avaliacions','pertencen_a','conten'] loop
    execute format('create policy "ler %1$s" on public.%1$I for select to authenticated using (true)', t);
    execute format('create policy "profe insire %1$s" on public.%1$I for insert to authenticated with check ((select public.meu_dni()) is not null)', t);
    execute format('create policy "profe modifica %1$s" on public.%1$I for update to authenticated using ((select public.meu_dni()) is not null)', t);
    execute format('create policy "profe borra %1$s" on public.%1$I for delete to authenticated using ((select public.meu_dni()) is not null)', t);
  end loop;
end $$;

-- PROFESORES
create policy "ver profesores" on public.profesores for select to authenticated
  using (user_id = (select auth.uid())
         or (select public.meu_dni()) is not null
         or dni in (select r.dni_profe from public.rexistra r where r.expediente = (select public.meu_expediente())));
create policy "rexistrarse como profe" on public.profesores for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.meu_expediente()) is null);
create policy "modificar o meu perfil" on public.profesores for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ALUMNOS
create policy "ver alumnos" on public.alumnos for select to authenticated
  using (user_id = (select auth.uid()) or public.es_meu_alumno(expediente));
create policy "profe crea alumnos" on public.alumnos for insert to authenticated
  with check ((select public.meu_dni()) is not null);
create policy "profe modifica alumnos" on public.alumnos for update to authenticated
  using (public.es_meu_alumno(expediente));
create policy "profe borra alumnos" on public.alumnos for delete to authenticated
  using (public.es_meu_alumno(expediente));

-- REXISTRA
create policy "ver rexistra" on public.rexistra for select to authenticated
  using (dni_profe = (select public.meu_dni()) or expediente = (select public.meu_expediente()));
create policy "profe xestiona rexistra" on public.rexistra for all to authenticated
  using (dni_profe = (select public.meu_dni())) with check (dni_profe = (select public.meu_dni()));

-- CODIGOS_CLASE
create policy "profe xestiona códigos" on public.codigos_clase for all to authenticated
  using (dni_profe = (select public.meu_dni())) with check (dni_profe = (select public.meu_dni()));

-- CLASES_DIARIAS e IMPARTE
create policy "ver clases" on public.clases_diarias for select to authenticated
  using (grupo in (select public.meus_grupos()));
create policy "profe crea clases" on public.clases_diarias for insert to authenticated
  with check ((select public.meu_dni()) is not null and grupo in (select public.meus_grupos()));
create policy "profe modifica clases" on public.clases_diarias for update to authenticated
  using ((select public.meu_dni()) is not null and grupo in (select public.meus_grupos()));
create policy "profe borra clases" on public.clases_diarias for delete to authenticated
  using ((select public.meu_dni()) is not null and grupo in (select public.meus_grupos()));

create policy "ver imparte" on public.imparte for select to authenticated
  using (grupo in (select public.meus_grupos()));
create policy "profe xestiona imparte" on public.imparte for all to authenticated
  using ((select public.meu_dni()) is not null and grupo in (select public.meus_grupos()))
  with check ((select public.meu_dni()) is not null and grupo in (select public.meus_grupos()));

-- Datos de cada alumno: o profe dos seus alumnos escribe, o alumno só le os seus
do $$
declare t text;
begin
  foreach t in array array['asisten_a','realizan','avalianse','notas'] loop
    execute format('create policy "alumno le %1$s" on public.%1$I for select to authenticated using (expediente = (select public.meu_expediente()))', t);
    execute format('create policy "profe xestiona %1$s" on public.%1$I for all to authenticated using (public.es_meu_alumno(expediente)) with check (public.es_meu_alumno(expediente))', t);
  end loop;
end $$;

-- =====================================================================
-- Unirse a un grupo co código de clase (alumnado)
-- =====================================================================
create function public.unirse_clase(
  p_codigo text, p_expediente text, p_nome text, p_data_nacemento date, p_sexo public.sexo, p_correo text default null
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  c public.codigos_clase;
  a public.alumnos;
  v_exp text;
begin
  if auth.uid() is null then raise exception 'Tes que iniciar sesión'; end if;
  if exists (select 1 from public.profesores where user_id = auth.uid()) then
    raise exception 'Esta conta é de profesorado';
  end if;

  select * into c from public.codigos_clase where codigo = upper(trim(p_codigo)) and activo;
  if not found then raise exception 'O código de clase non é válido'; end if;

  select expediente into v_exp from public.alumnos where user_id = auth.uid();
  if v_exp is null then
    select * into a from public.alumnos where expediente = trim(p_expediente);
    if found then
      if a.user_id is not null then raise exception 'Ese expediente xa ten unha conta'; end if;
      if a.data_nacemento <> p_data_nacemento then raise exception 'Os datos non coinciden co expediente'; end if;
      update public.alumnos set user_id = auth.uid(), correo = coalesce(p_correo, correo) where expediente = a.expediente;
    else
      insert into public.alumnos (expediente, nome_apelidos, data_nacemento, sexo, correo, user_id)
      values (trim(p_expediente), trim(p_nome), p_data_nacemento, p_sexo, p_correo, auth.uid());
    end if;
    v_exp := trim(p_expediente);
  end if;

  insert into public.rexistra (curso_academico, dni_profe, expediente, grupo, curso)
  values (c.curso_academico, c.dni_profe, v_exp, c.grupo, c.curso)
  on conflict do nothing;

  return c.grupo;
end $$;

revoke execute on function public.unirse_clase from public, anon;
grant execute on function public.unirse_clase to authenticated;

-- =====================================================================
-- Cálculo de notas (vistas: non se garda nada calculado)
-- =====================================================================
create function public.puntos(v text) returns numeric
language sql immutable set search_path = '' as $$
  select case v when 'up' then 1 when 'ok' then 1 when 'blank' then 0.5 else 0 end::numeric
$$;

-- Nota de cada clase (sobre 10) e trimestre ao que pertence
create view public.v_nota_dia with (security_invoker = true) as
select a.expediente, a.data_hora, a.grupo, t.curso_academico, t.numero as trimestre,
  round((public.puntos(a.puntualidade::text) + public.puntos(a.roupa_hixiene::text)
       + public.puntos(a.participacion_esforzo::text) + public.puntos(a.companeirismo_xogo_limpo::text)
       + public.puntos(a.coidado_material::text) + public.puntos(a.respecto::text)
       + public.puntos(a.atencion_explicacions::text)) / 7 * 10, 2) as nota_dia
from public.asisten_a a
left join public.trimestres t
  on (a.data_hora at time zone 'Europe/Madrid')::date between t.data_inicio and t.data_fin;

-- Media da avaliación diaria por trimestre
create view public.v_nota_diaria with (security_invoker = true) as
select expediente, curso_academico, trimestre, round(avg(nota_dia), 2) as nota_diaria, count(*)::int as n_clases
from public.v_nota_dia
where curso_academico is not null
group by expediente, curso_academico, trimestre;

-- Marca que conta de cada proba por trimestre
create view public.v_marca_conta with (security_invoker = true) as
select r.expediente, r.nome_proba, t.curso_academico, t.numero as trimestre, max(r.data) as data,
  case when p.marca_que_conta = 'Media' then round(avg(r.marca), 3)
       when tr.mellor_resultado = 'Maior' then max(r.marca)
       else min(r.marca) end as marca,
  count(*)::int as n_intentos
from public.realizan r
join public.probas p on p.nome_proba = r.nome_proba
join public.tipo_resultado tr on tr.medida = p.medida
join public.trimestres t on r.data between t.data_inicio and t.data_fin
group by r.expediente, r.nome_proba, t.curso_academico, t.numero, p.marca_que_conta, tr.mellor_resultado;

-- Nota de cada proba co baremo (idade na data da proba e sexo)
create view public.v_nota_proba with (security_invoker = true) as
with m as (
  select mc.*, al.sexo, extract(year from age(mc.data, al.data_nacemento))::int as idade,
         p.tipo, tr.mellor_resultado
  from public.v_marca_conta mc
  join public.alumnos al on al.expediente = mc.expediente
  join public.probas p on p.nome_proba = mc.nome_proba
  join public.tipo_resultado tr on tr.medida = p.medida
)
select m.expediente, m.nome_proba, m.tipo, m.curso_academico, m.trimestre, m.data, m.marca, m.idade, m.sexo,
  case
    when not exists (select 1 from public.baremo b where b.nome_proba = m.nome_proba)
      then least(10, greatest(0, m.marca))
    when not exists (select 1 from public.baremo b where b.nome_proba = m.nome_proba and b.idade = m.idade and b.sexo = m.sexo)
      then null    -- falta o baremo desa idade e sexo
    else coalesce((
      select max(b.nota) from public.baremo b
      where b.nome_proba = m.nome_proba and b.idade = m.idade and b.sexo = m.sexo
        and case when m.mellor_resultado = 'Maior' then m.marca >= b.marca_necesaria
                 else m.marca <= b.marca_necesaria end), 0)
  end as nota
from m;

-- Curso de cada alumno en cada curso académico (vén de REXISTRA)
create view public.v_curso_alumno with (security_invoker = true) as
select distinct expediente, curso_academico, curso, grupo from public.rexistra;

-- Media ponderada (PERTENCEN A) das probas físicas e escritas
create view public.v_media_tipo with (security_invoker = true) as
select np.expediente, np.curso_academico, np.trimestre, np.tipo,
  round(sum(np.nota * pa.peso_probas) / sum(pa.peso_probas), 2) as media,
  sum(pa.peso_probas) as suma_pesos
from public.v_nota_proba np
join (select distinct expediente, curso_academico, curso from public.v_curso_alumno) ca
  on ca.expediente = np.expediente and ca.curso_academico = np.curso_academico
join public.pertencen_a pa
  on pa.nome_proba = np.nome_proba and pa.curso_academico = np.curso_academico
 and pa.curso = ca.curso and pa.trimestre = np.trimestre
where np.nota is not null
group by np.expediente, np.curso_academico, np.trimestre, np.tipo;

-- Nota do trimestre (AVALÍANSE ou porcentaxes por defecto de AVALIACIÓN).
-- Se aínda falta algunha parte, repártese entre as que hai (completa = false).
create view public.v_nota_trimestre with (security_invoker = true) as
with base as (
  select ca.expediente, ca.curso_academico, ca.curso, t.numero as trimestre,
    f.media as fisica, e.media as escrita, d.nota_diaria as diaria, d.n_clases,
    coalesce(av.pct_fisicas,  ev.pct_fisicas_defecto,  40) as pct_fisicas,
    coalesce(av.pct_escritas, ev.pct_escritas_defecto, 20) as pct_escritas,
    coalesce(av.pct_diaria,   ev.pct_diaria_defecto,   40) as pct_diaria,
    av.expediente is not null as adaptada
  from (select distinct expediente, curso_academico, curso from public.v_curso_alumno) ca
  join public.trimestres t on t.curso_academico = ca.curso_academico
  left join public.avaliacions ev on ev.curso_academico = ca.curso_academico and ev.curso = ca.curso
  left join public.avalianse av on av.expediente = ca.expediente and av.curso_academico = ca.curso_academico and av.numero = t.numero
  left join public.v_media_tipo f on f.expediente = ca.expediente and f.curso_academico = ca.curso_academico and f.trimestre = t.numero and f.tipo = 'Física'
  left join public.v_media_tipo e on e.expediente = ca.expediente and e.curso_academico = ca.curso_academico and e.trimestre = t.numero and e.tipo = 'Escrita'
  left join public.v_nota_diaria d on d.expediente = ca.expediente and d.curso_academico = ca.curso_academico and d.trimestre = t.numero
)
select base.*,
  round(
    (coalesce(fisica * pct_fisicas, 0) + coalesce(escrita * pct_escritas, 0) + coalesce(diaria * pct_diaria, 0))
    / nullif((case when fisica  is not null then pct_fisicas  else 0 end)
           + (case when escrita is not null then pct_escritas else 0 end)
           + (case when diaria  is not null then pct_diaria   else 0 end), 0), 2) as nota_trimestre,
  (fisica is not null and escrita is not null and diaria is not null) as completa
from base;

-- Nota final ponderada cos pesos de CONTÉN
create view public.v_nota_final with (security_invoker = true) as
select nt.expediente, nt.curso_academico, nt.curso,
  round(sum(nt.nota_trimestre * c.peso_trimestre) / nullif(sum(c.peso_trimestre), 0), 2) as nota_final,
  count(*)::int as trimestres_con_nota
from public.v_nota_trimestre nt
join public.conten c on c.curso_academico = nt.curso_academico and c.curso = nt.curso and c.numero = nt.trimestre
where nt.nota_trimestre is not null
group by nt.expediente, nt.curso_academico, nt.curso;

-- =====================================================================
-- Pechar un trimestre: garda as notas oficiais en NOTAS
-- =====================================================================
create function public.pechar_trimestre(p_curso_academico text, p_numero int, p_grupo text default null)
returns int
language plpgsql security invoker set search_path = '' as $$
declare n int;
begin
  if public.meu_dni() is null then raise exception 'Só o profesorado pode pechar trimestres'; end if;
  insert into public.notas (expediente, curso_academico, numero, tipo_nota, nota)
  select v.expediente, v.curso_academico, v.trimestre, x.tipo, x.nota
  from public.v_nota_trimestre v
  cross join lateral (values
    ('Física'::public.tipo_nota, v.fisica),
    ('Escrita'::public.tipo_nota, v.escrita),
    ('Diaria'::public.tipo_nota, v.diaria),
    ('Trimestre'::public.tipo_nota, v.nota_trimestre)) as x(tipo, nota)
  where v.curso_academico = p_curso_academico and v.trimestre = p_numero and x.nota is not null
    and public.es_meu_alumno(v.expediente)
    and (p_grupo is null or exists (select 1 from public.rexistra r
          where r.expediente = v.expediente and r.curso_academico = v.curso_academico and r.grupo = p_grupo))
  on conflict (expediente, curso_academico, numero, tipo_nota)
  do update set nota = excluded.nota, data_peche = now();
  get diagnostics n = row_count;
  return n;
end $$;

revoke execute on function public.pechar_trimestre from public, anon;
grant execute on function public.pechar_trimestre to authenticated;
