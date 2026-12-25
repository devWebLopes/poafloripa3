create extension if not exists pgcrypto;

-- 1. Tabela principal de imóveis (somente venda)
create table if not exists public.imoveis (
  id           uuid primary key default gen_random_uuid(),
  codigo       text not null unique,
  titulo       text not null,
  slug         text not null unique,
  finalidade   text not null default 'venda' check (finalidade = 'venda'),
  tipo         text not null check (
                 tipo in (
                   'Sobrado', 'Cobertura', 'Apartamento', 'Condomínio',
                   'Casa', 'Terreno', 'Sala Comercial', 'Loja'
                 )
               ),
  cidade       text not null check (cidade in ('Porto Alegre', 'Florianópolis')),
  uf           text not null default 'RS' check (uf in ('RS', 'SC')),
  bairro       text not null,
  preco        numeric(14, 2) not null check (preco >= 0),
  condominio   text,
  iptu         text,
  area         numeric(10, 2) not null check (area >= 0),
  area_total   numeric(10, 2) check (area_total >= 0),
  dormitorios  smallint not null default 0 check (dormitorios >= 0),
  suites       smallint not null default 0 check (suites >= 0),
  banheiros    smallint not null default 0 check (banheiros >= 0),
  vagas        smallint not null default 0 check (vagas >= 0),
  descricao    text not null default '',
  diferenciais text[] not null default '{}',
  imagens      jsonb not null default '[]'::jsonb, -- [{"url":"...","path":"...","caption":"..."}]; índice 0 = capa
  status       text not null default 'disponivel' check (
                 status in ('disponivel', 'reservado', 'vendido', 'oculto')
               ),
  destaque     boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- 2. Índices
create index if not exists idx_imoveis_public_list
  on public.imoveis (status, destaque desc, created_at desc)
  where status <> 'oculto';

create index if not exists idx_imoveis_cidade_tipo
  on public.imoveis (cidade, tipo)
  where status <> 'oculto';

-- 3. Trigger de updated_at
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_imoveis_updated_at on public.imoveis;
create trigger trg_imoveis_updated_at
before update on public.imoveis
for each row execute function public.set_updated_at();

-- 4. RLS da tabela public.imoveis
alter table public.imoveis enable row level security;

drop policy if exists "Leitura publica de imoveis visiveis" on public.imoveis;
create policy "Leitura publica de imoveis visiveis"
on public.imoveis for select to anon
using (status <> 'oculto');

drop policy if exists "Admin le todos os imoveis" on public.imoveis;
create policy "Admin le todos os imoveis"
on public.imoveis for select to authenticated
using (true);

drop policy if exists "Admin insere imoveis" on public.imoveis;
create policy "Admin insere imoveis"
on public.imoveis for insert to authenticated
with check (true);

drop policy if exists "Admin atualiza imoveis" on public.imoveis;
create policy "Admin atualiza imoveis"
on public.imoveis for update to authenticated
using (true) with check (true);

drop policy if exists "Admin exclui imoveis" on public.imoveis;
create policy "Admin exclui imoveis"
on public.imoveis for delete to authenticated
using (true);

-- 5. Bucket público imoveis-fotos (limite 5 MB por arquivo)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'imoveis-fotos',
  'imoveis-fotos',
  true,
  5242880,
  array['image/webp', 'image/jpeg', 'image/png']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- 6. Policies de Storage
drop policy if exists "Leitura publica imoveis-fotos" on storage.objects;
create policy "Leitura publica imoveis-fotos"
on storage.objects for select to public
using (bucket_id = 'imoveis-fotos');

drop policy if exists "Admin envia imoveis-fotos" on storage.objects;
create policy "Admin envia imoveis-fotos"
on storage.objects for insert to authenticated
with check (bucket_id = 'imoveis-fotos');

drop policy if exists "Admin atualiza imoveis-fotos" on storage.objects;
create policy "Admin atualiza imoveis-fotos"
on storage.objects for update to authenticated
using (bucket_id = 'imoveis-fotos');

drop policy if exists "Admin exclui imoveis-fotos" on storage.objects;
create policy "Admin exclui imoveis-fotos"
on storage.objects for delete to authenticated
using (bucket_id = 'imoveis-fotos');

-- ---------------------------------------------------------------------------
-- 7. Tabela de leads (NEWSLETTER e MODAL-ATENDIMENTO)
--    Captura qualificada do site público. `anon` apenas insere; apenas o admin
--    autenticado lê/atualiza/exclui (leads de terceiros nunca são públicos).
-- ---------------------------------------------------------------------------
create table if not exists public.leads (
  id            uuid primary key default gen_random_uuid(),
  tipo          text not null check (tipo in ('newsletter', 'contato')),
  nome          text not null check (char_length(trim(nome)) between 2 and 120),
  email         text check (
                  (tipo = 'newsletter' and email is not null
                    and char_length(trim(email)) between 5 and 254
                    and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$')
                  or (tipo = 'contato')
                ),
  telefone      text not null check (char_length(trim(telefone)) between 8 and 20),
  assunto       text check (assunto is null or char_length(trim(assunto)) between 2 and 300),
  imovel_codigo text,
  origem        text not null default 'site' check (
                  origem in (
                    'newsletter', 'consultoria', 'imovel-modal',
                    'rodape-cadastre', 'rodape-encomende', 'rodape-contato', 'site'
                  )
                ),
  status        text not null default 'novo' check (
                  status in ('novo', 'em_andamento', 'convertido', 'descartado')
                ),
  observacoes   text not null default '' check (char_length(observacoes) <= 2000),
  consentimento boolean not null default false,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

-- 8. Índices de leads
create index if not exists idx_leads_admin_list
  on public.leads (status, criado_em desc);

create index if not exists idx_leads_tipo
  on public.leads (tipo, criado_em desc);

create index if not exists idx_leads_email
  on public.leads (email) where email is not null;

-- 9. Trigger de atualizado_em dos leads
create or replace function public.set_leads_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.atualizado_em = now();
  return new;
end;
$$;

drop trigger if exists trg_leads_updated_at on public.leads;
create trigger trg_leads_updated_at
before update on public.leads
for each row execute function public.set_leads_updated_at();

-- 10. RLS da tabela public.leads
alter table public.leads enable row level security;

drop policy if exists "Anonimo envia lead" on public.leads;
create policy "Anonimo envia lead"
on public.leads for insert to anon
with check (true);

drop policy if exists "Admin le leads" on public.leads;
create policy "Admin le leads"
on public.leads for select to authenticated
using (true);

drop policy if exists "Admin atualiza leads" on public.leads;
create policy "Admin atualiza leads"
on public.leads for update to authenticated
using (true) with check (true);

drop policy if exists "Admin exclui leads" on public.leads;
create policy "Admin exclui leads"
on public.leads for delete to authenticated
using (true);
