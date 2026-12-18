import { Championship, ChampionshipTeam, ChampionshipMatch, Player } from './types';

export const PATENTES = [
  { name: "Prata 1", image: "prata-1.png" },
  { name: "Prata 2", image: "prata-2.png" },
  { name: "Prata 3", image: "prata-3.png" },
  { name: "Prata 4", image: "prata-4.png" },
  { name: "Prata de Elite", image: "prata-de-elite.png" },
  { name: "Prata de Elite Mestre", image: "prata-de-elite-mestre.png" },
  { name: "Ouro 1", image: "ouro-1.png" },
  { name: "Ouro 2", image: "ouro-2.png" },
  { name: "Ouro 3", image: "ouro-3.png" },
  { name: "Ouro Mestre", image: "ouro-mestre.png" },
  { name: "AK 1", image: "ak-1.png" },
  { name: "AK 2", image: "ak-2.png" },
  { name: "AK Cruzada", image: "ak-cruzada.png" },
  { name: "Xerife", image: "xerife.png" },
  { name: "Águia 1", image: "aguia-1.png" },
  { name: "Águia 2", image: "aguia-2.png" },
  { name: "Supremo", image: "supremo.png" },
  { name: "Global", image: "global.png" }
];

export function getRankFromKD(kd: number): { name: string, index: number, image: string } {
  if (kd >= 2.0) {
    return { ...PATENTES[17], index: 17 };
  }
  
  if (kd < 0) {
    return { ...PATENTES[0], index: 0 };
  }

  const index = Math.floor(kd * 8.5); // 17 / 2 = 8.5
  return { ...PATENTES[index], index };
}

export const DEFAULT_PLAYER_AVATAR = '/assets/aistudio/image_90de2907.png';

export function getPlayerAvatar(avatarUrl?: string | null): string {
  if (avatarUrl && avatarUrl.trim() !== '') {
    return avatarUrl;
  }
  return DEFAULT_PLAYER_AVATAR;
}

export interface TeamChampionshipEdition {
  championship: Championship;
  teamInstance: ChampionshipTeam;
  isChampion: boolean;
  roster: Player[];
  mapsPlayed: number;
  mapsWon: number;
  mapsLost: number;
  seriesPlayed: number;
  seriesWon: number;
  seriesLost: number;
  roundsWon: number;
  roundsLost: number;
}

export interface HLTVTeamRanking {
  key: string;
  rank: number;
  name: string;
  tag: string;
  color: string;
  logoUrl?: string;
  points: number;
  rawScore: number;
  trend: number;
  latestRoster: Player[];
  allPlayerIds: string[];
  editions: TeamChampionshipEdition[];
  totalTrophies: number;
  totalMaps: number;
  totalMapsWon: number;
  totalMapsLost: number;
  totalSeries: number;
  totalSeriesWon: number;
  totalSeriesLost: number;
  finishedChampionshipsCount: number;
  winRate: number;
  iglPlayerId?: string;
}

/**
 * Calcula o Ranking HLTV e a pontuação dos times.
 * REGRA HLTV: A pontuação (HLTV points) só é contabilizada a partir do término de um campeonato (status === 'finished').
 */
export function calculateHLTVTeamRankings(
  teams: ChampionshipTeam[],
  championships: Championship[],
  matches: ChampionshipMatch[],
  players: Player[]
): HLTVTeamRanking[] {
  const groups: Record<string, {
    key: string;
    name: string;
    tag: string;
    color: string;
    logoUrl?: string;
    iglPlayerId?: string;
    editions: TeamChampionshipEdition[];
    allPlayerIds: string[];
    totalTrophies: number;
    // Histórico geral da equipe
    totalMaps: number;
    totalMapsWon: number;
    totalMapsLost: number;
    totalSeries: number;
    totalSeriesWon: number;
    totalSeriesLost: number;
    // Dados exclusivos de campeonatos FINALIZADOS (para pontuação HLTV)
    finishedChampionshipsCount: number;
    finishedTrophies: number;
    finishedSeriesWon: number;
    finishedSeriesLost: number;
    finishedMaps: number;
    finishedMapsWon: number;
    finishedMapsLost: number;
    lastMatchWon: boolean | null;
  }> = {};

  teams.forEach(team => {
    const normKey = (team.tag || team.name).trim().toUpperCase();

    if (!groups[normKey]) {
      groups[normKey] = {
        key: normKey,
        name: team.name,
        tag: team.tag || normKey,
        color: team.color || '#3b82f6',
        logoUrl: team.logoUrl,
        editions: [],
        allPlayerIds: [],
        totalTrophies: 0,
        totalMaps: 0,
        totalMapsWon: 0,
        totalMapsLost: 0,
        totalSeries: 0,
        totalSeriesWon: 0,
        totalSeriesLost: 0,
        finishedChampionshipsCount: 0,
        finishedTrophies: 0,
        finishedSeriesWon: 0,
        finishedSeriesLost: 0,
        finishedMaps: 0,
        finishedMapsWon: 0,
        finishedMapsLost: 0,
        lastMatchWon: null
      };
    }

    const group = groups[normKey];
    if (!group.logoUrl && team.logoUrl) group.logoUrl = team.logoUrl;
    if (!group.color && team.color) group.color = team.color;
    if (team.iglPlayerId !== undefined) group.iglPlayerId = team.iglPlayerId;

    team.playerIds?.forEach(pid => {
      if (!group.allPlayerIds.includes(pid)) {
        group.allPlayerIds.push(pid);
      }
    });

    const champ = championships.find(c => c.id === team.championshipId);
    if (!champ) return;

    // Regra: Campeonato finalizado
    const isFinishedChamp = champ.status === 'finished';
    const isChampion = isFinishedChamp && champ.winnerTeamId === team.id;
    if (isChampion) {
      group.totalTrophies += 1;
    }

    const roster = (team.playerIds || [])
      .map(pid => players.find(p => p.id === pid))
      .filter((p): p is Player => Boolean(p));

    const champMatches = matches.filter(
      m => m.championshipId === champ.id && (m.team1Id === team.id || m.team2Id === team.id)
    );

    let mapsPlayed = 0;
    let mapsWon = 0;
    let mapsLost = 0;
    let seriesPlayed = 0;
    let seriesWon = 0;
    let seriesLost = 0;
    let roundsWon = 0;
    let roundsLost = 0;

    const sortedMatches = [...champMatches].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    sortedMatches.forEach(m => {
      const isTeam1 = m.team1Id === team.id;
      if (m.status === 'finished') {
        seriesPlayed++;
        const wonSeries = (isTeam1 && m.team1Score > m.team2Score) || (!isTeam1 && m.team2Score > m.team1Score);
        if (wonSeries) {
          seriesWon++;
          if (isFinishedChamp) group.lastMatchWon = true;
        } else {
          seriesLost++;
          if (isFinishedChamp) group.lastMatchWon = false;
        }
      }

      m.maps.forEach(map => {
        mapsPlayed++;
        const myScore = isTeam1 ? map.team1Score : map.team2Score;
        const oppScore = isTeam1 ? map.team2Score : map.team1Score;
        roundsWon += myScore;
        roundsLost += oppScore;

        const won = (isTeam1 && map.winningTeam === 'team1') || (!isTeam1 && map.winningTeam === 'team2');
        if (won) mapsWon++;
        else mapsLost++;
      });
    });

    // Registra histórico geral
    group.totalMaps += mapsPlayed;
    group.totalMapsWon += mapsWon;
    group.totalMapsLost += mapsLost;
    group.totalSeries += seriesPlayed;
    group.totalSeriesWon += seriesWon;
    group.totalSeriesLost += seriesLost;

    // Apenas campeonatos FINALIZADOS entram na pontuação dos HLTV points
    if (isFinishedChamp) {
      group.finishedChampionshipsCount += 1;
      if (isChampion) {
        group.finishedTrophies += 1;
      }
      group.finishedSeriesWon += seriesWon;
      group.finishedSeriesLost += seriesLost;
      group.finishedMaps += mapsPlayed;
      group.finishedMapsWon += mapsWon;
      group.finishedMapsLost += mapsLost;
    }

    group.editions.push({
      championship: champ,
      teamInstance: team,
      isChampion,
      roster,
      mapsPlayed,
      mapsWon,
      mapsLost,
      seriesPlayed,
      seriesWon,
      seriesLost,
      roundsWon,
      roundsLost
    });
  });

  // Calcula pontuação bruta de ranking estilo HLTV
  const rawList = Object.values(groups).map(g => {
    g.editions.sort((a, b) => {
      const dateA = a.championship.startDate || '1970';
      const dateB = b.championship.startDate || '1970';
      return dateB.localeCompare(dateA);
    });

    let latestRoster: Player[] = [];
    if (g.editions.length > 0 && g.editions[0].roster.length > 0) {
      latestRoster = g.editions[0].roster;
    } else {
      latestRoster = g.allPlayerIds
        .slice(0, 5)
        .map(pid => players.find(p => p.id === pid))
        .filter((p): p is Player => Boolean(p));
    }

    // REGRA: A pontuação só é contabilizada caso o time tenha participado de campeonato finalizado
    let rawScore = 0;
    if (g.finishedChampionshipsCount > 0) {
      rawScore = 
        (g.finishedTrophies * 350) + 
        (g.finishedSeriesWon * 70) + 
        (g.finishedMapsWon * 25) + 
        (g.finishedChampionshipsCount * 40) +
        Math.round((g.finishedMaps > 0 ? (g.finishedMapsWon / g.finishedMaps) * 100 : 0) * 1.5);
    }

    const winRate = g.totalMaps > 0 ? Math.round((g.totalMapsWon / g.totalMaps) * 100) : 0;

    let trend = 0;
    if (g.lastMatchWon === true) trend = 1;
    else if (g.lastMatchWon === false) trend = -1;

    return {
      key: g.key,
      name: g.name,
      tag: g.tag,
      color: g.color,
      logoUrl: g.logoUrl,
      rawScore,
      points: 0,
      trend,
      latestRoster,
      allPlayerIds: g.allPlayerIds,
      editions: g.editions,
      totalTrophies: g.totalTrophies,
      totalMaps: g.totalMaps,
      totalMapsWon: g.totalMapsWon,
      totalMapsLost: g.totalMapsLost,
      totalSeries: g.totalSeries,
      totalSeriesWon: g.totalSeriesWon,
      totalSeriesLost: g.totalSeriesLost,
      finishedChampionshipsCount: g.finishedChampionshipsCount,
      winRate,
      iglPlayerId: g.editions[0]?.teamInstance.iglPlayerId !== undefined ? g.editions[0].teamInstance.iglPlayerId : g.iglPlayerId
    };
  });

  // Ordena pelo rawScore decrescente. Desempate por troféus, vitórias e nome
  rawList.sort((a, b) => {
    if (b.rawScore !== a.rawScore) return b.rawScore - a.rawScore;
    if (b.totalTrophies !== a.totalTrophies) return b.totalTrophies - a.totalTrophies;
    if (b.totalMapsWon !== a.totalMapsWon) return b.totalMapsWon - a.totalMapsWon;
    return a.name.localeCompare(b.name);
  });

  // Normalização estilo HLTV: o #1 recebe 1000 pontos se tiver rawScore > 0
  const topScore = rawList.length > 0 && rawList[0].rawScore > 0 ? rawList[0].rawScore : 0;

  return rawList.map((item, idx) => {
    const rank = idx + 1;
    let normalizedPoints = 0;
    if (item.rawScore > 0 && topScore > 0) {
      if (idx === 0) {
        normalizedPoints = 1000;
      } else {
        normalizedPoints = Math.max(55, Math.round((item.rawScore / topScore) * 1000));
      }
    } else {
      normalizedPoints = 0;
    }

    return {
      ...item,
      rank,
      points: normalizedPoints
    };
  });
}
