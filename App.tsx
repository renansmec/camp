import React, { useState, useEffect, useMemo } from 'react';
import { 
  ViewType, 
  Player, 
  Championship, 
  ChampionshipTeam, 
  ChampionshipMatch, 
  MatchMapGame, 
  PlayerStats, 
  FullRankingEntry, 
  MatchRecord,
  PlayerTransfer
} from './types';
import RankingTable from './components/RankingTable';
import AdminPanel from './components/AdminPanel';
import TeamBalancer from './components/TeamBalancer';
import MatchHistory from './components/MatchHistory';
import PlayerProfile from './components/PlayerProfile';
import ChampionshipsHub from './components/ChampionshipsHub';
import ChampionshipDetail from './components/ChampionshipDetail';
import MatchDetailPage from './components/MatchDetailPage';
import TeamsList from './components/TeamsList';
import TeamProfile from './components/TeamProfile';
import { db } from './services/databaseService';
import { getRankingInsights } from './services/geminiService';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';

const ADMIN_PASSWORD = "x5admin2024";

const App: React.FC = () => {
  const [view, setView] = useState<ViewType>('championships');
  const [previousView, setPreviousView] = useState<ViewType>('teams');
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [selectedTeamKey, setSelectedTeamKey] = useState<string | null>(null);
  const [selectedChampionshipId, setSelectedChampionshipId] = useState<string>('');
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const [initialFeedMatchId, setInitialFeedMatchId] = useState<string | undefined>(undefined);
  const [initialFeedMapNumber, setInitialFeedMapNumber] = useState<number | undefined>(undefined);

  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState<boolean>(() => {
    return sessionStorage.getItem('x5_is_admin') === 'true';
  });
  
  const [players, setPlayers] = useState<Player[]>([]);
  const [championships, setChampionships] = useState<Championship[]>([]);
  const [teams, setTeams] = useState<ChampionshipTeam[]>([]);
  const [championshipMatches, setChampionshipMatches] = useState<ChampionshipMatch[]>([]);
  const [stats, setStats] = useState<PlayerStats[]>([]);
  const [legacyMatches, setLegacyMatches] = useState<MatchRecord[]>([]);
  const [transfers, setTransfers] = useState<PlayerTransfer[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [aiInsight, setAiInsight] = useState<string>('');
  const [loadingAi, setLoadingAi] = useState(false);
  const [adminPasswordInput, setAdminPasswordInput] = useState('');
  const [loginError, setLoginError] = useState(false);
  const [cloudError, setCloudError] = useState<string>('');
  const [cloudSyncToast, setCloudSyncToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Busca dados automaticamente ao carregar
  const fetchData = async () => {
    setIsLoading(true);
    setCloudError('');

    try {
      const [
        loadedPlayers, 
        loadedChampionships, 
        loadedTeams, 
        loadedChampMatches, 
        loadedStats, 
        loadedLegacyMatches,
        loadedTransfers
      ] = await Promise.all([
        db.getPlayers(),
        db.getChampionships(),
        db.getTeams(),
        db.getChampionshipMatches(),
        db.getStats(),
        db.getMatches(),
        db.getTransfers()
      ]);

      setPlayers(loadedPlayers || []);
      setChampionships(loadedChampionships || []);
      setTeams(loadedTeams || []);
      setChampionshipMatches(loadedChampMatches || []);
      setStats(loadedStats || []);
      setLegacyMatches(loadedLegacyMatches || []);
      setTransfers(loadedTransfers || []);

      if (loadedChampionships && loadedChampionships.length > 0 && !selectedChampionshipId) {
        setSelectedChampionshipId(loadedChampionships[0].id);
      }
    } catch (error) {
      console.error("Erro ao buscar dados:", error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleAdminLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (adminPasswordInput === ADMIN_PASSWORD) {
      setIsAdminAuthenticated(true);
      sessionStorage.setItem('x5_is_admin', 'true');
      setLoginError(false);
      setAdminPasswordInput('');
    } else {
      setLoginError(true);
    }
  };

  const handleResetData = async () => {
    setIsLoading(true);
    await db.clearDatabase();
    setPlayers([]);
    setChampionships([]);
    setTeams([]);
    setChampionshipMatches([]);
    setStats([]);
    setLegacyMatches([]);
    setSelectedChampionshipId('');
    setSelectedMatchId(null);
    setIsLoading(false);
  };

  // Ranking geral calculado para o campeonato selecionado (somente jogadores em times do campeonato)
  const currentRanking: FullRankingEntry[] = useMemo(() => {
    if (!selectedChampionshipId) return [];

    const champTeams = teams.filter(t => t.championshipId === selectedChampionshipId);
    const champPlayerIds = new Set<string>();
    champTeams.forEach(t => {
      t.playerIds?.forEach(pid => champPlayerIds.add(pid));
    });

    const seasonStats = stats.filter(s => s.seasonId === selectedChampionshipId);

    return players
      .filter(player => champPlayerIds.has(player.id))
      .map(player => {
        const s = seasonStats.find(st => st.playerId === player.id);
        const matches = s?.matches || 0;
        const kills = s?.kills || 0;
        const deaths = s?.deaths || 0;
        const assists = s?.assists || 0;
        const damage = s?.damage || 0;
        const hsPercent = s?.hsPercent || 0;
        const kdValue = deaths === 0 ? kills : kills / deaths;

        return {
          id: s?.id || `empty_${selectedChampionshipId}_${player.id}`,
          playerId: player.id,
          seasonId: selectedChampionshipId,
          matches,
          kills,
          deaths,
          assists,
          damage,
          hsPercent,
          nick: player.nick || 'Desconhecido',
          avatarUrl: player.avatarUrl,
          steamUrl: player.steamUrl,
          kd: kdValue,
          damagePerMatch: matches === 0 ? 0 : damage / matches,
        };
      })
      .sort((a, b) => {
        if (b.kd !== a.kd) return b.kd - a.kd;
        if (b.kills !== a.kills) return b.kills - a.kills;
        if (b.matches !== a.matches) return b.matches - a.matches;
        return a.nick.localeCompare(b.nick);
      });
  }, [stats, selectedChampionshipId, players, teams]);

  // Handlers para Jogadores
  const handleAddPlayer = async (nick: string, steamUrl?: string, avatarUrl?: string) => {
    const newPlayer: Player = { id: `p_${Date.now()}`, nick, steamUrl, avatarUrl };
    setPlayers(prev => [...prev, newPlayer]);
    await db.savePlayer(newPlayer);
  };
  
  const handleEditPlayer = async (id: string, newNick: string, steamUrl?: string, avatarUrl?: string) => {
    const updated = { id, nick: newNick, steamUrl, avatarUrl };
    setPlayers(prev => prev.map(p => p.id === id ? updated : p));
    await db.savePlayer(updated);
  };
  
  const handleDeletePlayer = async (id: string) => {
    const affectedTeams = teams
      .filter(t => (t.playerIds || []).includes(id) || t.iglPlayerId === id)
      .map(t => ({
        ...t,
        playerIds: (t.playerIds || []).filter(pid => pid !== id),
        iglPlayerId: t.iglPlayerId === id ? '' : t.iglPlayerId
      }));
    setPlayers(prev => prev.filter(p => p.id !== id));
    setStats(prev => prev.filter(s => s.playerId !== id));
    setTeams(prev => prev.map(t => {
      const updated = affectedTeams.find(at => at.id === t.id);
      return updated || t;
    }));
    if (affectedTeams.length > 0) {
      await db.saveTeams(affectedTeams);
    }
    await db.deletePlayer(id);
  };

  // Handlers para Campeonatos
  const handleAddChampionship = async (champData: Omit<Championship, 'id'>) => {
    const id = `champ_${Date.now()}`;
    const newChamp: Championship = { id, ...champData };
    setChampionships(prev => [newChamp, ...prev]);
    if (!selectedChampionshipId) setSelectedChampionshipId(id);
    await db.saveChampionship(newChamp);
  };

  const handleEditChampionship = async (id: string, changes: Partial<Championship>) => {
    setChampionships(prev => prev.map(c => {
      if (c.id === id) {
        const updated = { ...c, ...changes };
        db.saveChampionship(updated);
        return updated;
      }
      return c;
    }));
  };

  const handleDeleteChampionship = async (id: string) => {
    const remainingChamps = championships.filter(c => c.id !== id);
    setChampionships(remainingChamps);
    setTeams(prev => prev.filter(t => t.championshipId !== id));
    setChampionshipMatches(prev => prev.filter(m => m.championshipId !== id));
    setStats(prev => prev.filter(s => s.seasonId !== id));
    if (selectedChampionshipId === id) {
      setSelectedChampionshipId(remainingChamps.length > 0 ? remainingChamps[0].id : '');
    }
    await db.deleteChampionship(id);
  };

  // Handlers para Times
  const handleAddTeam = async (teamData: Omit<ChampionshipTeam, 'id'>) => {
    const id = `team_${Date.now()}`;
    const newTeam: ChampionshipTeam = { id, ...teamData };
    setTeams(prev => [...prev, newTeam]);
    await db.saveTeam(newTeam);
    return newTeam;
  };

  const handleEditTeam = async (id: string, updatedData: Partial<ChampionshipTeam>) => {
    const targetTeam = teams.find(t => t.id === id);
    if (!targetTeam) return;

    const normTag = (targetTeam.tag || targetTeam.name).trim().toUpperCase();
    const sharedMetaUpdates: Partial<ChampionshipTeam> = {};
    if ('iglPlayerId' in updatedData) sharedMetaUpdates.iglPlayerId = updatedData.iglPlayerId;
    if ('coach' in updatedData) sharedMetaUpdates.coach = updatedData.coach;
    if ('customTrophies' in updatedData) sharedMetaUpdates.customTrophies = updatedData.customTrophies;
    const hasSharedMetaUpdate = Object.keys(sharedMetaUpdates).length > 0;

    const modifiedTeams: ChampionshipTeam[] = [];
    const nextTeams = teams.map(t => {
      if (t.id === id) {
        const updated = { ...t, ...updatedData };
        modifiedTeams.push(updated);
        return updated;
      }
      if (hasSharedMetaUpdate && (t.tag || t.name).trim().toUpperCase() === normTag) {
        const updated = { ...t, ...sharedMetaUpdates };
        modifiedTeams.push(updated);
        return updated;
      }
      return t;
    });

    setTeams(nextTeams);
    if (modifiedTeams.length > 0) {
      await db.saveTeams(modifiedTeams);
    }
  };

  const handleDeleteTeam = async (id: string) => {
    setTeams(prev => prev.filter(t => t.id !== id));
    setChampionshipMatches(prev => prev.filter(m => m.team1Id !== id && m.team2Id !== id));
    await db.deleteTeam(id);
  };

  const handleAddPlayerToTeam = async (teamId: string, playerId: string) => {
    const targetTeam = teams.find(t => t.id === teamId);
    if (!targetTeam) return;
    if (targetTeam.playerIds?.includes(playerId)) return;

    const player = players.find(p => p.id === playerId);

    // Encontra todos os times onde o jogador estava escalado anteriormente
    const previousTeams = teams.filter(t => t.id !== teamId && (t.playerIds || []).includes(playerId));
    const previousTeam = previousTeams[0] || null;

    // Atualiza todos os times: remove o jogador de todos os times anteriores e inclui no time de destino
    const updatedTeams = teams.map(t => {
      if (t.id === teamId) {
        const has = (t.playerIds || []).includes(playerId);
        return has ? t : { ...t, playerIds: [...(t.playerIds || []), playerId] };
      }
      if ((t.playerIds || []).includes(playerId)) {
        return {
          ...t,
          playerIds: (t.playerIds || []).filter(pid => pid !== playerId),
          iglPlayerId: t.iglPlayerId === playerId ? '' : t.iglPlayerId
        };
      }
      return t;
    });

    setTeams(updatedTeams);

    const teamsToPersist = updatedTeams.filter(
      t => t.id === teamId || previousTeams.some(prev => prev.id === t.id)
    );
    if (teamsToPersist.length > 0) {
      await db.saveTeams(teamsToPersist);
    }

    // Registra evento de transferência / contratação
    const transferEvent: PlayerTransfer = {
      id: `tr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      playerId,
      playerNick: player?.nick || 'Jogador',
      playerAvatarUrl: player?.avatarUrl,
      fromTeamId: previousTeam ? previousTeam.id : null,
      fromTeamName: previousTeam ? previousTeam.name : 'Sem time (Agente Livre)',
      fromTeamTag: previousTeam ? previousTeam.tag : null,
      toTeamId: targetTeam.id,
      toTeamName: targetTeam.name,
      toTeamTag: targetTeam.tag,
      date: new Date().toISOString().split('T')[0],
      type: previousTeam ? 'transferred' : 'joined',
      reason: previousTeam 
        ? `Transferido de ${previousTeam.name} para ${targetTeam.name}` 
        : `Contratado para a escalação de ${targetTeam.name}`
    };

    setTransfers(prev => [transferEvent, ...prev]);
    await db.saveTransfer(transferEvent);
  };

  const handleRemovePlayerFromTeam = async (teamId: string, playerId: string) => {
    const team = teams.find(t => t.id === teamId);
    if (!team) return;

    const player = players.find(p => p.id === playerId);
    const updatedTeam = {
      ...team,
      playerIds: team.playerIds.filter(pid => pid !== playerId),
      iglPlayerId: team.iglPlayerId === playerId ? '' : team.iglPlayerId
    };
    setTeams(prev => prev.map(t => t.id === teamId ? updatedTeam : t));
    await db.saveTeam(updatedTeam);

    // Registra saída do jogador para "Sem time (Agente Livre)"
    const departureEvent: PlayerTransfer = {
      id: `tr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      playerId,
      playerNick: player?.nick || 'Jogador',
      playerAvatarUrl: player?.avatarUrl,
      fromTeamId: team.id,
      fromTeamName: team.name,
      fromTeamTag: team.tag,
      toTeamId: null,
      toTeamName: 'Sem time (Agente Livre)',
      toTeamTag: null,
      date: new Date().toISOString().split('T')[0],
      type: 'left',
      reason: `Dispensado do time ${team.name} (Agente Livre)`
    };

    setTransfers(prev => [departureEvent, ...prev]);
    await db.saveTransfer(departureEvent);
  };

  const handleTransferPlayer = async (
    playerId: string,
    fromTeamId: string | null,
    toTeamId: string | null,
    reason?: string,
    date?: string
  ) => {
    const player = players.find(p => p.id === playerId);
    const fromTeam = fromTeamId ? teams.find(t => t.id === fromTeamId) : null;
    const toTeam = toTeamId ? teams.find(t => t.id === toTeamId) : null;

    let transferType: 'joined' | 'left' | 'transferred' = 'transferred';
    if (!fromTeam && toTeam) transferType = 'joined';
    else if (fromTeam && !toTeam) transferType = 'left';

    const transferEvent: PlayerTransfer = {
      id: `tr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      playerId,
      playerNick: player?.nick || 'Jogador',
      playerAvatarUrl: player?.avatarUrl,
      fromTeamId: fromTeam?.id || null,
      fromTeamName: fromTeam?.name || 'Sem time (Agente Livre)',
      fromTeamTag: fromTeam?.tag || null,
      toTeamId: toTeam?.id || null,
      toTeamName: toTeam?.name || 'Sem time (Agente Livre)',
      toTeamTag: toTeam?.tag || null,
      date: date || new Date().toISOString().split('T')[0],
      type: transferType,
      reason: reason || (
        transferType === 'joined' ? `Contratado por ${toTeam?.name}` :
        transferType === 'left' ? `Dispensado de ${fromTeam?.name} para Agente Livre` :
        `Transferido de ${fromTeam?.name} para ${toTeam?.name}`
      )
    };

    const otherPrevTeams = toTeamId ? teams.filter(t => t.id !== toTeamId && (t.playerIds || []).includes(playerId)) : (fromTeamId ? teams.filter(t => t.id === fromTeamId) : []);

    const updatedTeams = teams.map(t => {
      if (toTeamId && t.id === toTeamId) {
        const hasPid = (t.playerIds || []).includes(playerId);
        return hasPid ? t : { ...t, playerIds: [...(t.playerIds || []), playerId] };
      }
      if (toTeamId && t.id !== toTeamId && (t.playerIds || []).includes(playerId)) {
        return {
          ...t,
          playerIds: (t.playerIds || []).filter(pid => pid !== playerId),
          iglPlayerId: t.iglPlayerId === playerId ? '' : t.iglPlayerId
        };
      }
      if (!toTeamId && fromTeamId && t.id === fromTeamId) {
        return {
          ...t,
          playerIds: (t.playerIds || []).filter(pid => pid !== playerId),
          iglPlayerId: t.iglPlayerId === playerId ? '' : t.iglPlayerId
        };
      }
      return t;
    });

    setTeams(updatedTeams);
    const teamsToPersist = updatedTeams.filter(
      t => (toTeamId && t.id === toTeamId) || otherPrevTeams.some(prev => prev.id === t.id)
    );
    if (teamsToPersist.length > 0) {
      await db.saveTeams(teamsToPersist);
    }

    setTransfers(prev => [transferEvent, ...prev]);
    await db.saveTransfer(transferEvent);
  };

  const handleDeleteTransfer = async (transferId: string) => {
    setTransfers(prev => prev.filter(t => t.id !== transferId));
    await db.deleteTransfer(transferId);
  };

  // Handlers para Partidas de Campeonato
  const handleAddMatch = async (newMatch: ChampionshipMatch) => {
    setChampionshipMatches(prev => [newMatch, ...prev]);
    await db.saveChampionshipMatch(newMatch);
  };

  const handleAddMatches = async (newMatches: ChampionshipMatch[]) => {
    if (newMatches.length === 0) return;
    setChampionshipMatches(prev => [...newMatches, ...prev]);
    await db.saveMultipleChampionshipMatches(newMatches);
  };

  const handleClearMatchesForChampionship = async (championshipId: string, onlyUnfinished = true) => {
    const toRemove = championshipMatches.filter(m => 
      m.championshipId === championshipId && (!onlyUnfinished || (m.status !== 'finished' && (!m.maps || m.maps.length === 0)))
    );
    if (toRemove.length === 0) return;
    const removeIds = toRemove.map(m => m.id);
    const removeSet = new Set(removeIds);
    setChampionshipMatches(prev => prev.filter(m => !removeSet.has(m.id)));
    await db.deleteMultipleChampionshipMatches(removeIds);
  };

  const handleDeleteMatch = async (id: string) => {
    setChampionshipMatches(prev => prev.filter(m => m.id !== id));
    await db.deleteChampionshipMatch(id);
  };

  // Atualizar/Alimentar mapa de uma partida (via IA ou manual)
  const handleUpdateMatchMap = async (matchId: string, mapGame: MatchMapGame) => {
    const match = championshipMatches.find(m => m.id === matchId);
    if (!match) return;

    const maps = [...(match.maps || [])];
    const existingMapIndex = maps.findIndex(mp => mp.mapNumber === mapGame.mapNumber);
    if (existingMapIndex > -1) {
      maps[existingMapIndex] = mapGame;
    } else {
      maps.push(mapGame);
    }

    // Recalcula o placar da série (ex: 2x1 em MD3)
    let team1Wins = 0;
    let team2Wins = 0;
    maps.forEach(mp => {
      if (mp.winningTeam === 'team1') team1Wins++;
      else if (mp.winningTeam === 'team2') team2Wins++;
    });

    const neededWins = match.format === 'MD1' ? 1 : match.format === 'MD3' ? 2 : 3;
    let newStatus = match.status;
    let winnerTeamId = match.winnerTeamId;

    if (team1Wins >= neededWins) {
      newStatus = 'finished';
      winnerTeamId = match.team1Id;
    } else if (team2Wins >= neededWins) {
      newStatus = 'finished';
      winnerTeamId = match.team2Id;
    } else if (maps.length > 0) {
      newStatus = 'live';
    }

    const updatedMatch: ChampionshipMatch = {
      ...match,
      team1Score: team1Wins,
      team2Score: team2Wins,
      status: newStatus,
      winnerTeamId,
      maps
    };

    setChampionshipMatches(prev => prev.map(m => m.id === matchId ? updatedMatch : m));
    await db.saveChampionshipMatch(updatedMatch);

    // Atualiza estatísticas acumuladas dos jogadores para o campeonato
    const updatedStats = [...stats];
    mapGame.players.forEach(p => {
      const idx = updatedStats.findIndex(s => s.playerId === p.playerId && s.seasonId === match.championshipId);
      if (idx > -1) {
        const cur = updatedStats[idx];
        const newMatches = cur.matches + 1;
        const newHs = Math.round(((cur.hsPercent || 0) * cur.matches + p.hsPercent) / newMatches);
        updatedStats[idx] = {
          ...cur,
          matches: newMatches,
          kills: cur.kills + p.kills,
          deaths: cur.deaths + p.deaths,
          assists: cur.assists + p.assists,
          damage: cur.damage + p.damage,
          hsPercent: newHs
        };
      } else {
        updatedStats.push({
          id: `st_${Date.now()}_${p.playerId}`,
          playerId: p.playerId,
          seasonId: match.championshipId,
          matches: 1,
          kills: p.kills,
          deaths: p.deaths,
          assists: p.assists,
          damage: p.damage,
          hsPercent: p.hsPercent
        });
      }
    });

    setStats(updatedStats);
    await db.saveStats(updatedStats);
  };

  const handleUpdateStats = async (entry: Omit<PlayerStats, 'id'>) => {
    setStats(prev => {
      const newStats = [...prev];
      const idx = newStats.findIndex(s => s.playerId === entry.playerId && s.seasonId === entry.seasonId);
      if (idx > -1) {
        newStats[idx] = { 
          ...newStats[idx], 
          matches: newStats[idx].matches + entry.matches,
          kills: newStats[idx].kills + entry.kills,
          deaths: newStats[idx].deaths + entry.deaths,
          assists: newStats[idx].assists + entry.assists,
          damage: newStats[idx].damage + entry.damage,
          hsPercent: Math.round(((newStats[idx].hsPercent || 0) * newStats[idx].matches + (entry.hsPercent || 0)) / (newStats[idx].matches + entry.matches))
        };
      } else {
        newStats.push({ ...entry, id: `st${Date.now()}_${Math.random().toString(36).substr(2, 9)}` });
      }
      db.saveStats(newStats);
      return newStats;
    });
  };

  const handleOverwriteStats = async (entry: Omit<PlayerStats, 'id'>) => {
    setStats(prev => {
      const newStats = [...prev];
      const idx = newStats.findIndex(s => s.playerId === entry.playerId && s.seasonId === entry.seasonId);
      if (idx > -1) {
        newStats[idx] = { 
          ...newStats[idx], 
          matches: entry.matches,
          kills: entry.kills,
          deaths: entry.deaths,
          assists: entry.assists,
          damage: entry.damage,
          hsPercent: entry.hsPercent
        };
      } else {
        newStats.push({ ...entry, id: `st${Date.now()}_${Math.random().toString(36).substr(2, 9)}` });
      }
      db.saveStats(newStats);
      return newStats;
    });
  };

  const handlePublishToCloud = async () => {
    setCloudSyncToast(null);
    try {
      const res = await db.syncDatabase(players, championships, stats, teams, championshipMatches, legacyMatches);
      if (res.success) {
        setCloudSyncToast({
          type: 'success',
          message: res.message
        });
        if (res.mergedData) {
          if (res.mergedData.players) setPlayers(res.mergedData.players);
          if (res.mergedData.championships) setChampionships(res.mergedData.championships);
          if (res.mergedData.teams) setTeams(res.mergedData.teams);
          if (res.mergedData.championshipMatches) setChampionshipMatches(res.mergedData.championshipMatches);
          if (res.mergedData.stats) setStats(res.mergedData.stats);
          if (res.mergedData.legacyMatches) setLegacyMatches(res.mergedData.legacyMatches);
        }
      } else {
        setCloudSyncToast({
          type: 'error',
          message: res.message
        });
      }
      return res;
    } catch (e: any) {
      setCloudSyncToast({
        type: 'error',
        message: `Erro na sincronização: ${e.message || String(e)}`
      });
      return { success: false, message: e.message || String(e) };
    }
  };

  const generateAICommentary = async () => {
    if (currentRanking.length === 0) return;
    setLoadingAi(true);
    const champName = championships.find(c => c.id === selectedChampionshipId)?.name || 'Campeonato';
    const insight = await getRankingInsights(currentRanking, champName);
    setAiInsight(insight);
    setLoadingAi(false);
  };

  const selectedChampionship = championships.find(c => c.id === selectedChampionshipId);
  const selectedMatch = championshipMatches.find(m => m.id === selectedMatchId);

  const handleOpenPlayerProfile = (playerId: string) => {
    setPreviousView(view);
    setSelectedPlayerId(playerId);
    setView('profile');
  };

  if (isLoading && championships.length === 0 && players.length === 0) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-slate-400 font-gaming">
        <div className="w-12 h-12 border-2 border-purple-500 border-t-transparent rounded-full animate-spin mb-4"></div>
        <p className="text-sm tracking-widest uppercase opacity-50">Carregando...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-20">
      {/* Top Navbar */}
      <header className="sticky top-0 z-50 bg-slate-900/90 backdrop-blur-md border-b border-slate-800 px-6 py-4 shadow-xl">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div 
            className="flex items-center gap-4 cursor-pointer" 
            onClick={() => { setView('championships'); setSelectedMatchId(null); }}
          >
            <div className="w-10 h-10 bg-emerald-600 rounded-lg flex items-center justify-center font-gaming text-2xl font-bold italic shadow-lg bg-gradient-to-r from-purple-700 to-purple-400">
              X5
            </div>
            <div className="hidden sm:block">
              <h1 className="text-xl font-gaming font-bold tracking-tight bg-gradient-to-r from-purple-400 to-blue-400 bg-clip-text text-transparent">
                DOS AMIGOS
              </h1>
            </div>
          </div>
          
          <nav className="flex items-center gap-1.5 sm:gap-2 bg-slate-800/90 p-1 rounded-xl border border-slate-700 overflow-x-auto">
            <button 
              onClick={() => { setView('championships'); setSelectedMatchId(null); }} 
              className={`px-3.5 sm:px-5 py-2 rounded-lg font-bold transition-all text-xs sm:text-sm whitespace-nowrap flex items-center gap-1.5 ${view === 'championships' || view === 'championship_detail' || view === 'match_detail' ? 'bg-purple-600 text-white shadow-lg' : 'text-slate-400 hover:text-slate-200'}`}
            >
              <span>🏆</span> Campeonatos
            </button>
            <button 
              onClick={() => { setView('teams'); setSelectedMatchId(null); setSelectedTeamKey(null); }} 
              className={`px-3.5 sm:px-5 py-2 rounded-lg font-bold transition-all text-xs sm:text-sm whitespace-nowrap flex items-center gap-1.5 ${view === 'teams' || view === 'team_profile' ? 'bg-purple-600 text-white shadow-lg' : 'text-slate-400 hover:text-slate-200'}`}
            >
              <span>🛡️</span> Times Rank
            </button>
            <button 
              onClick={() => { setView('ranking'); setSelectedMatchId(null); }} 
              className={`px-3.5 sm:px-5 py-2 rounded-lg font-bold transition-all text-xs sm:text-sm whitespace-nowrap ${view === 'ranking' ? 'bg-purple-600 text-white shadow-lg' : 'text-slate-400 hover:text-slate-200'}`}
            >
              Player Rank
            </button>
            <button 
              onClick={() => { setView('history'); setSelectedMatchId(null); }} 
              className={`px-3.5 sm:px-5 py-2 rounded-lg font-bold transition-all text-xs sm:text-sm whitespace-nowrap ${view === 'history' ? 'bg-purple-600 text-white shadow-lg' : 'text-slate-400 hover:text-slate-200'}`}
            >
              Histórico
            </button>
            
            <a 
              href="https://x5-gilt.vercel.app/" 
               
              rel="noopener noreferrer" 
              className="px-3.5 sm:px-5 py-2 rounded-lg font-bold transition-all text-xs sm:text-sm whitespace-nowrap text-slate-400 hover:text-slate-200 hover:bg-slate-700/50 flex items-center gap-1"
            >
              Voltar à tabela x5 <span className="text-[10px]">↗</span>
            </a>
            <button 
              onClick={() => { setView('admin'); setSelectedMatchId(null); }} 
              className={`px-3.5 sm:px-5 py-2 rounded-lg font-bold transition-all text-xs sm:text-sm whitespace-nowrap flex items-center gap-1.5 ${view === 'admin' ? 'bg-purple-600 text-white shadow-lg' : 'text-slate-400 hover:text-slate-200'}`}
            >
              <span>⚙️</span> Admin
            </button>
          </nav>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-6 mt-8">
        {cloudError && (
          <div className="bg-red-500/20 border-l-4 border-red-500 p-4 mb-4 rounded-r-lg">
            <p className="text-red-400 font-bold mb-1">⚠️ AVISO DO BANCO DE DADOS:</p>
            <p className="text-white whitespace-pre-wrap font-mono text-xs">{cloudError}</p>
          </div>
        )}

        {cloudSyncToast && (
          <div className={`p-4 mb-6 rounded-2xl border flex items-center justify-between shadow-2xl animate-in slide-in-from-top-3 duration-300 ${
            cloudSyncToast.type === 'success'
              ? 'bg-emerald-950/90 border-emerald-500/50 text-emerald-200'
              : 'bg-rose-950/90 border-rose-500/50 text-rose-200'
          }`}>
            <div className="flex items-center gap-3">
              <span className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm ${
                cloudSyncToast.type === 'success' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'
              }`}>
                {cloudSyncToast.type === 'success' ? '✓' : '⚠️'}
              </span>
              <div>
                <p className="font-bold text-xs">
                  {cloudSyncToast.type === 'success' ? 'Sincronização com o Banco de Dados Nuvem' : 'Aviso de Sincronização'}
                </p>
                <p className="text-xs opacity-90">{cloudSyncToast.message}</p>
              </div>
            </div>
            <button
              onClick={() => setCloudSyncToast(null)}
              className="text-xs opacity-70 hover:opacity-100 font-bold px-2 py-1 rounded-lg hover:bg-white/10 transition-colors"
            >
              ✕
            </button>
          </div>
        )}

        {/* 1. VISÃO: TABELA DE CAMPEONATOS (HUB) */}
        {view === 'championships' && (
          <ChampionshipsHub
            championships={championships}
            teams={teams}
            matches={championshipMatches}
            onSelectChampionship={(id) => {
              setSelectedChampionshipId(id);
              setView('championship_detail');
            }}
            onOpenAdmin={() => setView('admin')}
          />
        )}

        {/* 2. VISÃO: LISTAGEM DE TIMES & LINEUPS NOS CAMPEONATOS (HLTV RANKING) */}
        {view === 'teams' && (
          <TeamsList
            teams={teams}
            championships={championships}
            matches={championshipMatches}
            players={players}
            stats={stats}
            onSelectPlayer={handleOpenPlayerProfile}
            onSelectTeam={(teamKey) => {
              setSelectedTeamKey(teamKey);
              setPreviousView('teams');
              setView('team_profile');
            }}
            onSelectChampionship={(champId) => {
              setSelectedChampionshipId(champId);
              setView('championship_detail');
            }}
            onOpenAdmin={() => setView('admin')}
          />
        )}

        {/* 2.1 VISÃO: PERFIL DA EQUIPE (ESTILO HLTV TEAM PROFILE) */}
        {view === 'team_profile' && selectedTeamKey && (
          <TeamProfile
            teamKey={selectedTeamKey}
            teams={teams}
            championships={championships}
            matches={championshipMatches}
            players={players}
            stats={stats}
            transfers={transfers}
            isAdmin={isAdminAuthenticated}
            onBack={() => {
              setView('teams');
              setSelectedTeamKey(null);
            }}
            onSelectPlayer={handleOpenPlayerProfile}
            onSelectMatch={(matchId) => {
              setSelectedMatchId(matchId);
              setView('match_detail');
            }}
            onSelectChampionship={(champId) => {
              setSelectedChampionshipId(champId);
              setView('championship_detail');
            }}
            onUpdateTeam={handleEditTeam}
            onSelectTeam={(key) => setSelectedTeamKey(key)}
            onOpenAdmin={() => {
              setView('admin');
              setSelectedMatchId(null);
            }}
          />
        )}

        {/* 3. VISÃO: DETALHE DO CAMPEONATO (Classificação, Confrontos, Times, Jogadores) */}
        {view === 'championship_detail' && selectedChampionship && (
          <ChampionshipDetail
            championship={selectedChampionship}
            teams={teams}
            matches={championshipMatches}
            players={players}
            stats={stats}
            onBack={() => setView('championships')}
            onSelectMatch={(matchId) => {
              setSelectedMatchId(matchId);
              setView('match_detail');
            }}
            onSelectPlayer={handleOpenPlayerProfile}
            onSelectTeam={(teamKey) => {
              setSelectedTeamKey(teamKey);
              setPreviousView('championship_detail');
              setView('team_profile');
            }}
            onOpenAdminForMatch={(matchId) => {
              if (matchId) setInitialFeedMatchId(matchId);
              setView('admin');
            }}
            isAdmin={isAdminAuthenticated}
          />
        )}

        {/* 4. VISÃO: PÁGINA SEPARADA DA PARTIDA COM ESTATÍSTICAS DOS TIMES E JOGADORES */}
        {view === 'match_detail' && selectedMatch && (
          <MatchDetailPage
            match={selectedMatch}
            championship={championships.find(c => c.id === selectedMatch.championshipId)}
            teams={teams}
            players={players}
            onBack={() => {
              setSelectedMatchId(null);
              setView('championship_detail');
            }}
            onSelectPlayer={handleOpenPlayerProfile}
            onOpenFeedPrint={(matchId, mapNumber) => {
              setInitialFeedMatchId(matchId);
              if (mapNumber) setInitialFeedMapNumber(mapNumber);
              setView('admin');
            }}
            isAdmin={isAdminAuthenticated}
          />
        )}

        {/* 4. VISÃO: RANKING GERAL */}
        {view === 'ranking' && (
          <div className="space-y-8 animate-in fade-in duration-500">
            <div className="flex flex-col md:flex-row items-center justify-between gap-6">
              <div className="w-full md:w-auto">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-2 block">Selecione o Campeonato</label>
                <select 
                  value={selectedChampionshipId} 
                  onChange={(e) => setSelectedChampionshipId(e.target.value)} 
                  className="w-full md:w-80 bg-slate-900 border border-slate-700 rounded-xl px-4 py-3 font-bold text-slate-200 outline-none focus:ring-2 focus:ring-purple-500 shadow-xl"
                >
                  {championships.map(c => <option key={c.id} value={c.id}>{c.name} ({c.defaultFormat})</option>)}
                  {championships.length === 0 && <option value="">Nenhum campeonato encontrado</option>}
                </select>
              </div>

              <button
                onClick={generateAICommentary}
                disabled={loadingAi || currentRanking.length === 0}
                className="bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs px-5 py-3 rounded-xl transition-all shadow-lg shadow-purple-600/20 flex items-center gap-2 disabled:opacity-50"
              >
                {loadingAi ? (
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                ) : (
                  <span>✨ Gerar Análise com IA</span>
                )}
              </button>
            </div>

            {aiInsight && (
              <div className="bg-slate-900 border border-emerald-500/20 p-6 rounded-2xl shadow-2xl animate-in slide-in-from-top-4">
                <h3 className="text-emerald-400 font-bold mb-2">✨ Insight da IA</h3>
                <div className="text-slate-300 italic whitespace-pre-wrap">{aiInsight}</div>
                <button onClick={() => setAiInsight('')} className="mt-4 text-[10px] text-slate-500 uppercase hover:text-slate-300 underline">Fechar</button>
              </div>
            )}

            {currentRanking.length > 0 ? (
              <div className="space-y-10">
                <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
                  <div className="lg:col-span-3 bg-slate-900/50 p-6 rounded-2xl border border-slate-800 h-[350px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={currentRanking}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                        <XAxis dataKey="nick" stroke="#64748b" fontSize={12} tickLine={false} axisLine={false} />
                        <YAxis stroke="#64748b" fontSize={12} tickLine={false} axisLine={false} />
                        <Tooltip contentStyle={{ backgroundColor: '#0f172a', border: '1px solid #334155', borderRadius: '12px' }} 
                        itemStyle={{ color: '#d6d6d6' }}/>
                        <Bar dataKey="kd" radius={[6, 6, 0, 0]} barSize={40}>
                          {currentRanking.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={entry.kd >= 2.5 ? '#10b981' : entry.kd >= 1.0 ? '#3b82f6' : '#f43f5e'} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="bg-slate-900 border border-slate-800 p-8 rounded-2xl flex flex-col justify-center items-center text-center shadow-xl">
                    <div className="mb-6">
                      <p className="text-slate-500 uppercase text-xs font-bold mb-1">Kills total</p>
                      <p className="text-5xl font-gaming font-bold text-emerald-400">
                        {currentRanking.reduce((acc, curr) => acc + curr.kills, 0)}
                      </p>
                    </div>
                    <div className="w-full h-px bg-slate-800 my-4"></div>
                    <div>
                      <p className="text-slate-500 uppercase text-xs font-bold mb-1">Dano Total</p>
                      <p className="text-3xl font-gaming font-bold text-orange-400">
                        {(currentRanking.reduce((acc, curr) => acc + curr.damage, 0)).toLocaleString('pt-BR')}
                      </p>
                    </div>
                  </div>
                </div>
                <RankingTable 
                  data={currentRanking} 
                  onPlayerClick={handleOpenPlayerProfile} 
                  seasonId={selectedChampionshipId}
                />
              </div>
            ) : (
              <div className="text-center py-32 bg-slate-900/30 border border-slate-800 rounded-3xl border-dashed">
                <p className="text-slate-500 text-lg italic">
                  Nenhum jogador vinculado a times neste campeonato.
                </p>
              </div>
            )}
          </div>
        )}

        {/* 5. VISÃO: HISTÓRICO DE PARTIDAS */}
        {view === 'history' && (
          <MatchHistory 
            matches={legacyMatches} 
            players={players} 
            seasons={championships} 
            selectedSeasonId={selectedChampionshipId} 
          />
        )}

        {/* 6. VISÃO: PERFIL DO JOGADOR */}
        {view === 'profile' && selectedPlayerId && (
          <PlayerProfile 
            playerId={selectedPlayerId}
            players={players}
            stats={stats}
            seasons={championships}
            matches={legacyMatches}
            teams={teams}
            championshipMatches={championshipMatches}
            transfers={transfers}
            initialSeasonId={selectedChampionshipId}
            onClose={() => {
              setView(previousView || 'teams');
              setSelectedPlayerId(null);
            }}
            onSelectPlayer={(newId) => {
              setSelectedPlayerId(newId);
            }}
            onSelectTeam={(teamKey) => {
              setSelectedTeamKey(teamKey);
              setPreviousView('profile');
              setView('team_profile');
            }}
            onSelectChampionship={(champId) => {
              setSelectedChampionshipId(champId);
              setView('championship_detail');
            }}
            onSelectMatch={(matchId) => {
              setSelectedMatchId(matchId);
              setView('match_detail');
            }}
          />
        )}

        {/* 7. VISÃO: SORTEAR TIMES (BALANCER) */}
        {view === 'balancer' && (
          <TeamBalancer players={players} seasons={championships} stats={stats} />
        )}

        {/* 8. VISÃO: ADMIN */}
        {view === 'admin' && (
          !isAdminAuthenticated ? (
            <div className="max-w-md mx-auto mt-20 p-10 bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl animate-in zoom-in-95">
              <h2 className="text-2xl font-gaming font-bold text-center mb-6 text-purple-400">Autenticação Master</h2>
              <form onSubmit={handleAdminLogin} className="space-y-4">
                <input 
                  type="password" 
                  value={adminPasswordInput} 
                  onChange={(e) => { setAdminPasswordInput(e.target.value); setLoginError(false); }} 
                  placeholder="" 
                  className={`w-full bg-slate-800 border ${loginError ? 'border-rose-500' : 'border-slate-700'} rounded-xl px-4 py-4 font-bold text-slate-200 outline-none focus:ring-2 focus:ring-purple-500 transition-all`}
                  autoFocus 
                />
                <button type="submit" className="w-full bg-purple-600 hover:bg-purple-700 py-4 rounded-xl font-bold shadow-lg transition-all">
                  Acessar Painel Master
                </button>
              </form>
            </div>
          ) : (
            <AdminPanel 
              players={players}
              championships={championships}
              teams={teams}
              matches={championshipMatches}
              stats={stats}
              transfers={transfers}
              selectedChampionshipId={selectedChampionshipId}
              setSelectedChampionshipId={setSelectedChampionshipId}
              onAddPlayer={handleAddPlayer}
              onEditPlayer={handleEditPlayer}
              onDeletePlayer={handleDeletePlayer}
              onAddChampionship={handleAddChampionship}
              onEditChampionship={handleEditChampionship}
              onDeleteChampionship={handleDeleteChampionship}
              onAddTeam={handleAddTeam}
              onEditTeam={handleEditTeam}
              onDeleteTeam={handleDeleteTeam}
              onAddPlayerToTeam={handleAddPlayerToTeam}
              onRemovePlayerFromTeam={handleRemovePlayerFromTeam}
              onTransferPlayer={handleTransferPlayer}
              onDeleteTransfer={handleDeleteTransfer}
              onAddMatch={handleAddMatch}
              onAddMatches={handleAddMatches}
              onClearMatches={handleClearMatchesForChampionship}
              onUpdateMatchMap={handleUpdateMatchMap}
              onDeleteMatch={handleDeleteMatch}
              onUpdateStats={handleUpdateStats}
              onOverwriteStats={handleOverwriteStats}
              onResetData={handleResetData}
              onSetView={setView}
              onPublish={handlePublishToCloud}
              initialFeedMatchId={initialFeedMatchId}
              initialFeedMapNumber={initialFeedMapNumber}
            />
          )
        )}
      </main>

      {/* Footer */}
      <footer className="fixed bottom-0 left-0 w-full bg-slate-900/80 backdrop-blur-md border-t border-slate-800/50 py-3 text-center z-40">
        <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest">
          X5 dos Amigos &bull; 
        </p>
      </footer>
    </div>
  );
};

export default App;
