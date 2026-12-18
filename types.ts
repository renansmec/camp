
export interface Player {
  id: string;
  nick: string;
  steamUrl?: string;
  avatarUrl?: string;
}

export type MatchFormat = 'MD1' | 'MD3' | 'MD5';
export type ChampionshipStatus = 'upcoming' | 'ongoing' | 'finished';
export type MatchStatus = 'scheduled' | 'live' | 'finished';

export interface Championship {
  id: string;
  name: string;
  description?: string;
  defaultFormat: MatchFormat;
  status: ChampionshipStatus;
  startDate?: string;
  endDate?: string;
  winnerTeamId?: string;
  bannerUrl?: string;
}

// Compatibilidade retroativa: Season é um Championship
export type Season = Championship;

export interface CustomTrophy {
  id: string;
  title: string;
  icon?: string;
  event?: string;
  date?: string;
}

export interface PlayerTransfer {
  id: string;
  playerId: string;
  playerNick?: string;
  playerAvatarUrl?: string;
  fromTeamId?: string | null; // null se estava sem time (Agente Livre)
  fromTeamName?: string | null;
  fromTeamTag?: string | null;
  toTeamId?: string | null; // null se foi dispensado / ficou sem time
  toTeamName?: string | null;
  toTeamTag?: string | null;
  date: string; // ISO string da transferência
  type: 'joined' | 'left' | 'transferred';
  reason?: string;
}

export interface ChampionshipTeam {
  id: string;
  championshipId?: string; // Opcional para times globais do sistema
  name: string;
  tag: string;
  color?: string;
  logoUrl?: string;
  playerIds: string[]; // IDs de jogadores já cadastrados no sistema
  isGlobal?: boolean;
  coach?: string;
  iglPlayerId?: string;
  customTrophies?: CustomTrophy[];
}

export type Team = ChampionshipTeam;

export interface MatchMapPlayerStat {
  playerId: string;
  nick: string;
  team: 'team1' | 'team2';
  kills: number;
  deaths: number;
  assists: number;
  damage: number;
  hsPercent: number;
}

export interface MatchMapGame {
  mapNumber: number; // 1, 2, 3, 4, 5
  mapName: string;
  team1Score: number;
  team2Score: number;
  winningTeam: 'team1' | 'team2';
  date?: string;
  players: MatchMapPlayerStat[];
}

export interface ChampionshipMatch {
  id: string;
  championshipId: string;
  stage: string; // ex: "Fase de Grupos", "Quartas de Final", "Semifinal", "Grande Final"
  format: MatchFormat; // 'MD1' | 'MD3' | 'MD5'
  team1Id: string;
  team2Id: string;
  team1Score: number; // Mapas vencidos na série (ex: 2)
  team2Score: number; // Mapas vencidos na série (ex: 1)
  winnerTeamId?: string;
  status: MatchStatus; // 'scheduled' | 'live' | 'finished'
  date: string;
  maps: MatchMapGame[];
}

export interface PlayerStats {
  id: string;
  playerId: string;
  seasonId: string; // campeonato ID
  matches: number;
  kills: number;
  deaths: number;
  assists: number;
  damage: number;
  hsPercent?: number;
}

export interface FullRankingEntry extends PlayerStats {
  nick: string;
  avatarUrl?: string;
  steamUrl?: string;
  kd: number;
  damagePerMatch: number;
  trend?: number;
}

export type ViewType = 
  | 'championships' 
  | 'championship_detail' 
  | 'match_detail' 
  | 'teams'
  | 'team_profile'
  | 'ranking' 
  | 'admin' 
  | 'balancer' 
  | 'skins' 
  | 'history' 
  | 'profile';

export type UserRole = 'master' | 'editor' | null;

export interface ExtractedMatchData {
  map: string;
  team1Name: string;
  team2Name: string;
  team1Score: number;
  team2Score: number;
  winningTeam: string;
  players: {
    nick: string;
    team: 'team1' | 'team2';
    kills: number;
    deaths: number;
    assists: number;
    damage: number;
    hsPercent: number;
  }[];
}

export interface MatchRecord {
  id: string;
  seasonId: string;
  map: string;
  team1Name: string;
  team2Name: string;
  team1Score: number;
  team2Score: number;
  winningTeam: string;
  date: string;
  players: {
    playerId: string;
    nick: string;
    team?: 'team1' | 'team2';
    kills: number;
    deaths: number;
    assists: number;
    damage: number;
    hsPercent: number;
  }[];
}

export interface PlayerTransfer {
  id: string;
  playerId: string;
  playerNick?: string;
  playerAvatarUrl?: string;
  fromTeamId?: string | null;
  fromTeamName?: string | null;
  fromTeamTag?: string | null;
  toTeamId?: string | null;
  toTeamName?: string | null;
  toTeamTag?: string | null;
  date: string;
  type: 'joined' | 'left' | 'transferred' | 'benched';
  isBenchFrom?: boolean;
  isBenchTo?: boolean;
  reason?: string;
}
