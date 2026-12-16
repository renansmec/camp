-- ==============================================================================
-- SCRIPT SQL: CRIAÇÃO DE TODAS AS TABELAS DO SISTEMA CS TOURNAMENT / X5
-- Compatível com Supabase / PostgreSQL
-- ==============================================================================

-- 1. TABELA DE JOGADORES (PLAYERS)
CREATE TABLE IF NOT EXISTS public.players (
  id TEXT PRIMARY KEY,
  nick TEXT NOT NULL,
  "steamUrl" TEXT,
  "avatarUrl" TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. TABELA DE CAMPEONATOS (CHAMPIONSHIPS)
CREATE TABLE IF NOT EXISTS public.championships (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  "defaultFormat" TEXT DEFAULT 'MD3',
  status TEXT DEFAULT 'ongoing',
  "startDate" TEXT,
  "endDate" TEXT,
  "winnerTeamId" TEXT,
  "bannerUrl" TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. TABELA DE TEMPORADAS / SEASONS (ALIAS COMPATIBILIDADE LEGADA)
CREATE TABLE IF NOT EXISTS public.seasons (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. TABELA DE TIMES (TEAMS)
CREATE TABLE IF NOT EXISTS public.teams (
  id TEXT PRIMARY KEY,
  "championshipId" TEXT,
  name TEXT NOT NULL,
  tag TEXT NOT NULL,
  color TEXT DEFAULT '#3b82f6',
  "logoUrl" TEXT,
  "isGlobal" BOOLEAN DEFAULT FALSE,
  "playerIds" JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. TABELA DE PARTIDAS DO CAMPEONATO (CHAMPIONSHIP_MATCHES)
CREATE TABLE IF NOT EXISTS public.championship_matches (
  id TEXT PRIMARY KEY,
  "championshipId" TEXT NOT NULL,
  stage TEXT DEFAULT 'Fase de Grupos',
  format TEXT DEFAULT 'MD3',
  "team1Id" TEXT NOT NULL,
  "team2Id" TEXT NOT NULL,
  "team1Score" INTEGER DEFAULT 0,
  "team2Score" INTEGER DEFAULT 0,
  "winnerTeamId" TEXT,
  status TEXT DEFAULT 'scheduled',
  date TEXT,
  maps JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. TABELA DE ESTATÍSTICAS DOS JOGADORES (STATS)
CREATE TABLE IF NOT EXISTS public.stats (
  id TEXT PRIMARY KEY,
  "playerId" TEXT NOT NULL,
  "seasonId" TEXT,
  matches INTEGER DEFAULT 0,
  kills INTEGER DEFAULT 0,
  deaths INTEGER DEFAULT 0,
  assists INTEGER DEFAULT 0,
  damage INTEGER DEFAULT 0,
  "hsPercent" INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 7. TABELA DE PARTIDAS LEGADAS / MAPAS INDIVIDUAIS (MATCHES)
CREATE TABLE IF NOT EXISTS public.matches (
  id TEXT PRIMARY KEY,
  "seasonId" TEXT,
  map TEXT,
  "team1Name" TEXT,
  "team2Name" TEXT,
  "team1Score" INTEGER DEFAULT 0,
  "team2Score" INTEGER DEFAULT 0,
  "winningTeam" TEXT,
  date TEXT,
  players JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==============================================================================
-- ÍNDICES PARA ALTA PERFORMANCE NAS CONSULTAS
-- ==============================================================================
CREATE INDEX IF NOT EXISTS idx_teams_champ ON public.teams ("championshipId");
CREATE INDEX IF NOT EXISTS idx_matches_champ ON public.championship_matches ("championshipId");
CREATE INDEX IF NOT EXISTS idx_matches_teams ON public.championship_matches ("team1Id", "team2Id");
CREATE INDEX IF NOT EXISTS idx_stats_player ON public.stats ("playerId");
CREATE INDEX IF NOT EXISTS idx_stats_season ON public.stats ("seasonId");

-- ==============================================================================
-- POLÍTICAS DE ACESSO RLS (ROW LEVEL SECURITY)
-- Habilita leitura e escrita para chaves anônimas (Anon Key)
-- ==============================================================================
ALTER TABLE public.players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.championships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seasons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.championship_matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;

-- Permite acesso total para anon em cada tabela
DROP POLICY IF EXISTS "Public access players" ON public.players;
CREATE POLICY "Public access players" ON public.players FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public access championships" ON public.championships;
CREATE POLICY "Public access championships" ON public.championships FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public access seasons" ON public.seasons;
CREATE POLICY "Public access seasons" ON public.seasons FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public access teams" ON public.teams;
CREATE POLICY "Public access teams" ON public.teams FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public access championship_matches" ON public.championship_matches;
CREATE POLICY "Public access championship_matches" ON public.championship_matches FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public access stats" ON public.stats;
CREATE POLICY "Public access stats" ON public.stats FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public access matches" ON public.matches;
CREATE POLICY "Public access matches" ON public.matches FOR ALL USING (true) WITH CHECK (true);
