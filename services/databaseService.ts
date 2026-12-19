import { Player, Championship, Season, ChampionshipTeam, ChampionshipMatch, PlayerStats, MatchRecord, CustomTrophy, PlayerTransfer } from '../types';

// ==================================================================================
// CONFIGURAÇÃO SUPABASE / BANCO DE DADOS NA NUVEM
// ==================================================================================
const HARDCODED_SUPABASE_URL = "https://yoorrnosvrfrcgicrqem.supabase.co"; 
const HARDCODED_SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inlvb3Jybm9zdnJmcmNnaWNycWVtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTE1Nzg5NDMsImV4cCI6MjEwNzE1NDk0M30.wmQTr1YcFz6Pjl-dp8vXBQwU7uVzwVKscEp3bsOSZQ4";
// ==================================================================================

const getEnvVar = (key: string): string => {
  try {
    // @ts-ignore
    if (typeof import.meta !== 'undefined' && import.meta.env) {
      // @ts-ignore
      return import.meta.env[`VITE_${key}`] || import.meta.env[key] || '';
    }
  } catch (e) {}

  try {
    if (typeof process !== 'undefined' && process.env) {
      return process.env[key] || 
             process.env[`VITE_${key}`] || 
             process.env[`REACT_APP_${key}`] || 
             process.env[`NEXT_PUBLIC_${key}`] || '';
    }
  } catch (e) {}

  return '';
};

const getKeys = () => {
  const localUrl = localStorage.getItem('supabase_url');
  const localKey = localStorage.getItem('supabase_anon_key');
  if (localUrl && localKey) {
    return { url: localUrl.trim(), anonKey: localKey.trim() };
  }

  if (HARDCODED_SUPABASE_URL && HARDCODED_SUPABASE_ANON_KEY) {
    return { url: HARDCODED_SUPABASE_URL.trim(), anonKey: HARDCODED_SUPABASE_ANON_KEY.trim() };
  }

  const envUrl = getEnvVar('SUPABASE_URL');
  const envKey = getEnvVar('SUPABASE_ANON_KEY');
  if (envUrl && envKey) {
    return { url: envUrl.trim(), anonKey: envKey.trim() };
  }

  return { url: '', anonKey: '' };
};

// Normaliza array de objetos para que todos os objetos tenham exatamente as mesmas chaves (evitando erro PGRST102 do PostgREST)
function normalizePayloadForSupabase(body: any): any {
  if (!body) return body;
  if (!Array.isArray(body)) {
    if (typeof body === 'object') {
      const cleanObj: Record<string, any> = {};
      for (const k of Object.keys(body)) {
        cleanObj[k] = body[k] === undefined ? null : body[k];
      }
      return cleanObj;
    }
    return body;
  }
  if (body.length === 0) return body;

  const allKeys = Array.from(new Set(body.flatMap(item => (typeof item === 'object' && item !== null ? Object.keys(item) : []))));
  
  return body.map(item => {
    if (typeof item !== 'object' || item === null) return item;
    const cleanItem: Record<string, any> = {};
    for (const key of allKeys) {
      cleanItem[key] = item[key] === undefined ? null : item[key];
    }
    return cleanItem;
  });
}

async function supabaseFetch(table: string, method: 'GET' | 'POST' | 'DELETE' = 'GET', body?: any, query: string = '') {
  const { url: baseUrl, anonKey } = getKeys();
  
  if (!baseUrl || !anonKey) {
    return null;
  }

  const cleanUrl = baseUrl.replace(/\/$/, "");
  let safeQuery = query;
  if (method === 'DELETE' && (!query || query === '?select=*')) {
     safeQuery = '?id=not.is.null';
  }

  const endpoint = `${cleanUrl}/rest/v1/${table}${safeQuery}`;

  const headers: HeadersInit = {
    'apikey': anonKey,
    'Authorization': `Bearer ${anonKey}`,
    'Content-Type': 'application/json',
    'Prefer': method === 'POST' ? 'return=representation, resolution=merge-duplicates' : '',
  };

  try {
    const payloadToSend = method === 'POST' ? normalizePayloadForSupabase(body) : body;
    const response = await fetch(endpoint, {
      method,
      headers,
      body: payloadToSend ? JSON.stringify(payloadToSend) : undefined,
    });

    if (!response.ok) {
      const text = await response.text();
      console.warn(`[Supabase Error] ${response.status} em ${table} (${method}):`, text);
      return null;
    }

    if (method === 'DELETE') return true;
    
    try {
      const data = await response.json();
      return data || [];
    } catch (e) {
      return [];
    }

  } catch (err) {
    console.warn(`[Network Error] Falha ao conectar em ${table}:`, err);
    return null;
  }
}

// Chaves locais para persistência offline / instantânea
const STORAGE_KEYS = {
  INIT_FLAG: 'x5_seed_initialized_v4',
  PLAYERS: 'x5_players_data',
  CHAMPIONSHIPS: 'x5_championships_data',
  TEAMS: 'x5_teams_data',
  CHAMPIONSHIP_MATCHES: 'x5_championship_matches_data',
  STATS: 'x5_stats_data',
  LEGACY_MATCHES: 'x5_legacy_matches_data',
  TEAM_EXTRA_META: 'x5_team_extra_meta_v1',
  TRANSFERS: 'x5_transfers_data_v1'
};

export const SEED_TRANSFERS: PlayerTransfer[] = [
  {
    id: 'tr_1',
    playerId: 'p_fallen',
    playerNick: 'FalleN',
    playerAvatarUrl: 'https://images.unsplash.com/photo-1566492031773-4f4e44671857?w=150&auto=format&fit=crop&q=80',
    fromTeamId: 'team_imperial',
    fromTeamName: 'Imperial Amigos',
    fromTeamTag: 'IMP',
    toTeamId: 'team_furia',
    toTeamName: 'Fúria dos Crias',
    toTeamTag: 'FUR',
    date: '2026-02-15',
    type: 'transferred',
    reason: 'Transferência estelar do capitão para a Fúria'
  },
  {
    id: 'tr_2',
    playerId: 'p_saffee',
    playerNick: 'saffee',
    playerAvatarUrl: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150&auto=format&fit=crop&q=80',
    fromTeamId: 'team_furia',
    fromTeamName: 'Fúria dos Crias',
    fromTeamTag: 'FUR',
    toTeamId: 'team_imperial',
    toTeamName: 'Imperial Amigos',
    toTeamTag: 'IMP',
    date: '2026-01-20',
    type: 'transferred',
    reason: 'Troca de AWPs entre as organizações'
  },
  {
    id: 'tr_3',
    playerId: 'p_art',
    playerNick: 'arT',
    playerAvatarUrl: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80',
    fromTeamId: 'team_furia',
    fromTeamName: 'Fúria dos Crias',
    fromTeamTag: 'FUR',
    toTeamId: 'team_imperial',
    toTeamName: 'Imperial Amigos',
    toTeamTag: 'IMP',
    date: '2026-01-15',
    type: 'transferred',
    reason: 'Nova fase como capitão agressivo da Imperial'
  },
  {
    id: 'tr_4',
    playerId: 'p_fnx',
    playerNick: 'fnx',
    playerAvatarUrl: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=150&auto=format&fit=crop&q=80',
    fromTeamId: null,
    fromTeamName: 'Sem time (Agente Livre)',
    fromTeamTag: null,
    toTeamId: 'team_furia',
    toTeamName: 'Fúria dos Crias',
    toTeamTag: 'FUR',
    date: '2026-02-01',
    type: 'joined',
    reason: 'Retorno aos servidores competitivos'
  },
  {
    id: 'tr_5',
    playerId: 'p_drop',
    playerNick: 'drop',
    playerAvatarUrl: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=150&auto=format&fit=crop&q=80',
    fromTeamId: 'team_furia',
    fromTeamName: 'Fúria dos Crias',
    fromTeamTag: 'FUR',
    toTeamId: 'team_imperial',
    toTeamName: 'Imperial Amigos',
    toTeamTag: 'IMP',
    date: '2026-01-10',
    type: 'transferred',
    reason: 'Novo suporte tático da Imperial'
  },
  {
    id: 'tr_6',
    playerId: 'p_kscerato',
    playerNick: 'KSCERATO',
    playerAvatarUrl: 'https://images.unsplash.com/photo-1628157582853-a796fa650a6a?w=150&auto=format&fit=crop&q=80',
    fromTeamId: null,
    fromTeamName: 'Sem time (Agente Livre)',
    fromTeamTag: null,
    toTeamId: 'team_imperial',
    toTeamName: 'Imperial Amigos',
    toTeamTag: 'IMP',
    date: '2026-01-05',
    type: 'joined',
    reason: 'Contratação principal da temporada'
  }
];

const TEAM_META_CLOUD_ROW_ID = '__x5_team_meta_v1__';

export type TeamMetaEntry = { coach?: string; iglPlayerId?: string; customTrophies?: CustomTrophy[] };
export type TeamMetaMap = Record<string, TeamMetaEntry>;

let cloudMetaWriteQueue: Promise<any> = Promise.resolve();

function resolveTeamMeta(metaMap: TeamMetaMap, teamId?: string, tag?: string): TeamMetaEntry | undefined {
  const normTag = tag ? tag.trim().toUpperCase() : '';
  const tagMeta = normTag ? metaMap[normTag] : undefined;
  const idMeta = teamId ? metaMap[teamId] : undefined;
  if (!tagMeta && !idMeta) return undefined;
  return {
    coach: tagMeta?.coach !== undefined ? tagMeta.coach : idMeta?.coach,
    iglPlayerId: tagMeta?.iglPlayerId !== undefined ? tagMeta.iglPlayerId : idMeta?.iglPlayerId,
    customTrophies:
      tagMeta?.customTrophies && tagMeta.customTrophies.length > 0
        ? tagMeta.customTrophies
        : idMeta?.customTrophies !== undefined
        ? idMeta.customTrophies
        : tagMeta?.customTrophies,
  };
}

// Funções auxiliares para persistência de Coach, IGL e Troféus Avulsos dos Times
export function getStoredTeamMetaMap(): TeamMetaMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.TEAM_EXTRA_META);
    return raw ? JSON.parse(raw) : {};
  } catch (e) {
    return {};
  }
}

export function mergeTeamMetaMaps(base: TeamMetaMap, override: TeamMetaMap): TeamMetaMap {
  const result: TeamMetaMap = { ...base };
  for (const key of Object.keys(override || {})) {
    const prev = result[key] || {};
    const next = override[key] || {};
    result[key] = {
      coach: next.coach !== undefined ? next.coach : prev.coach,
      iglPlayerId: next.iglPlayerId !== undefined ? next.iglPlayerId : prev.iglPlayerId,
      customTrophies: next.customTrophies !== undefined ? next.customTrophies : prev.customTrophies,
    };
  }
  return result;
}

async function fetchCloudTeamMetaMap(): Promise<TeamMetaMap> {
  try {
    const res = await supabaseFetch('seasons', 'GET', null, `?id=eq.${TEAM_META_CLOUD_ROW_ID}&select=name`);
    if (Array.isArray(res) && res.length > 0 && typeof res[0]?.name === 'string') {
      const parsed = JSON.parse(res[0].name);
      if (parsed && typeof parsed === 'object') {
        return parsed as TeamMetaMap;
      }
    }
  } catch (e) {}
  return {};
}

async function pushCloudTeamMetaMap(metaMap: TeamMetaMap): Promise<boolean> {
  const run = async () => {
    try {
      const res = await supabaseFetch('seasons', 'POST', [{
        id: TEAM_META_CLOUD_ROW_ID,
        name: JSON.stringify(metaMap)
      }]);
      return res !== null;
    } catch (e) {
      return false;
    }
  };
  const next = cloudMetaWriteQueue.then(run, run);
  cloudMetaWriteQueue = next.catch(() => false);
  return next;
}

async function syncLocalTeamMetaToCloud(): Promise<boolean> {
  const run = async () => {
    try {
      const remoteMeta = await fetchCloudTeamMetaMap();
      const localMeta = getStoredTeamMetaMap();
      const mergedMeta = mergeTeamMetaMaps(remoteMeta, localMeta);
      localStorage.setItem(STORAGE_KEYS.TEAM_EXTRA_META, JSON.stringify(mergedMeta));
      const res = await supabaseFetch('seasons', 'POST', [{
        id: TEAM_META_CLOUD_ROW_ID,
        name: JSON.stringify(mergedMeta)
      }]);
      return res !== null;
    } catch (e) {
      return false;
    }
  };
  const next = cloudMetaWriteQueue.then(run, run);
  cloudMetaWriteQueue = next.catch(() => false);
  return next;
}

export function saveTeamMeta(
  teamId: string,
  tag?: string,
  coach?: string,
  customTrophies?: CustomTrophy[],
  iglPlayerId?: string
) {
  try {
    const map = getStoredTeamMetaMap();
    const normTag = tag ? tag.trim().toUpperCase() : '';
    const existing = resolveTeamMeta(map, teamId, tag) || {};
    const entry: TeamMetaEntry = {
      coach: coach !== undefined ? coach : existing.coach,
      customTrophies: customTrophies !== undefined ? customTrophies : existing.customTrophies,
      iglPlayerId: iglPlayerId !== undefined ? iglPlayerId : existing.iglPlayerId,
    };
    if (teamId) map[teamId] = entry;
    if (normTag) map[normTag] = entry;
    localStorage.setItem(STORAGE_KEYS.TEAM_EXTRA_META, JSON.stringify(map));
  } catch (e) {}
}

// Dados padrão iniciais (Seed) para o app carregar vivo na primeira vez
const SEED_PLAYERS: Player[] = [
  { id: 'p_fallen', nick: 'FalleN', avatarUrl: 'https://images.unsplash.com/photo-1566492031773-4f4e44671857?w=150&auto=format&fit=crop&q=80', steamUrl: 'https://steamcommunity.com/id/fallen' },
  { id: 'p_coldzera', nick: 'coldzera', avatarUrl: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80', steamUrl: 'https://steamcommunity.com/id/coldzera' },
  { id: 'p_fer', nick: 'fer', avatarUrl: 'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?w=150&auto=format&fit=crop&q=80', steamUrl: 'https://steamcommunity.com/id/fer' },
  { id: 'p_taco', nick: 'TACO', avatarUrl: 'https://images.unsplash.com/photo-1527980965255-d3b416303d12?w=150&auto=format&fit=crop&q=80', steamUrl: 'https://steamcommunity.com/id/tacocs' },
  { id: 'p_fnx', nick: 'fnx', avatarUrl: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=150&auto=format&fit=crop&q=80', steamUrl: 'https://steamcommunity.com/id/fnx' },
  { id: 'p_kscerato', nick: 'KSCERATO', avatarUrl: 'https://images.unsplash.com/photo-1628157582853-a796fa650a6a?w=150&auto=format&fit=crop&q=80', steamUrl: 'https://steamcommunity.com/id/kscerato' },
  { id: 'p_yuurih', nick: 'yuurih', avatarUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80', steamUrl: 'https://steamcommunity.com/id/yuurih' },
  { id: 'p_art', nick: 'arT', avatarUrl: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80', steamUrl: 'https://steamcommunity.com/id/arT' },
  { id: 'p_drop', nick: 'drop', avatarUrl: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=150&auto=format&fit=crop&q=80', steamUrl: 'https://steamcommunity.com/id/drop' },
  { id: 'p_saffee', nick: 'saffee', avatarUrl: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150&auto=format&fit=crop&q=80', steamUrl: 'https://steamcommunity.com/id/saffee' },
];

const SEED_CHAMPIONSHIPS: Championship[] = [
  {
    id: 'champ_major_2026',
    name: 'Major X5 dos Amigos 2026',
    description: 'O principal campeonato de CS da comunidade com partidas MD1 na fase classificatória e MD3 na Fase Final.',
    defaultFormat: 'MD3',
    status: 'ongoing',
    startDate: '2026-03-01',
    endDate: '2026-04-15',
    winnerTeamId: undefined
  },
  {
    id: 'champ_copa_inverno',
    name: 'Copa dos Crias - Edição de Abertura',
    description: 'Torneio de tiro curto em formato MD1 e decisão MD3 para esquentar a temporada.',
    defaultFormat: 'MD1',
    status: 'finished',
    startDate: '2026-01-10',
    endDate: '2026-02-20',
    winnerTeamId: 'team_furia'
  }
];

const SEED_TEAMS: ChampionshipTeam[] = [
  {
    id: 'team_furia',
    championshipId: 'champ_major_2026',
    name: 'Fúria dos Crias',
    tag: 'FUR',
    color: '#3b82f6',
    logoUrl: '',
    playerIds: ['p_fallen', 'p_coldzera', 'p_fer', 'p_taco', 'p_fnx']
  },
  {
    id: 'team_imperial',
    championshipId: 'champ_major_2026',
    name: 'Imperial Amigos',
    tag: 'IMP',
    color: '#10b981',
    logoUrl: '',
    playerIds: ['p_kscerato', 'p_yuurih', 'p_art', 'p_drop', 'p_saffee']
  },
  {
    id: 'team_furia_old',
    championshipId: 'champ_copa_inverno',
    name: 'Fúria dos Crias',
    tag: 'FUR',
    color: '#3b82f6',
    logoUrl: '',
    playerIds: ['p_fallen', 'p_coldzera', 'p_fer', 'p_taco', 'p_fnx']
  },
  {
    id: 'team_imperial_old',
    championshipId: 'champ_copa_inverno',
    name: 'Imperial Amigos',
    tag: 'IMP',
    color: '#10b981',
    logoUrl: '',
    playerIds: ['p_kscerato', 'p_yuurih', 'p_art', 'p_drop', 'p_saffee']
  }
];

const SEED_CHAMPIONSHIP_MATCHES: ChampionshipMatch[] = [
  {
    id: 'match_final_major',
    championshipId: 'champ_major_2026',
    stage: 'Grande Final',
    format: 'MD3',
    team1Id: 'team_furia',
    team2Id: 'team_imperial',
    team1Score: 2,
    team2Score: 1,
    winnerTeamId: 'team_furia',
    status: 'finished',
    date: new Date(Date.now() - 86400000).toISOString(),
    maps: [
      {
        mapNumber: 1,
        mapName: 'Mirage',
        team1Score: 13,
        team2Score: 9,
        winningTeam: 'team1',
        players: [
          { playerId: 'p_coldzera', nick: 'coldzera', team: 'team1', kills: 24, deaths: 12, assists: 6, damage: 2340, hsPercent: 54 },
          { playerId: 'p_fallen', nick: 'FalleN', team: 'team1', kills: 20, deaths: 14, assists: 7, damage: 1980, hsPercent: 40 },
          { playerId: 'p_fer', nick: 'fer', team: 'team1', kills: 18, deaths: 15, assists: 5, damage: 1750, hsPercent: 61 },
          { playerId: 'p_taco', nick: 'TACO', team: 'team1', kills: 15, deaths: 16, assists: 8, damage: 1490, hsPercent: 47 },
          { playerId: 'p_fnx', nick: 'fnx', team: 'team1', kills: 14, deaths: 15, assists: 4, damage: 1380, hsPercent: 50 },
          { playerId: 'p_kscerato', nick: 'KSCERATO', team: 'team2', kills: 22, deaths: 17, assists: 4, damage: 2150, hsPercent: 59 },
          { playerId: 'p_yuurih', nick: 'yuurih', team: 'team2', kills: 18, deaths: 18, assists: 5, damage: 1780, hsPercent: 50 },
          { playerId: 'p_art', nick: 'arT', team: 'team2', kills: 14, deaths: 20, assists: 6, damage: 1520, hsPercent: 43 },
          { playerId: 'p_saffee', nick: 'saffee', team: 'team2', kills: 13, deaths: 17, assists: 3, damage: 1310, hsPercent: 38 },
          { playerId: 'p_drop', nick: 'drop', team: 'team2', kills: 12, deaths: 19, assists: 4, damage: 1190, hsPercent: 42 },
        ]
      },
      {
        mapNumber: 2,
        mapName: 'Inferno',
        team1Score: 11,
        team2Score: 13,
        winningTeam: 'team2',
        players: [
          { playerId: 'p_coldzera', nick: 'coldzera', team: 'team1', kills: 19, deaths: 16, assists: 4, damage: 1890, hsPercent: 47 },
          { playerId: 'p_fallen', nick: 'FalleN', team: 'team1', kills: 17, deaths: 18, assists: 6, damage: 1720, hsPercent: 35 },
          { playerId: 'p_fer', nick: 'fer', team: 'team1', kills: 16, deaths: 19, assists: 5, damage: 1630, hsPercent: 56 },
          { playerId: 'p_taco', nick: 'TACO', team: 'team1', kills: 14, deaths: 17, assists: 5, damage: 1410, hsPercent: 50 },
          { playerId: 'p_fnx', nick: 'fnx', team: 'team1', kills: 12, deaths: 18, assists: 3, damage: 1250, hsPercent: 42 },
          { playerId: 'p_kscerato', nick: 'KSCERATO', team: 'team2', kills: 26, deaths: 14, assists: 7, damage: 2480, hsPercent: 65 },
          { playerId: 'p_yuurih', nick: 'yuurih', team: 'team2', kills: 21, deaths: 15, assists: 6, damage: 2010, hsPercent: 52 },
          { playerId: 'p_art', nick: 'arT', team: 'team2', kills: 17, deaths: 18, assists: 8, damage: 1750, hsPercent: 41 },
          { playerId: 'p_saffee', nick: 'saffee', team: 'team2', kills: 14, deaths: 15, assists: 4, damage: 1420, hsPercent: 36 },
          { playerId: 'p_drop', nick: 'drop', team: 'team2', kills: 13, deaths: 16, assists: 5, damage: 1340, hsPercent: 46 },
        ]
      },
      {
        mapNumber: 3,
        mapName: 'Nuke',
        team1Score: 13,
        team2Score: 8,
        winningTeam: 'team1',
        players: [
          { playerId: 'p_coldzera', nick: 'coldzera', team: 'team1', kills: 23, deaths: 11, assists: 5, damage: 2210, hsPercent: 57 },
          { playerId: 'p_fallen', nick: 'FalleN', team: 'team1', kills: 19, deaths: 12, assists: 7, damage: 1870, hsPercent: 42 },
          { playerId: 'p_fer', nick: 'fer', team: 'team1', kills: 18, deaths: 13, assists: 6, damage: 1740, hsPercent: 61 },
          { playerId: 'p_taco', nick: 'TACO', team: 'team1', kills: 15, deaths: 14, assists: 4, damage: 1420, hsPercent: 47 },
          { playerId: 'p_fnx', nick: 'fnx', team: 'team1', kills: 13, deaths: 12, assists: 5, damage: 1310, hsPercent: 46 },
          { playerId: 'p_kscerato', nick: 'KSCERATO', team: 'team2', kills: 19, deaths: 17, assists: 3, damage: 1890, hsPercent: 58 },
          { playerId: 'p_yuurih', nick: 'yuurih', team: 'team2', kills: 15, deaths: 18, assists: 4, damage: 1540, hsPercent: 47 },
          { playerId: 'p_art', nick: 'arT', team: 'team2', kills: 13, deaths: 19, assists: 5, damage: 1390, hsPercent: 38 },
          { playerId: 'p_saffee', nick: 'saffee', team: 'team2', kills: 11, deaths: 17, assists: 2, damage: 1180, hsPercent: 36 },
          { playerId: 'p_drop', nick: 'drop', team: 'team2', kills: 10, deaths: 18, assists: 3, damage: 1050, hsPercent: 40 },
        ]
      }
    ]
  }
];

// Inicializador único de dados seed para nunca re-adicionar itens excluídos
function ensureInitialized() {
  if (typeof window === 'undefined') return;
  const isInitialized = localStorage.getItem(STORAGE_KEYS.INIT_FLAG);
  if (!isInitialized) {
    if (localStorage.getItem(STORAGE_KEYS.PLAYERS) === null) {
      localStorage.setItem(STORAGE_KEYS.PLAYERS, JSON.stringify(SEED_PLAYERS));
    }
    if (localStorage.getItem(STORAGE_KEYS.CHAMPIONSHIPS) === null) {
      localStorage.setItem(STORAGE_KEYS.CHAMPIONSHIPS, JSON.stringify(SEED_CHAMPIONSHIPS));
    }
    if (localStorage.getItem(STORAGE_KEYS.TEAMS) === null) {
      localStorage.setItem(STORAGE_KEYS.TEAMS, JSON.stringify(SEED_TEAMS));
    }
    if (localStorage.getItem(STORAGE_KEYS.CHAMPIONSHIP_MATCHES) === null) {
      localStorage.setItem(STORAGE_KEYS.CHAMPIONSHIP_MATCHES, JSON.stringify(SEED_CHAMPIONSHIP_MATCHES));
    }
    if (localStorage.getItem(STORAGE_KEYS.TRANSFERS) === null) {
      localStorage.setItem(STORAGE_KEYS.TRANSFERS, JSON.stringify(SEED_TRANSFERS));
    }
    localStorage.setItem(STORAGE_KEYS.INIT_FLAG, 'true');
  } else {
    if (localStorage.getItem(STORAGE_KEYS.TRANSFERS) === null) {
      localStorage.setItem(STORAGE_KEYS.TRANSFERS, JSON.stringify(SEED_TRANSFERS));
    }
  }
}

export const db = {
  isCloudEnabled: () => {
    const { url, anonKey } = getKeys();
    return !!url && !!anonKey;
  },

  setCloudKeys: (url: string, key: string) => {
    localStorage.setItem('supabase_url', url.trim());
    localStorage.setItem('supabase_anon_key', key.trim());
  },

  clearCloudKeys: () => {
    localStorage.removeItem('supabase_url');
    localStorage.removeItem('supabase_anon_key');
  },

  // ----------------------------------------------------
  // JOGADORES
  // ----------------------------------------------------
  async getPlayers(): Promise<Player[]> {
    ensureInitialized();

    if (this.isCloudEnabled()) {
      try {
        const res = await supabaseFetch('players', 'GET', null, '?select=*');
        if (res && Array.isArray(res) && res.length > 0) {
          const mapped = res.map((p: any) => ({
            id: p.id,
            nick: p.nick,
            steamUrl: p.steamUrl || p.steamurl || undefined,
            avatarUrl: p.avatarUrl || p.avatarurl || undefined
          }));
          localStorage.setItem(STORAGE_KEYS.PLAYERS, JSON.stringify(mapped));
          return mapped;
        }
      } catch (e) {
        console.warn('Erro ao buscar players do Supabase, usando local:', e);
      }
    }

    const local = localStorage.getItem(STORAGE_KEYS.PLAYERS);
    if (local !== null) {
      try {
        return JSON.parse(local);
      } catch (e) {}
    }

    return [];
  },

  async savePlayer(player: Player): Promise<void> {
    const players = await this.getPlayers();
    const idx = players.findIndex(p => p.id === player.id);
    if (idx > -1) {
      players[idx] = player;
    } else {
      players.push(player);
    }
    localStorage.setItem(STORAGE_KEYS.PLAYERS, JSON.stringify(players));

    if (this.isCloudEnabled()) {
      try {
        await supabaseFetch('players', 'POST', [{
          id: player.id,
          nick: player.nick,
          steamUrl: player.steamUrl || null,
          avatarUrl: player.avatarUrl || null
        }]);
      } catch (e) {
        console.warn('Falha ao salvar player na nuvem:', e);
      }
    }
  },

  async deletePlayer(id: string): Promise<void> {
    ensureInitialized();
    const players = (await this.getPlayers()).filter(p => p.id !== id);
    localStorage.setItem(STORAGE_KEYS.PLAYERS, JSON.stringify(players));

    // Remove das equipes locais
    const teams = await this.getTeams();
    const updatedTeams = teams.map(t => ({
      ...t,
      playerIds: t.playerIds.filter(pid => pid !== id)
    }));
    localStorage.setItem(STORAGE_KEYS.TEAMS, JSON.stringify(updatedTeams));

    // Remove das estatísticas locais
    const stats = (await this.getStats()).filter(s => s.playerId !== id);
    localStorage.setItem(STORAGE_KEYS.STATS, JSON.stringify(stats));

    if (this.isCloudEnabled()) {
      try {
        await supabaseFetch('players', 'DELETE', null, `?id=eq.${id}`);
        await supabaseFetch('stats', 'DELETE', null, `?playerId=eq.${id}`);
      } catch (e) {}
    }
  },

  // ----------------------------------------------------
  // CAMPEONATOS (antigas Seasons)
  // ----------------------------------------------------
  async getChampionships(): Promise<Championship[]> {
    ensureInitialized();

    if (this.isCloudEnabled()) {
      try {
        const res = await supabaseFetch('championships', 'GET', null, '?select=*&order=id.desc');
        if (res && Array.isArray(res) && res.length > 0) {
          const mapped: Championship[] = res.map((c: any) => ({
            id: c.id,
            name: c.name,
            description: c.description || '',
            defaultFormat: c.defaultFormat || c.defaultformat || 'MD3',
            status: c.status || 'ongoing',
            startDate: c.startDate || c.startdate,
            endDate: c.endDate || c.enddate,
            winnerTeamId: c.winnerTeamId || c.winnerteamid,
            bannerUrl: c.bannerUrl || c.bannerurl
          }));
          localStorage.setItem(STORAGE_KEYS.CHAMPIONSHIPS, JSON.stringify(mapped));
          return mapped;
        }
      } catch (e) {
        console.warn('Erro ao buscar campeonatos do Supabase:', e);
      }
    }

    const local = localStorage.getItem(STORAGE_KEYS.CHAMPIONSHIPS);
    if (local !== null) {
      try {
        return JSON.parse(local);
      } catch (e) {}
    }

    return [];
  },

  async getSeasons(): Promise<Season[]> {
    return this.getChampionships();
  },

  async saveChampionship(championship: Championship): Promise<void> {
    const list = await this.getChampionships();
    const idx = list.findIndex(c => c.id === championship.id);
    if (idx > -1) {
      list[idx] = championship;
    } else {
      list.unshift(championship);
    }
    localStorage.setItem(STORAGE_KEYS.CHAMPIONSHIPS, JSON.stringify(list));

    if (this.isCloudEnabled()) {
      try {
        await supabaseFetch('championships', 'POST', [championship]);
      } catch (e) {
        try {
          await supabaseFetch('seasons', 'POST', [{ id: championship.id, name: championship.name }]);
        } catch (e2) {}
      }
    }
  },

  async deleteChampionship(id: string): Promise<void> {
    ensureInitialized();
    const list = (await this.getChampionships()).filter(c => c.id !== id);
    localStorage.setItem(STORAGE_KEYS.CHAMPIONSHIPS, JSON.stringify(list));

    // Remove times vinculados
    const teams = (await this.getTeams()).filter(t => t.championshipId !== id);
    localStorage.setItem(STORAGE_KEYS.TEAMS, JSON.stringify(teams));

    // Remove partidas vinculadas
    const matches = (await this.getChampionshipMatches()).filter(m => m.championshipId !== id);
    localStorage.setItem(STORAGE_KEYS.CHAMPIONSHIP_MATCHES, JSON.stringify(matches));

    // Remove estatísticas vinculadas
    const stats = (await this.getStats()).filter(s => s.seasonId !== id);
    localStorage.setItem(STORAGE_KEYS.STATS, JSON.stringify(stats));

    if (this.isCloudEnabled()) {
      try {
        await supabaseFetch('championship_matches', 'DELETE', null, `?championshipId=eq.${id}`);
        await supabaseFetch('teams', 'DELETE', null, `?championshipId=eq.${id}`);
        await supabaseFetch('stats', 'DELETE', null, `?seasonId=eq.${id}`);
        await supabaseFetch('championships', 'DELETE', null, `?id=eq.${id}`);
        await supabaseFetch('seasons', 'DELETE', null, `?id=eq.${id}`);
      } catch (e) {}
    }
  },

  // ----------------------------------------------------
  // TIMES PARTICIPANTES
  // ----------------------------------------------------
  async getTeams(championshipId?: string): Promise<ChampionshipTeam[]> {
    ensureInitialized();
    let allTeams: ChampionshipTeam[] = [];
    let metaMap = getStoredTeamMetaMap();

    if (this.isCloudEnabled()) {
      try {
        const [res, remoteMeta] = await Promise.all([
          supabaseFetch('teams', 'GET', null, '?select=*'),
          fetchCloudTeamMetaMap()
        ]);
        if (Object.keys(remoteMeta).length > 0) {
          metaMap = mergeTeamMetaMaps(metaMap, remoteMeta);
          localStorage.setItem(STORAGE_KEYS.TEAM_EXTRA_META, JSON.stringify(metaMap));
        }
        if (res && Array.isArray(res) && res.length > 0) {
          allTeams = res.map((t: any) => {
            const meta = resolveTeamMeta(metaMap, t.id, t.tag);
            const remoteIgl = t.iglPlayerId !== undefined && t.iglPlayerId !== null
              ? t.iglPlayerId
              : (t.iglplayerid !== undefined && t.iglplayerid !== null ? t.iglplayerid : undefined);
            return {
              id: t.id,
              championshipId: t.championshipId || t.championshipid || t.seasonId || t.seasonid || undefined,
              name: t.name,
              tag: t.tag || t.name.slice(0, 3).toUpperCase(),
              color: t.color || '#3b82f6',
              logoUrl: t.logoUrl || t.logourl || '',
              isGlobal: t.isGlobal === true || !t.championshipId,
              playerIds: Array.isArray(t.playerIds || t.playerids) 
                ? (t.playerIds || t.playerids) 
                : (typeof (t.playerIds || t.playerids) === 'string' ? JSON.parse(t.playerIds || t.playerids) : []),
              coach: t.coach !== undefined && t.coach !== null ? t.coach : meta?.coach,
              iglPlayerId: remoteIgl !== undefined ? remoteIgl : meta?.iglPlayerId,
              customTrophies: (Array.isArray(t.customTrophies) && t.customTrophies.length > 0) ? t.customTrophies : (meta?.customTrophies || [])
            };
          });
          localStorage.setItem(STORAGE_KEYS.TEAMS, JSON.stringify(allTeams));
        }
      } catch (e) {
        console.warn('Erro ao carregar times do Supabase:', e);
      }
    }

    if (allTeams.length === 0) {
      const local = localStorage.getItem(STORAGE_KEYS.TEAMS);
      if (local !== null) {
        try {
          const parsed = JSON.parse(local);
          allTeams = parsed.map((t: ChampionshipTeam) => {
            const meta = resolveTeamMeta(metaMap, t.id, t.tag);
            return {
              ...t,
              coach: t.coach !== undefined ? t.coach : meta?.coach,
              iglPlayerId: t.iglPlayerId !== undefined ? t.iglPlayerId : meta?.iglPlayerId,
              customTrophies: (t.customTrophies && t.customTrophies.length > 0) ? t.customTrophies : (meta?.customTrophies || [])
            };
          });
        } catch (e) {}
      }
    }

    if (championshipId) {
      return allTeams.filter(t => t.championshipId === championshipId);
    }
    return allTeams;
  },

  async saveTeams(teamsToSave: ChampionshipTeam[]): Promise<void> {
    if (!teamsToSave || teamsToSave.length === 0) return;
    ensureInitialized();

    teamsToSave.forEach(team => {
      saveTeamMeta(team.id, team.tag, team.coach, team.customTrophies, team.iglPlayerId);
    });

    let list: ChampionshipTeam[] = [];
    try {
      const local = localStorage.getItem(STORAGE_KEYS.TEAMS);
      list = local ? JSON.parse(local) : [];
    } catch (e) {
      list = [];
    }
    if (list.length === 0) {
      list = await this.getTeams();
    }

    teamsToSave.forEach(team => {
      const idx = list.findIndex(t => t.id === team.id);
      if (idx > -1) {
        list[idx] = team;
      } else {
        list.push(team);
      }
    });
    localStorage.setItem(STORAGE_KEYS.TEAMS, JSON.stringify(list));

    if (this.isCloudEnabled()) {
      try {
        const sanitized = teamsToSave.map(team => ({
          id: team.id,
          championshipId: team.championshipId || null,
          name: team.name,
          tag: team.tag || team.name.slice(0, 3).toUpperCase(),
          color: team.color || '#3b82f6',
          logoUrl: team.logoUrl || null,
          isGlobal: team.isGlobal === true || !team.championshipId,
          playerIds: Array.isArray(team.playerIds) ? team.playerIds : []
        }));

        await Promise.all([
          supabaseFetch('teams', 'POST', sanitized),
          syncLocalTeamMetaToCloud()
        ]);
      } catch (e) {}
    }
  },

  async saveTeam(team: ChampionshipTeam): Promise<void> {
    await this.saveTeams([team]);
  },

  async deleteTeam(id: string): Promise<void> {
    ensureInitialized();
    const list = (await this.getTeams()).filter(t => t.id !== id);
    localStorage.setItem(STORAGE_KEYS.TEAMS, JSON.stringify(list));

    // Remove partidas que continham esse time
    const matches = (await this.getChampionshipMatches()).filter(m => m.team1Id !== id && m.team2Id !== id);
    localStorage.setItem(STORAGE_KEYS.CHAMPIONSHIP_MATCHES, JSON.stringify(matches));

    if (this.isCloudEnabled()) {
      try {
        await supabaseFetch('teams', 'DELETE', null, `?id=eq.${id}`);
      } catch (e) {}
    }
  },

  // ----------------------------------------------------
  // PARTIDAS DE CAMPEONATO
  // ----------------------------------------------------
  async getChampionshipMatches(championshipId?: string): Promise<ChampionshipMatch[]> {
    ensureInitialized();
    let allMatches: ChampionshipMatch[] = [];

    if (this.isCloudEnabled()) {
      try {
        const res = await supabaseFetch('championship_matches', 'GET', null, '?select=*');
        if (res && Array.isArray(res) && res.length > 0) {
          allMatches = res.map((m: any) => {
            let maps = m.maps;
            if (typeof maps === 'string') {
              try { maps = JSON.parse(maps); } catch (e) { maps = []; }
            }
            return {
              id: m.id,
              championshipId: m.championshipId || m.championshipid || m.seasonId || m.seasonid,
              stage: m.stage || 'Partida',
              format: m.format || 'MD1',
              team1Id: m.team1Id || m.team1id,
              team2Id: m.team2Id || m.team2id,
              team1Score: m.team1Score !== undefined ? m.team1Score : (m.team1score || 0),
              team2Score: m.team2Score !== undefined ? m.team2Score : (m.team2score || 0),
              winnerTeamId: m.winnerTeamId || m.winnerteamid,
              status: m.status || 'finished',
              date: m.date || new Date().toISOString(),
              maps: Array.isArray(maps) ? maps : []
            };
          });
          localStorage.setItem(STORAGE_KEYS.CHAMPIONSHIP_MATCHES, JSON.stringify(allMatches));
        }
      } catch (e) {}
    }

    if (allMatches.length === 0) {
      const local = localStorage.getItem(STORAGE_KEYS.CHAMPIONSHIP_MATCHES);
      if (local !== null) {
        try {
          allMatches = JSON.parse(local);
        } catch (e) {}
      }
    }

    if (championshipId) {
      return allMatches.filter(m => m.championshipId === championshipId);
    }
    return allMatches;
  },

  async saveChampionshipMatch(match: ChampionshipMatch): Promise<void> {
    const list = await this.getChampionshipMatches();
    const idx = list.findIndex(m => m.id === match.id);
    if (idx > -1) {
      list[idx] = match;
    } else {
      list.unshift(match);
    }
    localStorage.setItem(STORAGE_KEYS.CHAMPIONSHIP_MATCHES, JSON.stringify(list));

    if (this.isCloudEnabled()) {
      try {
        await supabaseFetch('championship_matches', 'POST', [match]);
      } catch (e) {}
    }
  },

  async saveMultipleChampionshipMatches(newMatches: ChampionshipMatch[]): Promise<void> {
    const list = await this.getChampionshipMatches();
    const map = new Map(list.map(m => [m.id, m]));
    for (const m of newMatches) {
      map.set(m.id, m);
    }
    const updated = Array.from(map.values());
    localStorage.setItem(STORAGE_KEYS.CHAMPIONSHIP_MATCHES, JSON.stringify(updated));

    if (this.isCloudEnabled()) {
      try {
        await supabaseFetch('championship_matches', 'POST', newMatches);
      } catch (e) {}
    }
  },

  async deleteChampionshipMatch(id: string): Promise<void> {
    ensureInitialized();
    const list = (await this.getChampionshipMatches()).filter(m => m.id !== id);
    localStorage.setItem(STORAGE_KEYS.CHAMPIONSHIP_MATCHES, JSON.stringify(list));

    if (this.isCloudEnabled()) {
      try {
        await supabaseFetch('championship_matches', 'DELETE', null, `?id=eq.${id}`);
      } catch (e) {}
    }
  },

  async deleteMultipleChampionshipMatches(ids: string[]): Promise<void> {
    ensureInitialized();
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    const list = (await this.getChampionshipMatches()).filter(m => !idSet.has(m.id));
    localStorage.setItem(STORAGE_KEYS.CHAMPIONSHIP_MATCHES, JSON.stringify(list));

    if (this.isCloudEnabled()) {
      try {
        await supabaseFetch('championship_matches', 'DELETE', null, `?id=in.(${ids.join(',')})`);
      } catch (e) {}
    }
  },

  // ----------------------------------------------------
  // ESTATÍSTICAS DOS JOGADORES
  // ----------------------------------------------------
  async getStats(): Promise<PlayerStats[]> {
    ensureInitialized();

    if (this.isCloudEnabled()) {
      try {
        const res = await supabaseFetch('stats', 'GET', null, '?select=*');
        if (res && Array.isArray(res) && res.length > 0) {
          const mapped = res.map((s: any) => ({
            id: s.id,
            playerId: s.playerId || s.playerid,
            seasonId: s.seasonId || s.seasonid,
            matches: s.matches || 0,
            kills: s.kills || 0,
            deaths: s.deaths || 0,
            assists: s.assists || 0,
            damage: s.damage || 0,
            hsPercent: s.hsPercent !== undefined ? s.hsPercent : s.hspercent
          }));
          localStorage.setItem(STORAGE_KEYS.STATS, JSON.stringify(mapped));
          return mapped;
        }
      } catch (e) {}
    }

    const local = localStorage.getItem(STORAGE_KEYS.STATS);
    if (local !== null) {
      try {
        return JSON.parse(local);
      } catch (e) {}
    }

    // Calcula stats baseadas nas partidas existentes
    const initialStats: PlayerStats[] = [];
    const matches = await this.getChampionshipMatches();
    matches.forEach(m => {
      m.maps.forEach(map => {
        map.players.forEach(p => {
          let stat = initialStats.find(s => s.playerId === p.playerId && s.seasonId === m.championshipId);
          if (!stat) {
            stat = {
              id: `st_${p.playerId}_${m.championshipId}`,
              playerId: p.playerId,
              seasonId: m.championshipId,
              matches: 0,
              kills: 0,
              deaths: 0,
              assists: 0,
              damage: 0,
              hsPercent: 0
            };
            initialStats.push(stat);
          }
          stat.matches += 1;
          stat.kills += p.kills;
          stat.deaths += p.deaths;
          stat.assists += p.assists;
          stat.damage += p.damage;
          stat.hsPercent = Math.round(((stat.hsPercent || 0) * (stat.matches - 1) + p.hsPercent) / stat.matches);
        });
      });
    });

    localStorage.setItem(STORAGE_KEYS.STATS, JSON.stringify(initialStats));
    return initialStats;
  },

  async saveStats(stats: PlayerStats[]): Promise<void> {
    localStorage.setItem(STORAGE_KEYS.STATS, JSON.stringify(stats));

    if (this.isCloudEnabled()) {
      try {
        await supabaseFetch('stats', 'POST', stats);
      } catch (e) {}
    }
  },

  // ----------------------------------------------------
  // HISTÓRICO LEGADO
  // ----------------------------------------------------
  async getMatches(): Promise<MatchRecord[]> {
    ensureInitialized();

    const local = localStorage.getItem(STORAGE_KEYS.LEGACY_MATCHES);
    if (local !== null) {
      try { return JSON.parse(local); } catch (e) {}
    }

    // Monta partidas legadas dos mapas atuais
    const champMatches = await this.getChampionshipMatches();
    const legacy: MatchRecord[] = [];
    const teams = await this.getTeams();

    champMatches.forEach(cm => {
      const t1 = teams.find(t => t.id === cm.team1Id)?.name || 'Time 1';
      const t2 = teams.find(t => t.id === cm.team2Id)?.name || 'Time 2';

      cm.maps.forEach(map => {
        legacy.push({
          id: `leg_${cm.id}_map${map.mapNumber}`,
          seasonId: cm.championshipId,
          map: map.mapName,
          team1Name: t1,
          team2Name: t2,
          team1Score: map.team1Score,
          team2Score: map.team2Score,
          winningTeam: map.winningTeam === 'team1' ? t1 : t2,
          date: cm.date,
          players: map.players.map(p => ({
            playerId: p.playerId,
            nick: p.nick,
            team: p.team,
            kills: p.kills,
            deaths: p.deaths,
            assists: p.assists,
            damage: p.damage,
            hsPercent: p.hsPercent
          }))
        });
      });
    });

    localStorage.setItem(STORAGE_KEYS.LEGACY_MATCHES, JSON.stringify(legacy));
    return legacy;
  },

  async saveMatch(match: MatchRecord): Promise<boolean> {
    const list = await this.getMatches();
    list.unshift(match);
    localStorage.setItem(STORAGE_KEYS.LEGACY_MATCHES, JSON.stringify(list));

    if (this.isCloudEnabled()) {
      try {
        await supabaseFetch('matches', 'POST', match);
        return true;
      } catch (e) {
        return false;
      }
    }
    return true;
  },

  // ----------------------------------------------------
  // TRANSFERÊNCIAS DE JOGADORES
  // ----------------------------------------------------
  async getTransfers(): Promise<PlayerTransfer[]> {
    ensureInitialized();

    if (this.isCloudEnabled()) {
      try {
        const res = await supabaseFetch('transfers', 'GET', null, '?select=*&order=date.desc');
        if (res && Array.isArray(res) && res.length > 0) {
          const mapped: PlayerTransfer[] = res.map((t: any) => ({
            id: t.id,
            playerId: t.playerId || t.playerid,
            playerNick: t.playerNick || t.playernick,
            playerAvatarUrl: t.playerAvatarUrl || t.playeravatarurl,
            fromTeamId: t.fromTeamId || t.fromteamid || null,
            fromTeamName: t.fromTeamName || t.fromteamname || null,
            fromTeamTag: t.fromTeamTag || t.fromteamtag || null,
            toTeamId: t.toTeamId || t.toteamid || null,
            toTeamName: t.toTeamName || t.toteamname || null,
            toTeamTag: t.toTeamTag || t.toteamtag || null,
            date: t.date || new Date().toISOString().split('T')[0],
            type: t.type || 'transferred',
            reason: t.reason || ''
          }));
          localStorage.setItem(STORAGE_KEYS.TRANSFERS, JSON.stringify(mapped));
          return mapped;
        }
      } catch (e) {}
    }

    const local = localStorage.getItem(STORAGE_KEYS.TRANSFERS);
    if (local !== null) {
      try { return JSON.parse(local); } catch (e) {}
    }

    return SEED_TRANSFERS;
  },

  async saveTransfer(transfer: PlayerTransfer): Promise<void> {
    const list = await this.getTransfers();
    const idx = list.findIndex(t => t.id === transfer.id);
    if (idx > -1) {
      list[idx] = transfer;
    } else {
      list.unshift(transfer);
    }
    localStorage.setItem(STORAGE_KEYS.TRANSFERS, JSON.stringify(list));

    if (this.isCloudEnabled()) {
      try {
        await supabaseFetch('transfers', 'POST', [transfer]);
      } catch (e) {}
    }
  },

  async saveMultipleTransfers(newTransfers: PlayerTransfer[]): Promise<void> {
    const list = await this.getTransfers();
    const map = new Map(list.map(t => [t.id, t]));
    for (const t of newTransfers) {
      map.set(t.id, t);
    }
    const updated = Array.from(map.values()).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    localStorage.setItem(STORAGE_KEYS.TRANSFERS, JSON.stringify(updated));

    if (this.isCloudEnabled()) {
      try {
        await supabaseFetch('transfers', 'POST', newTransfers);
      } catch (e) {}
    }
  },

  async deleteTransfer(id: string): Promise<void> {
    ensureInitialized();
    const list = (await this.getTransfers()).filter(t => t.id !== id);
    localStorage.setItem(STORAGE_KEYS.TRANSFERS, JSON.stringify(list));

    if (this.isCloudEnabled()) {
      try {
        await supabaseFetch('transfers', 'DELETE', null, `?id=eq.${id}`);
      } catch (e) {}
    }
  },

  // ----------------------------------------------------
  // SINCRONIZAÇÃO COMPLETA
  // ----------------------------------------------------
  // ----------------------------------------------------
  // SINCRONIZAÇÃO COMPLETA (BIDIRECIONAL NUVEM <-> LOCAL)
  // ----------------------------------------------------
  async syncDatabase(
    players: Player[] = [], 
    championships: Championship[] = [], 
    stats: PlayerStats[] = [], 
    teams: ChampionshipTeam[] = [],
    championshipMatches: ChampionshipMatch[] = [],
    matches: MatchRecord[] = []
  ): Promise<{ 
    success: boolean; 
    message: string; 
    syncedCount: { players: number; championships: number; teams: number; matches: number; stats: number; legacyMatches: number };
    errors?: string[];
    mergedData?: {
      players: Player[];
      championships: Championship[];
      teams: ChampionshipTeam[];
      championshipMatches: ChampionshipMatch[];
      stats: PlayerStats[];
      legacyMatches: MatchRecord[];
    };
  }> {
    // 1. Salva estado local atual em cache no navegador
    if (players.length > 0) localStorage.setItem(STORAGE_KEYS.PLAYERS, JSON.stringify(players));
    if (championships.length > 0) localStorage.setItem(STORAGE_KEYS.CHAMPIONSHIPS, JSON.stringify(championships));
    if (stats.length > 0) localStorage.setItem(STORAGE_KEYS.STATS, JSON.stringify(stats));
    if (teams.length > 0) localStorage.setItem(STORAGE_KEYS.TEAMS, JSON.stringify(teams));
    if (championshipMatches.length > 0) localStorage.setItem(STORAGE_KEYS.CHAMPIONSHIP_MATCHES, JSON.stringify(championshipMatches));
    if (matches.length > 0) localStorage.setItem(STORAGE_KEYS.LEGACY_MATCHES, JSON.stringify(matches));

    if (!this.isCloudEnabled()) {
      return {
        success: false,
        message: 'Conexão nuvem não configurada. Defina sua Supabase URL e Anon Key nas configurações de nuvem.',
        syncedCount: { players: players.length, championships: championships.length, teams: teams.length, matches: championshipMatches.length, stats: stats.length, legacyMatches: matches.length }
      };
    }

    const errors: string[] = [];
    const syncedCount = {
      players: 0,
      championships: 0,
      teams: 0,
      matches: 0,
      stats: 0,
      legacyMatches: 0
    };

    try {
      // 2. Busca dados remotos existentes no Supabase
      const [
        remotePlayersRes,
        remoteChampsRes,
        remoteTeamsRes,
        remoteMatchesRes,
        remoteStatsRes,
        remoteLegacyRes,
        remoteMetaMap
      ] = await Promise.all([
        supabaseFetch('players', 'GET', null, '?select=*').catch(() => []),
        supabaseFetch('championships', 'GET', null, '?select=*').catch(() => []),
        supabaseFetch('teams', 'GET', null, '?select=*').catch(() => []),
        supabaseFetch('championship_matches', 'GET', null, '?select=*').catch(() => []),
        supabaseFetch('stats', 'GET', null, '?select=*').catch(() => []),
        supabaseFetch('matches', 'GET', null, '?select=*').catch(() => []),
        fetchCloudTeamMetaMap().catch(() => ({} as TeamMetaMap))
      ]);

      const remotePlayers: Player[] = Array.isArray(remotePlayersRes) ? remotePlayersRes.map((p: any) => ({
        id: p.id,
        nick: p.nick || 'Jogador',
        steamUrl: p.steamUrl || p.steamurl || undefined,
        avatarUrl: p.avatarUrl || p.avatarurl || undefined
      })) : [];

      const remoteChamps: Championship[] = Array.isArray(remoteChampsRes) ? remoteChampsRes.map((c: any) => ({
        id: c.id,
        name: c.name || 'Campeonato',
        description: c.description || '',
        defaultFormat: c.defaultFormat || c.defaultformat || 'MD3',
        status: c.status || 'ongoing',
        startDate: c.startDate || c.startdate,
        endDate: c.endDate || c.enddate,
        winnerTeamId: c.winnerTeamId || c.winnerteamid,
        bannerUrl: c.bannerUrl || c.bannerurl
      })) : [];

      const metaMap = mergeTeamMetaMaps(remoteMetaMap, getStoredTeamMetaMap());
      localStorage.setItem(STORAGE_KEYS.TEAM_EXTRA_META, JSON.stringify(metaMap));
      const remoteTeams: ChampionshipTeam[] = Array.isArray(remoteTeamsRes) ? remoteTeamsRes.map((t: any) => {
        const meta = resolveTeamMeta(metaMap, t.id, t.tag);
        const remoteIgl = t.iglPlayerId !== undefined && t.iglPlayerId !== null
          ? t.iglPlayerId
          : (t.iglplayerid !== undefined && t.iglplayerid !== null ? t.iglplayerid : undefined);
        return {
          id: t.id,
          championshipId: t.championshipId || t.championshipid || undefined,
          name: t.name || 'Time',
          tag: t.tag || t.name?.slice(0, 3)?.toUpperCase() || 'TIM',
          color: t.color || '#3b82f6',
          logoUrl: t.logoUrl || t.logourl || '',
          isGlobal: t.isGlobal === true || !t.championshipId,
          playerIds: Array.isArray(t.playerIds || t.playerids)
            ? (t.playerIds || t.playerids)
            : (typeof (t.playerIds || t.playerids) === 'string' ? JSON.parse(t.playerIds || t.playerids) : []),
          coach: t.coach !== undefined && t.coach !== null ? t.coach : meta?.coach,
          iglPlayerId: remoteIgl !== undefined ? remoteIgl : meta?.iglPlayerId,
          customTrophies: (Array.isArray(t.customTrophies) && t.customTrophies.length > 0) ? t.customTrophies : (meta?.customTrophies || [])
        };
      }) : [];

      const remoteMatches: ChampionshipMatch[] = Array.isArray(remoteMatchesRes) ? remoteMatchesRes.map((m: any) => {
        let maps = m.maps;
        if (typeof maps === 'string') {
          try { maps = JSON.parse(maps); } catch (e) { maps = []; }
        }
        return {
          id: m.id,
          championshipId: m.championshipId || m.championshipid,
          stage: m.stage || 'Partida',
          format: m.format || 'MD1',
          team1Id: m.team1Id || m.team1id,
          team2Id: m.team2Id || m.team2id,
          team1Score: m.team1Score !== undefined ? m.team1Score : (m.team1score || 0),
          team2Score: m.team2Score !== undefined ? m.team2Score : (m.team2score || 0),
          winnerTeamId: m.winnerTeamId || m.winnerteamid,
          status: m.status || 'finished',
          date: m.date || new Date().toISOString(),
          maps: Array.isArray(maps) ? maps : []
        };
      }) : [];

      const remoteStats: PlayerStats[] = Array.isArray(remoteStatsRes) ? remoteStatsRes.map((s: any) => ({
        id: s.id,
        playerId: s.playerId || s.playerid,
        seasonId: s.seasonId || s.seasonid,
        matches: s.matches || 0,
        kills: s.kills || 0,
        deaths: s.deaths || 0,
        assists: s.assists || 0,
        damage: s.damage || 0,
        hsPercent: s.hsPercent !== undefined ? s.hsPercent : (s.hspercent || 0)
      })) : [];

      const remoteLegacy: MatchRecord[] = Array.isArray(remoteLegacyRes) ? remoteLegacyRes.map((l: any) => {
        let pl = l.players;
        if (typeof pl === 'string') {
          try { pl = JSON.parse(pl); } catch (e) { pl = []; }
        }
        return {
          id: l.id,
          seasonId: l.seasonId || l.seasonid,
          map: l.map || 'Mirage',
          team1Name: l.team1Name || l.team1name || 'Time 1',
          team2Name: l.team2Name || l.team2name || 'Time 2',
          team1Score: l.team1Score !== undefined ? l.team1Score : (l.team1score || 0),
          team2Score: l.team2Score !== undefined ? l.team2Score : (l.team2score || 0),
          winningTeam: l.winningTeam || l.winningteam || 'Time 1',
          date: l.date || new Date().toISOString(),
          players: Array.isArray(pl) ? pl : []
        };
      }) : [];

      // 3. Mescla bi-direcional (Local + Remoto por ID)
      const mergeById = <T extends { id: string }>(remoteArr: T[], localArr: T[]): T[] => {
        const map = new Map<string, T>();
        remoteArr.forEach(item => map.set(item.id, item));
        localArr.forEach(item => {
          const existing = map.get(item.id);
          if (!existing) {
            map.set(item.id, item);
            return;
          }
          const merged: Record<string, any> = { ...existing };
          for (const key of Object.keys(item)) {
            const val = (item as any)[key];
            if (val !== undefined) {
              merged[key] = val;
            }
          }
          map.set(item.id, merged as T);
        });
        return Array.from(map.values());
      };

      const localPlayers = players.length > 0 ? players : JSON.parse(localStorage.getItem(STORAGE_KEYS.PLAYERS) || '[]');
      const localChamps = championships.length > 0 ? championships : JSON.parse(localStorage.getItem(STORAGE_KEYS.CHAMPIONSHIPS) || '[]');
      const localTeams = teams.length > 0 ? teams : JSON.parse(localStorage.getItem(STORAGE_KEYS.TEAMS) || '[]');
      const localMatches = championshipMatches.length > 0 ? championshipMatches : JSON.parse(localStorage.getItem(STORAGE_KEYS.CHAMPIONSHIP_MATCHES) || '[]');
      const localStats = stats.length > 0 ? stats : JSON.parse(localStorage.getItem(STORAGE_KEYS.STATS) || '[]');
      const localLegacy = matches.length > 0 ? matches : JSON.parse(localStorage.getItem(STORAGE_KEYS.LEGACY_MATCHES) || '[]');

      const finalPlayers = mergeById(remotePlayers, localPlayers);
      const finalChamps = mergeById(remoteChamps, localChamps);
      const finalTeams = mergeById(remoteTeams, localTeams);
      finalTeams.forEach(t => {
        if (t.coach !== undefined || (t.customTrophies && t.customTrophies.length > 0) || t.iglPlayerId !== undefined) {
          saveTeamMeta(t.id, t.tag, t.coach, t.customTrophies, t.iglPlayerId);
        }
      });
      const finalMatches = mergeById(remoteMatches, localMatches);
      const finalStats = mergeById(remoteStats, localStats);
      const finalLegacy = mergeById(remoteLegacy, localLegacy);

      // 4. Salva o conjunto unificado no LocalStorage do navegador
      localStorage.setItem(STORAGE_KEYS.PLAYERS, JSON.stringify(finalPlayers));
      localStorage.setItem(STORAGE_KEYS.CHAMPIONSHIPS, JSON.stringify(finalChamps));
      localStorage.setItem(STORAGE_KEYS.TEAMS, JSON.stringify(finalTeams));
      localStorage.setItem(STORAGE_KEYS.CHAMPIONSHIP_MATCHES, JSON.stringify(finalMatches));
      localStorage.setItem(STORAGE_KEYS.STATS, JSON.stringify(finalStats));
      localStorage.setItem(STORAGE_KEYS.LEGACY_MATCHES, JSON.stringify(finalLegacy));

      // 5. Envia o conjunto unificado devidamente sanitizado para o Supabase (Upsert)
      if (finalPlayers.length > 0) {
        const payload = finalPlayers.map(p => ({
          id: p.id,
          nick: p.nick,
          steamUrl: p.steamUrl || null,
          avatarUrl: p.avatarUrl || null
        }));
        const res = await supabaseFetch('players', 'POST', payload);
        if (res !== null) syncedCount.players = finalPlayers.length;
        else errors.push('players');
      }

      if (finalChamps.length > 0) {
        const champPayload = finalChamps.map(c => ({
          id: c.id,
          name: c.name,
          description: c.description || null,
          defaultFormat: c.defaultFormat || 'MD3',
          status: c.status || 'ongoing',
          startDate: c.startDate || null,
          endDate: c.endDate || null,
          winnerTeamId: c.winnerTeamId || null,
          bannerUrl: c.bannerUrl || null
        }));
        const res = await supabaseFetch('championships', 'POST', champPayload);
        await supabaseFetch('seasons', 'POST', finalChamps.map(c => ({ id: c.id, name: c.name })));
        if (res !== null) syncedCount.championships = finalChamps.length;
        else errors.push('championships');
      }

      if (finalTeams.length > 0) {
        const teamPayload = finalTeams.map(t => ({
          id: t.id,
          championshipId: t.championshipId || null,
          name: t.name,
          tag: t.tag || t.name.slice(0, 3).toUpperCase(),
          color: t.color || '#3b82f6',
          logoUrl: t.logoUrl || null,
          isGlobal: t.isGlobal === true || !t.championshipId,
          playerIds: Array.isArray(t.playerIds) ? t.playerIds : []
        }));
        const [res, metaSynced] = await Promise.all([
          supabaseFetch('teams', 'POST', teamPayload),
          pushCloudTeamMetaMap(getStoredTeamMetaMap())
        ]);
        if (res !== null && metaSynced) syncedCount.teams = finalTeams.length;
        else if (res !== null) syncedCount.teams = finalTeams.length;
        else errors.push('teams');
      } else {
        await pushCloudTeamMetaMap(getStoredTeamMetaMap());
      }

      if (finalMatches.length > 0) {
        const matchPayload = finalMatches.map(m => ({
          id: m.id,
          championshipId: m.championshipId,
          stage: m.stage || 'Fase de Grupos',
          format: m.format || 'MD1',
          team1Id: m.team1Id,
          team2Id: m.team2Id,
          team1Score: m.team1Score || 0,
          team2Score: m.team2Score || 0,
          winnerTeamId: m.winnerTeamId || null,
          status: m.status || 'scheduled',
          date: m.date || new Date().toISOString(),
          maps: Array.isArray(m.maps) ? m.maps : []
        }));
        const res = await supabaseFetch('championship_matches', 'POST', matchPayload);
        if (res !== null) syncedCount.matches = finalMatches.length;
        else errors.push('championship_matches');
      }

      if (finalStats.length > 0) {
        const statPayload = finalStats.map(s => ({
          id: s.id,
          playerId: s.playerId,
          seasonId: s.seasonId,
          matches: s.matches || 0,
          kills: s.kills || 0,
          deaths: s.deaths || 0,
          assists: s.assists || 0,
          damage: s.damage || 0,
          hsPercent: s.hsPercent || 0
        }));
        const res = await supabaseFetch('stats', 'POST', statPayload);
        if (res !== null) syncedCount.stats = finalStats.length;
        else errors.push('stats');
      }

      if (finalLegacy.length > 0) {
        const legacyPayload = finalLegacy.map(m => ({
          id: m.id,
          seasonId: m.seasonId || null,
          map: m.map || 'Mirage',
          team1Name: m.team1Name || 'Time 1',
          team2Name: m.team2Name || 'Time 2',
          team1Score: m.team1Score || 0,
          team2Score: m.team2Score || 0,
          winningTeam: m.winningTeam || 'Time 1',
          date: m.date || new Date().toISOString(),
          players: Array.isArray(m.players) ? m.players : []
        }));
        const res = await supabaseFetch('matches', 'POST', legacyPayload);
        if (res !== null) syncedCount.legacyMatches = finalLegacy.length;
      }

      const mergedData = {
        players: finalPlayers,
        championships: finalChamps,
        teams: finalTeams,
        championshipMatches: finalMatches,
        stats: finalStats,
        legacyMatches: finalLegacy
      };

      if (errors.length > 0) {
        return {
          success: false,
          message: `Sincronização parcial realizada. Falha ao salvar nas tabelas: ${errors.join(', ')}. As tabelas restantes e os dados locais foram sincronizados.`,
          syncedCount,
          errors,
          mergedData
        };
      }

      return {
        success: true,
        message: `Sincronização com a Nuvem concluída com sucesso! ${syncedCount.teams} times, ${syncedCount.players} jogadores, ${syncedCount.championships} campeonatos e ${syncedCount.matches} confrontos estão 100% atualizados no Supabase.`,
        syncedCount,
        mergedData
      };
    } catch (e: any) {
      console.warn("Falha na sincronização com a nuvem:", e);
      return {
        success: false,
        message: `Erro na comunicação com a nuvem: ${e?.message || 'Falha de rede'}. Seus dados locais permanecem salvos em cache.`,
        syncedCount,
        errors: [e?.message || 'Erro inesperado']
      };
    }
  },

  async clearDatabase(): Promise<void> {
    localStorage.setItem(STORAGE_KEYS.INIT_FLAG, 'true');
    localStorage.setItem(STORAGE_KEYS.PLAYERS, '[]');
    localStorage.setItem(STORAGE_KEYS.CHAMPIONSHIPS, '[]');
    localStorage.setItem(STORAGE_KEYS.TEAMS, '[]');
    localStorage.setItem(STORAGE_KEYS.CHAMPIONSHIP_MATCHES, '[]');
    localStorage.setItem(STORAGE_KEYS.STATS, '[]');
    localStorage.setItem(STORAGE_KEYS.LEGACY_MATCHES, '[]');
    localStorage.removeItem(STORAGE_KEYS.TEAM_EXTRA_META);

    if (this.isCloudEnabled()) {
      try {
        await supabaseFetch('championship_matches', 'DELETE');
        await supabaseFetch('teams', 'DELETE');
        await supabaseFetch('stats', 'DELETE');
        await supabaseFetch('matches', 'DELETE');
        await supabaseFetch('players', 'DELETE');
        await supabaseFetch('championships', 'DELETE');
        await supabaseFetch('seasons', 'DELETE');
      } catch (e) {}
    }
  },

  // ----------------------------------------------------
  // DIAGNÓSTICO E CRIAÇÃO DAS TABELAS NO SUPABASE / SQL
  // ----------------------------------------------------
  async checkTablesStatus(): Promise<Record<string, { exists: boolean; count?: number; error?: string }>> {
    const tableNames = ['players', 'championships', 'seasons', 'teams', 'championship_matches', 'stats', 'matches'];
    const results: Record<string, { exists: boolean; count?: number; error?: string }> = {};

    if (!this.isCloudEnabled()) {
      tableNames.forEach(t => {
        results[t] = { exists: false, error: 'Conexão nuvem não configurada' };
      });
      return results;
    }

    for (const table of tableNames) {
      try {
        const res = await supabaseFetch(table, 'GET', null, '?select=id&limit=1');
        if (res !== null && Array.isArray(res)) {
          results[table] = { exists: true, count: res.length };
        } else {
          results[table] = { exists: false, error: 'Tabela não encontrada no banco' };
        }
      } catch (err: any) {
        results[table] = { exists: false, error: err?.message || 'Erro ao conectar' };
      }
    }

    return results;
  },

  async seedAllTablesToCloud(): Promise<{ success: boolean; message: string }> {
    if (!this.isCloudEnabled()) {
      return { success: false, message: 'Supabase URL e Anon Key não estão configurados.' };
    }

    try {
      const players = await this.getPlayers();
      const championships = await this.getChampionships();
      const teams = await this.getTeams();
      const matches = await this.getChampionshipMatches();
      const stats = await this.getStats();

      const res = await this.syncDatabase(players, championships, stats, teams, matches, []);
      return { success: res.success, message: res.message };
    } catch (e: any) {
      return { success: false, message: `Erro ao povoar tabelas: ${e?.message || 'Falha na requisição'}` };
    }
  }
};

export const SYSTEM_DATABASE_SCHEMA_SQL = `-- SCRIPT SQL: CRIAÇÃO DE TODAS AS TABELAS DO BANCO DE DADOS (SUPABASE / POSTGRESQL)
-- Cole e execute este script no "SQL Editor" do seu painel Supabase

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

-- 3. TABELA DE TEMPORADAS / SEASONS (COMPATIBILIDADE)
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

-- 7. TABELA DE PARTIDAS LEGADAS / MAPAS (MATCHES)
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

-- ÍNDICES DE PERFORMANCE
CREATE INDEX IF NOT EXISTS idx_teams_champ ON public.teams ("championshipId");
CREATE INDEX IF NOT EXISTS idx_matches_champ ON public.championship_matches ("championshipId");
CREATE INDEX IF NOT EXISTS idx_matches_teams ON public.championship_matches ("team1Id", "team2Id");
CREATE INDEX IF NOT EXISTS idx_stats_player ON public.stats ("playerId");
CREATE INDEX IF NOT EXISTS idx_stats_season ON public.stats ("seasonId");

-- PERMISSÕES DE ACESSO (ROW LEVEL SECURITY)
ALTER TABLE public.players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.championships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seasons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.championship_matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;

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
`;

