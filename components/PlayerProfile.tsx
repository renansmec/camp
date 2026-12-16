import React, { useMemo, useState, useEffect } from 'react';
import { Player, MatchRecord, PlayerStats, Championship, ChampionshipTeam, ChampionshipMatch, PlayerTransfer } from '../types';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { getPlayerAvatar } from '../utils';

interface PlayerProfileProps {
  playerId: string | null;
  players: Player[];
  seasons: Championship[]; // Campeonatos
  stats: PlayerStats[];
  matches: MatchRecord[];
  teams?: ChampionshipTeam[];
  championshipMatches?: ChampionshipMatch[];
  transfers?: PlayerTransfer[];
  initialSeasonId?: string;
  onClose: () => void;
  onSelectPlayer?: (playerId: string) => void;
  onSelectTeam?: (teamKey: string) => void;
  onSelectMatch?: (matchId: string) => void;
  onSelectChampionship?: (championshipId: string) => void;
}

export const PlayerProfile: React.FC<PlayerProfileProps> = ({ 
  playerId, 
  players, 
  seasons: championships, 
  stats, 
  matches: legacyMatches, 
  teams = [],
  championshipMatches = [],
  transfers = [],
  initialSeasonId, 
  onClose,
  onSelectPlayer,
  onSelectTeam,
  onSelectMatch,
  onSelectChampionship
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'teams_history' | 'matches' | 'trophies'>('overview');
  const [selectedChampFilter, setSelectedChampFilter] = useState<string>('all');
  const [fetchedAvatar, setFetchedAvatar] = useState<string | null>(null);
  
  const player = players.find(p => p.id === playerId);
  
  useEffect(() => {
    setFetchedAvatar(null);
    if (player && player.steamUrl) {
      let targetUrl = player.steamUrl.trim();
      if (!targetUrl.startsWith('http')) {
        targetUrl = 'https://' + targetUrl;
      }
      
      const proxies = [
        `https://api.allorigins.win/get?url=${encodeURIComponent(targetUrl)}`,
        `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(targetUrl)}`
      ];

      for (const proxy of proxies) {
        fetch(proxy)
          .then(res => {
            if (proxy.includes('allorigins')) return res.json().then(d => d?.contents || '');
            return res.text();
          })
          .then(html => {
            if (html) {
              const match = html.match(/<meta\s+property="og:image"\s+content="([^"]+)"/i) ||
                            html.match(/<link\s+rel="image_src"\s+href="([^"]+)"/i) ||
                            html.match(/<img[^>]+class="playerAvatar[^>]+src="([^"]+)"/i);
              if (match && match[1]) {
                setFetchedAvatar(match[1]);
              }
            }
          })
          .catch(() => {});
      }
    }
  }, [player?.steamUrl, player?.id]);

  // Se jogador não existir
  if (!player) return null;

  const displayAvatar = fetchedAvatar || player.avatarUrl;

  // -------------------------------------------------------------------------
  // 1. HISTÓRICO DE CONQUISTAS (CAMPEONATOS GANHOS / TROFÉUS 🏆)
  // -------------------------------------------------------------------------
  const trophies = useMemo(() => {
    const list: {
      championship: Championship;
      team: ChampionshipTeam;
      date: string;
      formattedDate: string;
    }[] = [];

    championships.forEach(champ => {
      if (champ.status === 'finished' && champ.winnerTeamId) {
        // Encontra o time campeão
        const winningTeam = teams.find(t => t.id === champ.winnerTeamId);
        if (!winningTeam) return;

        // Todas as instâncias da equipe campeã (por id ou mesma tag/nome)
        const winTag = (winningTeam.tag || winningTeam.name).trim().toUpperCase();
        const winTeamInstances = teams.filter(
          t => t.id === champ.winnerTeamId || (t.tag || t.name).trim().toUpperCase() === winTag
        );

        // O jogador estava na escalação da equipe campeã?
        const isInRoster = winTeamInstances.some(t => t.playerIds && t.playerIds.includes(player.id));

        // Ou disputou partidas defendendo a equipe campeã neste campeonato?
        const playedForWinner = championshipMatches.some(m => {
          if (m.championshipId !== champ.id) return false;
          const isWinnerMatch = winTeamInstances.some(wt => wt.id === m.team1Id || wt.id === m.team2Id);
          if (!isWinnerMatch) return false;
          return m.maps?.some(map =>
            map.players?.some(p => p.playerId === player.id || p.nick.toLowerCase() === player.nick.toLowerCase())
          );
        });

        if (isInRoster || playedForWinner) {
          const rawDate = champ.endDate || champ.startDate || '';
          let formattedDate = 'Data da Conquista';
          if (rawDate) {
            try {
              const d = new Date(rawDate);
              if (!isNaN(d.getTime())) {
                formattedDate = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
              } else {
                formattedDate = rawDate;
              }
            } catch (e) {
              formattedDate = rawDate;
            }
          }

          list.push({
            championship: champ,
            team: winningTeam,
            date: rawDate,
            formattedDate
          });
        }
      }
    });

    return list;
  }, [championships, teams, championshipMatches, player]);

  // -------------------------------------------------------------------------
  // 1.1 TIME ATUAL E HISTÓRICO DE TRANSFERÊNCIAS DO JOGADOR
  // -------------------------------------------------------------------------
  const currentTeam = useMemo(() => {
    return teams.find(t => t.playerIds && t.playerIds.includes(player.id)) || null;
  }, [teams, player.id]);

  const playerTransfers = useMemo(() => {
    return transfers.filter(tr => 
      tr.playerId === player.id || (tr.playerNick && tr.playerNick.toLowerCase() === player.nick.toLowerCase())
    ).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [transfers, player.id, player.nick]);

  // -------------------------------------------------------------------------
  // 2. HISTÓRICO DETALHADO POR TIME QUE O JOGADOR PASSOU
  // -------------------------------------------------------------------------
  const teamsHistory = useMemo(() => {
    // 1. Coleta IDs ou Tags de todos os times que o jogador já participou (escalação atual, transferências ou partidas disputadas)
    const involvedTeamMap = new Map<string, ChampionshipTeam>();

    // a) Times onde está escalado atualmente
    teams.forEach(t => {
      if (t.playerIds && t.playerIds.includes(player.id)) {
        involvedTeamMap.set(t.id, t);
      }
    });

    // b) Times das transferências do jogador
    playerTransfers.forEach(tr => {
      if (tr.toTeamId) {
        const teamObj = teams.find(t => t.id === tr.toTeamId);
        if (teamObj) involvedTeamMap.set(teamObj.id, teamObj);
      }
      if (tr.fromTeamId) {
        const teamObj = teams.find(t => t.id === tr.fromTeamId);
        if (teamObj) involvedTeamMap.set(teamObj.id, teamObj);
      }
      // Se tiver tag/nome de time que não existe como time formal
      if (tr.toTeamName && tr.toTeamName !== 'Sem time (Agente Livre)' && (!tr.toTeamId || !involvedTeamMap.has(tr.toTeamId))) {
        const synthId = tr.toTeamId || `synth_${tr.toTeamTag || tr.toTeamName}`;
        if (!involvedTeamMap.has(synthId)) {
          involvedTeamMap.set(synthId, {
            id: synthId,
            name: tr.toTeamName,
            tag: tr.toTeamTag || tr.toTeamName.slice(0, 3).toUpperCase(),
            color: '#3b82f6',
            playerIds: []
          });
        }
      }
      if (tr.fromTeamName && tr.fromTeamName !== 'Sem time (Agente Livre)' && (!tr.fromTeamId || !involvedTeamMap.has(tr.fromTeamId))) {
        const synthId = tr.fromTeamId || `synth_${tr.fromTeamTag || tr.fromTeamName}`;
        if (!involvedTeamMap.has(synthId)) {
          involvedTeamMap.set(synthId, {
            id: synthId,
            name: tr.fromTeamName,
            tag: tr.fromTeamTag || tr.fromTeamName.slice(0, 3).toUpperCase(),
            color: '#64748b',
            playerIds: []
          });
        }
      }
    });

    // c) Times onde o jogador jogou partidas nos campeonatos
    championshipMatches.forEach(m => {
      m.maps?.forEach(mp => {
        const pStat = mp.players?.find(p => p.playerId === player.id || p.nick.toLowerCase() === player.nick.toLowerCase());
        if (pStat) {
          const targetTeamId = pStat.team === 'team1' ? m.team1Id : m.team2Id;
          const targetTeam = teams.find(t => t.id === targetTeamId);
          if (targetTeam && !involvedTeamMap.has(targetTeam.id)) {
            involvedTeamMap.set(targetTeam.id, targetTeam);
          }
        }
      });
    });

    const allPlayerTeams = Array.from(involvedTeamMap.values());

    // Mapeia estatísticas e status de transferência para cada time
    return allPlayerTeams.map(team => {
      const champ = championships.find(c => c.id === team.championshipId);
      const isWinner = champ?.status === 'finished' && champ.winnerTeamId === team.id;
      const isCurrentTeam = Boolean(team.playerIds && team.playerIds.includes(player.id));

      // Busca transferências deste jogador relacionadas a esta equipe
      const teamTagNorm = (team.tag || '').trim().toUpperCase();
      const teamNameNorm = (team.name || '').trim().toUpperCase();

      const arrivalTransfer = playerTransfers.find(tr => 
        (tr.toTeamId === team.id || (tr.toTeamTag && tr.toTeamTag.trim().toUpperCase() === teamTagNorm) || (tr.toTeamName && tr.toTeamName.trim().toUpperCase() === teamNameNorm)) &&
        (tr.type === 'joined' || tr.type === 'transferred')
      );

      const departureTransfer = playerTransfers.find(tr => 
        (tr.fromTeamId === team.id || (tr.fromTeamTag && tr.fromTeamTag.trim().toUpperCase() === teamTagNorm) || (tr.fromTeamName && tr.fromTeamName.trim().toUpperCase() === teamNameNorm)) &&
        (tr.type === 'left' || tr.type === 'transferred')
      );

      // Busca todas as partidas deste time
      const teamMatches = championshipMatches.filter(
        m => (team.championshipId ? m.championshipId === team.championshipId : true) && (m.team1Id === team.id || m.team2Id === team.id)
      );

      let mapsPlayed = 0;
      let mapsWon = 0;
      let mapsLost = 0;
      let kills = 0;
      let deaths = 0;
      let assists = 0;
      let damage = 0;
      let hsPercentSum = 0;

      teamMatches.forEach(m => {
        m.maps?.forEach(mp => {
          const isTeam1 = m.team1Id === team.id;
          const myTeamKey = isTeam1 ? 'team1' : 'team2';
          const pStat = mp.players?.find(p => p.playerId === player.id || p.nick.toLowerCase() === player.nick.toLowerCase());

          if (pStat) {
            mapsPlayed++;
            if (mp.winningTeam === myTeamKey) mapsWon++;
            else mapsLost++;

            kills += pStat.kills;
            deaths += pStat.deaths;
            assists += pStat.assists;
            damage += pStat.damage;
            hsPercentSum += pStat.hsPercent;
          }
        });
      });

      const kd = deaths === 0 ? kills : Number((kills / deaths).toFixed(2));
      const adr = mapsPlayed > 0 ? Math.round(damage / mapsPlayed) : 0;
      const avgHs = mapsPlayed > 0 ? Math.round(hsPercentSum / mapsPlayed) : 0;
      const winRate = mapsPlayed > 0 ? Math.round((mapsWon / mapsPlayed) * 100) : 0;

      // Lineup companheiros
      const teammates = (team.playerIds || [])
        .map(pid => players.find(p => p.id === pid))
        .filter(p => p && p.id !== player.id) as Player[];

      return {
        team,
        championship: champ,
        isWinner,
        isCurrentTeam,
        arrivalTransfer,
        departureTransfer,
        mapsPlayed,
        mapsWon,
        mapsLost,
        winRate,
        kills,
        deaths,
        assists,
        damage,
        kd,
        adr,
        avgHs,
        teammates
      };
    }).sort((a, b) => {
      // Time atual fica no topo
      if (a.isCurrentTeam && !b.isCurrentTeam) return -1;
      if (!a.isCurrentTeam && b.isCurrentTeam) return 1;
      return b.mapsPlayed - a.mapsPlayed;
    });
  }, [teams, championships, championshipMatches, player, playerTransfers, players]);

  // -------------------------------------------------------------------------
  // 3. TODAS AS PARTIDAS DISPUTADAS PELO JOGADOR (HISTÓRICO COMPLETO)
  // -------------------------------------------------------------------------
  const allMatchesHistory = useMemo(() => {
    const list: {
      id: string;
      date: string;
      championshipName: string;
      championshipId: string;
      stage: string;
      format: string;
      mapName: string;
      myTeamName: string;
      opponentTeamName: string;
      myTeamScore: number;
      opponentTeamScore: number;
      won: boolean;
      kills: number;
      deaths: number;
      assists: number;
      damage: number;
      hsPercent: number;
      kd: number;
    }[] = [];

    // Partidas dos campeonatos novos
    championshipMatches.forEach(cm => {
      const champ = championships.find(c => c.id === cm.championshipId);
      const t1 = teams.find(t => t.id === cm.team1Id);
      const t2 = teams.find(t => t.id === cm.team2Id);

      cm.maps.forEach(mp => {
        const pStat = mp.players.find(p => p.playerId === player.id || p.nick.toLowerCase() === player.nick.toLowerCase());
        if (pStat) {
          const isTeam1 = pStat.team === 'team1';
          const myTeam = isTeam1 ? t1 : t2;
          const oppTeam = isTeam1 ? t2 : t1;
          const myScore = isTeam1 ? mp.team1Score : mp.team2Score;
          const oppScore = isTeam1 ? mp.team2Score : mp.team1Score;
          const won = (isTeam1 && mp.winningTeam === 'team1') || (!isTeam1 && mp.winningTeam === 'team2');
          const kd = pStat.deaths === 0 ? pStat.kills : Number((pStat.kills / pStat.deaths).toFixed(2));

          list.push({
            id: cm.id,
            date: cm.date,
            championshipName: champ?.name || 'Campeonato X5',
            championshipId: cm.championshipId,
            stage: cm.stage,
            format: cm.format,
            mapName: mp.mapName,
            myTeamName: myTeam?.name || 'Meu Time',
            opponentTeamName: oppTeam?.name || 'Adversário',
            myTeamScore: myScore,
            opponentTeamScore: oppScore,
            won,
            kills: pStat.kills,
            deaths: pStat.deaths,
            assists: pStat.assists,
            damage: pStat.damage,
            hsPercent: pStat.hsPercent,
            kd
          });
        }
      });
    });

    // Partidas do legado
    legacyMatches.forEach(lm => {
      const pRecord = lm.players.find(p => p.playerId === player.id || p.nick.toLowerCase() === player.nick.toLowerCase());
      if (pRecord) {
        const isTeam1 = pRecord.team === 'team1';
        const myTeam = isTeam1 ? lm.team1Name : lm.team2Name;
        const oppTeam = isTeam1 ? lm.team2Name : lm.team1Name;
        const myScore = isTeam1 ? lm.team1Score : lm.team2Score;
        const oppScore = isTeam1 ? lm.team2Score : lm.team1Score;
        const t1Won = lm.winningTeam.toUpperCase() === (lm.team1Name || '').toUpperCase();
        const won = (isTeam1 && t1Won) || (!isTeam1 && !t1Won);
        const kd = pRecord.deaths === 0 ? pRecord.kills : Number((pRecord.kills / pRecord.deaths).toFixed(2));
        const champ = championships.find(c => c.id === lm.seasonId);

        // Não duplica se já estiver na lista
        const alreadyInList = list.some(item => item.id.includes(lm.id));
        if (!alreadyInList) {
          list.push({
            id: lm.id,
            date: lm.date,
            championshipName: champ?.name || 'Campeonato',
            championshipId: lm.seasonId,
            stage: 'Partida',
            format: 'MD1',
            mapName: lm.map,
            myTeamName: myTeam || 'Time 1',
            opponentTeamName: oppTeam || 'Time 2',
            myTeamScore: myScore,
            opponentTeamScore: oppScore,
            won,
            kills: pRecord.kills,
            deaths: pRecord.deaths,
            assists: pRecord.assists,
            damage: pRecord.damage,
            hsPercent: pRecord.hsPercent,
            kd
          });
        }
      }
    });

    return list.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [championshipMatches, championships, teams, legacyMatches, player]);

  // -------------------------------------------------------------------------
  // 4. ESTATÍSTICAS GLOBAIS E GRÁFICO DE EVOLUÇÃO
  // -------------------------------------------------------------------------
  const globalStats = useMemo(() => {
    let totalKills = 0;
    let totalDeaths = 0;
    let totalAssists = 0;
    let totalDamage = 0;
    let totalWins = 0;
    let totalLosses = 0;
    let hsSum = 0;

    const filtered = selectedChampFilter === 'all'
      ? allMatchesHistory
      : allMatchesHistory.filter(m => m.championshipId === selectedChampFilter);

    // Dados para gráfico (ordem cronológica da esquerda para direita)
    const chronological = [...filtered].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    let runningKills = 0;
    let runningDeaths = 0;

    const chartPoints = chronological.map((m, idx) => {
      runningKills += m.kills;
      runningDeaths += m.deaths;
      const cumKd = runningDeaths === 0 ? runningKills : Number((runningKills / runningDeaths).toFixed(2));
      return {
        index: idx + 1,
        date: new Date(m.date).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }),
        map: m.mapName,
        kd: cumKd,
        matchKd: m.kd,
        kills: m.kills
      };
    });

    filtered.forEach(m => {
      totalKills += m.kills;
      totalDeaths += m.deaths;
      totalAssists += m.assists;
      totalDamage += m.damage;
      hsSum += m.hsPercent;
      if (m.won) totalWins++;
      else totalLosses++;
    });

    const totalMatches = filtered.length;
    const overallKd = totalDeaths === 0 ? totalKills : Number((totalKills / totalDeaths).toFixed(2));
    const winRate = totalMatches > 0 ? Math.round((totalWins / totalMatches) * 100) : 0;
    const avgHs = totalMatches > 0 ? Math.round(hsSum / totalMatches) : 0;
    const adr = totalMatches > 0 ? Math.round(totalDamage / totalMatches) : 0;

    return {
      totalMatches,
      totalWins,
      totalLosses,
      totalKills,
      totalDeaths,
      totalAssists,
      overallKd,
      winRate,
      avgHs,
      adr,
      chartPoints,
      filteredMatches: filtered
    };
  }, [allMatchesHistory, selectedChampFilter]);

  return (
    <div className="space-y-8 animate-in slide-in-from-right-8 duration-500">
      {/* Top Breadcrumb & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button 
          onClick={onClose}
          className="inline-flex items-center gap-2 text-sm font-bold text-slate-400 hover:text-white transition-colors bg-slate-900 border border-slate-800 px-4 py-2 rounded-xl"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path>
          </svg>
          Voltar
        </button>

        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-500 font-bold uppercase hidden sm:inline">Filtrar Campeonato:</span>
          <select 
            value={selectedChampFilter} 
            onChange={(e) => setSelectedChampFilter(e.target.value)} 
            className="bg-slate-900 border border-slate-800 rounded-xl px-4 py-2 font-bold text-slate-200 outline-none focus:border-purple-500 text-xs shadow-lg"
          >
            <option value="all">Todos os Campeonatos (Carreira)</option>
            {championships.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
      </div>

      {/* Main Player Profile Hero Banner */}
      <div className="relative overflow-hidden bg-slate-900/90 border border-slate-800 rounded-3xl p-6 md:p-8 shadow-2xl">
        <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-purple-500 via-blue-500 to-emerald-500"></div>

        <div className="flex flex-col md:flex-row items-center md:items-start gap-6 md:gap-8 relative z-10">
          {/* Avatar */}
          <div className="flex flex-col items-center flex-shrink-0">
            <div className="w-28 h-28 rounded-3xl shadow-[0_0_25px_rgba(168,85,247,0.3)] overflow-hidden border-2 border-purple-500/60 bg-slate-800 relative">
              <img 
                src={getPlayerAvatar(displayAvatar)} 
                alt={player.nick} 
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          {/* Nick & Info */}
          <div className="flex-1 text-center md:text-left">
            <div className="flex flex-col md:flex-row md:items-center gap-3 justify-center md:justify-start">
              <h1 className="text-3xl md:text-5xl font-gaming font-bold text-white tracking-tight">
                {player.nick}
              </h1>

              {player.steamUrl && (
                <a 
                  href={player.steamUrl} 
                  target="_blank" 
                  rel="noopener noreferrer" 
                  className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-800/80 hover:bg-slate-700 border border-slate-700 rounded-lg text-xs font-bold text-blue-400 transition-colors w-fit mx-auto md:mx-0"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M11.979 0C5.362 0 0 5.363 0 11.979c0 4.195 2.148 7.893 5.393 10.127l3.666-5.32c-.08-.415-.125-.845-.125-1.286 0-3.376 2.736-6.113 6.113-6.113 3.377 0 6.112 2.737 6.112 6.113 0 3.377-2.735 6.113-6.112 6.113-.912 0-1.782-.2-2.583-.556l-3.328 4.87c.928.16 1.884.248 2.863.248 6.617 0 11.979-5.364 11.979-11.979C23.978 5.363 18.614 0 11.979 0zm5.184 9.475c-1.385 0-2.507 1.12-2.507 2.506 0 1.384 1.122 2.507 2.507 2.507 1.384 0 2.505-1.123 2.505-2.507 0-1.386-1.121-2.506-2.505-2.506zm-6.248 3.868l-3.344 4.868a8.318 8.318 0 01-1.026.06c-1.611 0-3.111-.475-4.385-1.288l2.973-4.32a6.075 6.075 0 005.782.68z" />
                  </svg>
                  Perfil Steam ↗
                </a>
              )}
            </div>

            {/* Status Atual do Jogador (Time Atual ou Sem Time / Agente Livre) */}
            <div className="mt-3 flex flex-wrap items-center justify-center md:justify-start gap-2.5">
              {currentTeam ? (
                <div 
                  onClick={() => onSelectTeam?.(currentTeam.tag || currentTeam.name)}
                  className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-emerald-950/90 border border-emerald-500/60 text-emerald-300 text-xs font-bold shadow-md cursor-pointer hover:bg-emerald-900/60 hover:border-emerald-400 transition-all group"
                  title={`Ver perfil da equipe ${currentTeam.name}`}
                >
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse"></span>
                  <span className="text-[10px] uppercase tracking-wider text-emerald-400/90">Time Atual:</span>
                  <span className="font-gaming text-white uppercase group-hover:text-emerald-200 transition-colors">
                    {currentTeam.name} [{currentTeam.tag}]
                  </span>
                  <span className="text-[10px] text-emerald-400 group-hover:translate-x-0.5 transition-transform">↗</span>
                </div>
              ) : (
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-amber-950/90 border border-amber-500/60 text-amber-300 text-xs font-bold shadow-md">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400"></span>
                  <span className="text-[10px] uppercase tracking-wider text-amber-400/90">Status Atual:</span>
                  <span className="font-gaming text-amber-200 uppercase">Sem time (Agente Livre)</span>
                </div>
              )}

              {playerTransfers.length > 0 && (
                <span className="text-xs text-slate-300 font-mono bg-slate-900/90 px-3 py-1.5 rounded-xl border border-slate-700/80 shadow-sm flex items-center gap-1.5">
                  <span className="text-purple-400">🔁</span>
                  <span>{playerTransfers.length} movimentaç{playerTransfers.length !== 1 ? 'ões' : 'ão'}</span>
                </span>
              )}
            </div>

            <p className="text-xs text-slate-400 mt-2.5">
              Atleta cadastrado no sistema X5 dos Amigos &bull; {teamsHistory.length} time(s) defendidos na carreira.
            </p>

            {/* Career Badges Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5 mt-6">
              <div className="bg-slate-950/80 p-3 rounded-2xl border border-slate-800 text-center">
                <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block">K/D Geral</span>
                <span className={`text-xl font-gaming font-bold ${globalStats.overallKd >= 1.2 ? 'text-emerald-400' : globalStats.overallKd >= 1.0 ? 'text-blue-400' : 'text-rose-400'}`}>
                  {globalStats.overallKd}
                </span>
              </div>

              <div className="bg-slate-950/80 p-3 rounded-2xl border border-slate-800 text-center">
                <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block">Mapas</span>
                <span className="text-xl font-gaming font-bold text-slate-200">{globalStats.totalMatches}</span>
              </div>

              <div className="bg-slate-950/80 p-3 rounded-2xl border border-slate-800 text-center">
                <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block">Vitórias</span>
                <span className="text-xl font-gaming font-bold text-emerald-400">{globalStats.totalWins}</span>
              </div>

              <div className="bg-slate-950/80 p-3 rounded-2xl border border-slate-800 text-center">
                <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block">Winrate</span>
                <span className="text-xl font-gaming font-bold text-purple-400">{globalStats.winRate}%</span>
              </div>

              <div className="bg-slate-950/80 p-3 rounded-2xl border border-slate-800 text-center">
                <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block">% Headshots</span>
                <span className="text-xl font-gaming font-bold text-teal-400">{globalStats.avgHs}%</span>
              </div>

              <div className="bg-slate-950/80 p-3 rounded-2xl border border-slate-800 text-center">
                <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block">Títulos 🏆</span>
                <span className="text-xl font-gaming font-bold text-amber-400">{trophies.length}</span>
              </div>
            </div>

            {/* Showcase de Troféus Oficiais no Perfil do Jogador */}
            {trophies.length > 0 && (
              <div className="mt-5 p-3.5 bg-gradient-to-r from-amber-950/40 via-slate-950/80 to-slate-950 rounded-2xl border border-amber-500/40 shadow-lg">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-mono font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                    <span>🏆</span> Troféus Oficiais Conquistados ({trophies.length})
                  </span>
                  <button 
                    onClick={() => setActiveTab('trophies')}
                    className="text-[10px] font-bold text-amber-400/90 hover:text-amber-300 transition-colors flex items-center gap-1"
                  >
                    <span>Ver detalhes</span>
                    <span>↗</span>
                  </button>
                </div>
                <div className="flex items-center gap-3 overflow-x-auto py-1">
                  {trophies.map(({ championship, team, formattedDate }) => (
                    <div 
                      key={championship.id} 
                      onClick={() => setActiveTab('trophies')}
                      className="cursor-pointer flex items-center gap-2.5 bg-slate-900/90 border border-amber-500/40 hover:border-amber-400 p-2.5 rounded-xl flex-shrink-0 shadow-lg group transition-all"
                      title={`Campeão de ${championship.name} defendendo ${team.name} em ${formattedDate}`}
                    >
                      <span className="text-2xl animate-bounce">🏆</span>
                      <div className="text-left">
                        <div className="text-xs font-gaming font-bold text-amber-200 group-hover:text-amber-300 truncate max-w-[170px]">
                          {championship.name}
                        </div>
                        <div className="text-[10px] font-mono text-slate-400 truncate max-w-[170px]">
                          {team.name} &bull; {formattedDate}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Navigation Tabs inside Profile */}
        <div className="flex items-center gap-2 mt-8 pt-6 border-t border-slate-800/80 overflow-x-auto">
          <button
            onClick={() => setActiveTab('overview')}
            className={`px-4 py-2 rounded-xl font-bold text-xs transition-all whitespace-nowrap flex items-center gap-2 ${
              activeTab === 'overview' ? 'bg-purple-600 text-white shadow-lg' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
            }`}
          >
            📊 Visão Geral & Estatísticas
          </button>

          <button
            onClick={() => setActiveTab('teams_history')}
            className={`px-4 py-2 rounded-xl font-bold text-xs transition-all whitespace-nowrap flex items-center gap-2 ${
              activeTab === 'teams_history' ? 'bg-purple-600 text-white shadow-lg' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
            }`}
          >
            🛡️ Histórico por Time ({teamsHistory.length})
          </button>

          <button
            onClick={() => setActiveTab('trophies')}
            className={`px-4 py-2 rounded-xl font-bold text-xs transition-all whitespace-nowrap flex items-center gap-2 ${
              activeTab === 'trophies' ? 'bg-purple-600 text-white shadow-lg' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
            }`}
          >
            🏆 Conquistas & Títulos ({trophies.length})
          </button>

          <button
            onClick={() => setActiveTab('matches')}
            className={`px-4 py-2 rounded-xl font-bold text-xs transition-all whitespace-nowrap flex items-center gap-2 ${
              activeTab === 'matches' ? 'bg-purple-600 text-white shadow-lg' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
            }`}
          >
            ⚔️ Histórico de Partidas ({globalStats.filteredMatches.length})
          </button>
        </div>
      </div>

      {/* ------------------------------------------------------------------- */}
      {/* ABA 1: VISÃO GERAL & EVOLUÇÃO */}
      {/* ------------------------------------------------------------------- */}
      {activeTab === 'overview' && (
        <div className="space-y-8">
          {/* Gráfico de Evolução do K/D */}
          {globalStats.chartPoints.length > 1 && (
            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-purple-500"></span>
                  Evolução do K/D ao Longo das Partidas
                </h3>
                <span className="text-xs text-slate-500">
                  {globalStats.chartPoints.length} partidas registradas
                </span>
              </div>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={globalStats.chartPoints}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="date" stroke="#64748b" fontSize={11} tickLine={false} />
                    <YAxis stroke="#64748b" fontSize={11} domain={['dataMin - 0.2', 'dataMax + 0.2']} tickLine={false} />
                    <Tooltip 
                      contentStyle={{ backgroundColor: '#0f172a', border: '1px solid #334155', borderRadius: '12px' }}
                      formatter={(val: any) => [`K/D: ${val}`, '']}
                    />
                    <Line 
                      type="monotone" 
                      dataKey="kd" 
                      stroke="#a855f7" 
                      strokeWidth={3} 
                      dot={{ fill: '#a855f7', strokeWidth: 2, r: 4 }} 
                      activeDot={{ r: 6 }} 
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Resumo Detalhado dos Números */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl">
              <span className="text-[10px] text-slate-500 font-bold uppercase block mb-1">Total Abates (Kills)</span>
              <span className="text-2xl font-gaming font-bold text-emerald-400">{globalStats.totalKills}</span>
            </div>
            <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl">
              <span className="text-[10px] text-slate-500 font-bold uppercase block mb-1">Total Mortes (Deaths)</span>
              <span className="text-2xl font-gaming font-bold text-rose-400">{globalStats.totalDeaths}</span>
            </div>
            <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl">
              <span className="text-[10px] text-slate-500 font-bold uppercase block mb-1">Assistências</span>
              <span className="text-2xl font-gaming font-bold text-sky-400">{globalStats.totalAssists}</span>
            </div>
            <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl">
              <span className="text-[10px] text-slate-500 font-bold uppercase block mb-1">Dano Médio (ADR)</span>
              <span className="text-2xl font-gaming font-bold text-amber-400">{globalStats.adr}</span>
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------------- */}
      {/* ABA 2: HISTÓRICO DETALHADO POR TIME QUE O JOGADOR PASSOU & TRANSFERÊNCIAS */}
      {/* ------------------------------------------------------------------- */}
      {activeTab === 'teams_history' && (
        <div className="space-y-8">
          {/* Top Banner: Status Atual do Jogador */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className={`p-5 rounded-2xl border flex items-center gap-4 ${
              currentTeam 
                ? 'bg-emerald-950/40 border-emerald-500/40' 
                : 'bg-amber-950/40 border-amber-500/40'
            }`}>
              <div className={`w-12 h-12 rounded-2xl flex items-center justify-center text-2xl flex-shrink-0 ${
                currentTeam ? 'bg-emerald-500/20 text-emerald-400' : 'bg-amber-500/20 text-amber-400'
              }`}>
                {currentTeam ? '🛡️' : '👤'}
              </div>
              <div className="overflow-hidden">
                <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block">
                  Status Atual no Circuito
                </span>
                {currentTeam ? (
                  <div 
                    onClick={() => onSelectTeam?.(currentTeam.tag || currentTeam.name)}
                    className="font-gaming font-bold text-white text-base truncate cursor-pointer hover:text-emerald-300 transition-colors flex items-center gap-1.5"
                  >
                    <span>{currentTeam.name}</span>
                    <span className="text-xs text-slate-400 font-mono">[{currentTeam.tag}]</span>
                    <span className="text-[10px] text-emerald-400">↗</span>
                  </div>
                ) : (
                  <span className="font-gaming font-bold text-amber-300 text-base">
                    Sem time (Agente Livre)
                  </span>
                )}
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-blue-500/10 text-blue-400 flex items-center justify-center text-2xl flex-shrink-0">
                🌐
              </div>
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block">
                  Times Defendidos
                </span>
                <span className="font-gaming font-bold text-white text-2xl">
                  {teamsHistory.length}
                </span>
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-purple-500/10 text-purple-400 flex items-center justify-center text-2xl flex-shrink-0">
                🔁
              </div>
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block">
                  Movimentações Registradas
                </span>
                <span className="font-gaming font-bold text-purple-300 text-2xl">
                  {playerTransfers.length}
                </span>
              </div>
            </div>
          </div>

          {/* Lista de Equipes que Defendeu */}
          <div className="space-y-6">
            <h3 className="text-base font-gaming font-bold text-white flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-blue-500"></span>
              Histórico das Equipes na Carreira
            </h3>

            {teamsHistory.length === 0 ? (
              <div className="bg-slate-900/50 border border-slate-800 rounded-3xl p-12 text-center text-slate-500">
                Nenhum time registrado para este jogador ainda.
              </div>
            ) : (
              teamsHistory.map(({ 
                team, 
                championship, 
                isWinner, 
                isCurrentTeam,
                arrivalTransfer,
                departureTransfer,
                mapsPlayed, 
                mapsWon, 
                mapsLost, 
                winRate, 
                kills, 
                deaths, 
                kd, 
                adr, 
                avgHs, 
                teammates 
              }) => (
                <div 
                  key={team.id}
                  className={`bg-slate-900 border rounded-3xl p-6 md:p-8 shadow-xl relative overflow-hidden transition-all ${
                    isCurrentTeam ? 'border-emerald-500/60 ring-1 ring-emerald-500/30' : 'border-slate-800'
                  }`}
                >
                  <div className="absolute top-0 left-0 w-full h-1.5" style={{ backgroundColor: team.color || '#3b82f6' }}></div>

                  {/* Header do Card do Time */}
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5">
                    <div className="flex items-center gap-4">
                      <div 
                        onClick={() => onSelectTeam?.(team.tag || team.name)}
                        className={`w-14 h-14 rounded-2xl flex items-center justify-center font-gaming text-2xl font-bold text-white shadow-xl flex-shrink-0 ${
                          onSelectTeam ? 'cursor-pointer hover:opacity-90 hover:scale-105 transition-all' : ''
                        }`}
                        style={{ backgroundColor: team.color || '#3b82f6' }}
                        title={onSelectTeam ? `Ver perfil do time ${team.name}` : undefined}
                      >
                        {team.tag}
                      </div>
                      <div>
                        <div className="flex items-center gap-3">
                          <h3 
                            onClick={() => onSelectTeam?.(team.tag || team.name)}
                            className={`text-2xl font-gaming font-bold text-white ${
                              onSelectTeam ? 'cursor-pointer hover:text-purple-400 transition-colors' : ''
                            }`}
                          >
                            {team.name}
                          </h3>
                          <span className="text-xs text-slate-400 font-mono">[{team.tag}]</span>
                        </div>
                        {championship && (
                          <span 
                            onClick={() => onSelectChampionship?.(championship.id)}
                            className={`text-xs text-purple-400 flex items-center gap-1 mt-0.5 ${
                              onSelectChampionship ? 'cursor-pointer hover:underline' : ''
                            }`}
                          >
                            <span>🏆</span> {championship.name}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {isCurrentTeam ? (
                        <div className="flex items-center gap-2 bg-emerald-950/80 border border-emerald-500/50 px-3.5 py-1.5 rounded-xl text-emerald-300 text-xs font-bold shadow-sm">
                          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse"></span>
                          <span>TIME ATUAL</span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 bg-slate-950/80 border border-slate-700 px-3 py-1.5 rounded-xl text-slate-400 text-xs font-bold shadow-sm">
                          <span>⚪</span>
                          <span>EX-TIME / PASSAGEM CONCLUÍDA</span>
                        </div>
                      )}

                      {isWinner && (
                        <div className="flex items-center gap-2 bg-gradient-to-r from-amber-500/20 to-amber-500/10 border border-amber-500/40 px-3 py-1.5 rounded-xl shadow-sm">
                          <span className="text-base animate-bounce">🏆</span>
                          <span className="text-xs font-bold text-amber-300">Campeão Oficial</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Informações de Transferência / Passagem */}
                  <div className="mb-5 p-3.5 rounded-2xl bg-slate-950/70 border border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2 text-slate-300">
                      <span className="w-6 h-6 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold text-xs">
                        📥
                      </span>
                      <span>
                        <strong className="text-white">Chegada: </strong>
                        {arrivalTransfer ? (
                          <>
                            {arrivalTransfer.date ? new Date(arrivalTransfer.date).toLocaleDateString('pt-BR') : 'Data não informada'} &bull; Veio de: <strong className="text-purple-300">{arrivalTransfer.fromTeamName || 'Agente Livre'}</strong>
                          </>
                        ) : (
                          'Escalação original / Contratação direta'
                        )}
                      </span>
                    </div>

                    {!isCurrentTeam && (
                      <div className="flex items-center gap-2 text-slate-300">
                        <span className="w-6 h-6 rounded-lg bg-rose-500/20 text-rose-400 flex items-center justify-center font-bold text-xs">
                          📤
                        </span>
                        <span>
                          <strong className="text-white">Saída: </strong>
                          {departureTransfer ? (
                            <>
                              {departureTransfer.date ? new Date(departureTransfer.date).toLocaleDateString('pt-BR') : 'Data recente'} &bull; Foi para: <strong className="text-purple-300">{departureTransfer.toTeamName || 'Sem time (Agente Livre)'}</strong>
                            </>
                          ) : (
                            'Desligado do elenco ativo (Disponível no mercado)'
                          )}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Estatísticas pelo Time */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3 bg-slate-950 p-4 rounded-2xl border border-slate-800 text-center mb-6 text-xs">
                    <div>
                      <span className="text-[10px] text-slate-500 uppercase font-bold block">Mapas</span>
                      <span className="text-base font-mono font-bold text-slate-200">{mapsPlayed}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 uppercase font-bold block">Vitórias / Derrotas</span>
                      <span className="text-base font-mono font-bold text-emerald-400">{mapsWon}V - {mapsLost}D</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 uppercase font-bold block">K/D no Time</span>
                      <span className={`text-base font-mono font-bold ${kd >= 1.2 ? 'text-emerald-400' : kd >= 1.0 ? 'text-blue-400' : 'text-rose-400'}`}>
                        {kd}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 uppercase font-bold block">Kills / Deaths</span>
                      <span className="text-base font-mono font-bold text-slate-300">{kills} / {deaths}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 uppercase font-bold block">ADR Médio</span>
                      <span className="text-base font-mono font-bold text-amber-400">{adr}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 uppercase font-bold block">% Headshots</span>
                      <span className="text-base font-mono font-bold text-teal-400">{avgHs}%</span>
                    </div>
                  </div>

                  {/* Companheiros de Equipe */}
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-2">
                      Companheiros de Time:
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {teammates.length === 0 ? (
                        <span className="text-xs text-slate-600 italic">Sem outros jogadores registrados.</span>
                      ) : (
                        teammates.map(tm => (
                          <div 
                            key={tm.id}
                            onClick={() => onSelectPlayer?.(tm.id)}
                            title={`Ver perfil de ${tm.nick}`}
                            className="flex items-center gap-2 bg-slate-950 hover:bg-purple-950/40 px-3 py-1.5 rounded-xl border border-slate-800 hover:border-purple-500/50 text-xs cursor-pointer transition-all group"
                          >
                            <div className="w-5 h-5 rounded-full overflow-hidden bg-slate-800 flex-shrink-0 group-hover:border group-hover:border-purple-400">
                              <img src={getPlayerAvatar(tm.avatarUrl)} alt={tm.nick} className="w-full h-full object-cover" />
                            </div>
                            <span className="font-bold text-slate-300 group-hover:text-purple-300 transition-colors">{tm.nick}</span>
                            <span className="text-[10px] text-purple-400 opacity-0 group-hover:opacity-100 transition-opacity">↗</span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Seção 2: Linha do Tempo Completa de Transferências do Jogador */}
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 md:p-8 shadow-xl">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h3 className="text-lg font-gaming font-bold text-white flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-purple-500"></span>
                  Linha do Tempo de Transferências do Jogador
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Histórico cronológico de contratos, transferências e dispensas no circuito.
                </p>
              </div>
              <span className="text-xs font-mono font-bold text-purple-300 bg-purple-950/60 border border-purple-500/30 px-3 py-1 rounded-xl">
                {playerTransfers.length} registro{playerTransfers.length !== 1 ? 's' : ''}
              </span>
            </div>

            {playerTransfers.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500 italic bg-slate-950/40 rounded-2xl border border-slate-800/60">
                Nenhuma movimentação de transferência registrada para este jogador ainda.
              </div>
            ) : (
              <div className="relative pl-6 sm:pl-8 border-l-2 border-purple-900/60 space-y-6">
                {playerTransfers.map((tr) => {
                  const isJoin = tr.type === 'joined';
                  const isLeft = tr.type === 'left';
                  const isTransfer = tr.type === 'transferred';

                  return (
                    <div key={tr.id} className="relative group">
                      {/* Node Dot */}
                      <div className={`absolute -left-[31px] sm:-left-[39px] top-1.5 w-4 h-4 rounded-full border-2 border-slate-900 ${
                        isJoin ? 'bg-emerald-500 shadow-md shadow-emerald-500/50' :
                        isLeft ? 'bg-rose-500 shadow-md shadow-rose-500/50' :
                        'bg-purple-500 shadow-md shadow-purple-500/50'
                      }`}></div>

                      <div className="bg-slate-950/80 border border-slate-800/80 group-hover:border-purple-500/50 rounded-2xl p-4 transition-all shadow-md">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
                          <div className="flex items-center gap-2">
                            <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-md ${
                              isJoin ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' :
                              isLeft ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30' :
                              'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                            }`}>
                              {isJoin ? 'Contratação / Entrada' : isLeft ? 'Saída / Rescisão' : 'Transferência'}
                            </span>
                            <span className="text-xs text-slate-400 font-mono">
                              {tr.date ? new Date(tr.date).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : 'Data não informada'}
                            </span>
                          </div>
                        </div>

                        {/* Origem e Destino */}
                        <div className="flex items-center gap-3 my-2 text-sm font-gaming">
                          <div className="flex items-center gap-1.5 text-slate-300">
                            <span className="text-xs text-slate-500 font-mono">De:</span>
                            <span className="font-bold text-white">
                              {tr.fromTeamName || 'Sem time (Agente Livre)'}
                            </span>
                            {tr.fromTeamTag && (
                              <span className="text-[10px] text-slate-400 font-mono">[{tr.fromTeamTag}]</span>
                            )}
                          </div>

                          <span className="text-purple-400 font-bold">➔</span>

                          <div className="flex items-center gap-1.5 text-slate-300">
                            <span className="text-xs text-slate-500 font-mono">Para:</span>
                            <span className="font-bold text-emerald-300">
                              {tr.toTeamName || 'Sem time (Agente Livre)'}
                            </span>
                            {tr.toTeamTag && (
                              <span className="text-[10px] text-emerald-400 font-mono">[{tr.toTeamTag}]</span>
                            )}
                          </div>
                        </div>

                        {tr.reason && (
                          <p className="text-xs text-slate-400 italic mt-1 bg-slate-900/60 px-3 py-1.5 rounded-xl border border-slate-800/40">
                            &ldquo;{tr.reason}&rdquo;
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------------- */}
      {/* ABA 3: CONQUISTAS & TÍTULOS 🏆 */}
      {/* ------------------------------------------------------------------- */}
      {activeTab === 'trophies' && (
        <div className="space-y-6">
          {trophies.length === 0 ? (
            <div className="bg-slate-900/50 border border-slate-800 rounded-3xl p-12 text-center text-slate-500">
              <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-amber-500/10 flex items-center justify-center text-amber-400 text-3xl">
                🏆
              </div>
              <h3 className="text-xl font-bold text-slate-200">Em busca do primeiro troféu!</h3>
              <p className="text-slate-400 text-sm mt-1 max-w-md mx-auto">
                Este jogador ainda não conquistou um título oficial de campeão no circuito. Quando sua equipe vencer um torneio oficial, o troféu será registrado aqui automaticamente com o nome do torneio e a data da conquista.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {trophies.map(({ championship, team, formattedDate }) => (
                <div
                  key={championship.id}
                  className="bg-gradient-to-br from-amber-500/15 via-slate-900 to-slate-950 border border-amber-500/50 rounded-3xl p-6 md:p-8 shadow-2xl flex flex-col sm:flex-row items-start sm:items-center gap-6 relative overflow-hidden group hover:border-amber-400 transition-all"
                >
                  <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-amber-500/30 to-amber-600/10 border-2 border-amber-400/60 flex items-center justify-center text-4xl shadow-[0_0_20px_rgba(245,158,11,0.2)] flex-shrink-0">
                    🏆
                  </div>
                  <div className="flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[10px] text-amber-300 font-black uppercase tracking-widest bg-amber-500/20 px-2.5 py-0.5 rounded border border-amber-500/40 inline-block shadow-sm">
                        CAMPEÃO OFICIAL DO TORNEIO
                      </span>
                      {championship.defaultFormat && (
                        <span className="text-[10px] text-slate-400 font-mono bg-slate-950 px-2 py-0.5 rounded border border-slate-800">
                          Formato: {championship.defaultFormat}
                        </span>
                      )}
                    </div>

                    <h3 
                      onClick={() => onSelectChampionship?.(championship.id)}
                      className={`text-2xl font-gaming font-bold text-white ${onSelectChampionship ? 'hover:text-amber-400 cursor-pointer transition-colors' : ''}`}
                    >
                      {championship.name}
                    </h3>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
                      <span>Equipe campeã:</span>
                      <button
                        type="button"
                        onClick={() => onSelectTeam?.(team.tag || team.name)}
                        className="inline-flex items-center gap-1.5 font-bold text-amber-300 bg-amber-950/40 hover:bg-amber-900/50 px-2.5 py-1 rounded-lg border border-amber-500/30 transition-colors"
                      >
                        <span 
                          className="w-2.5 h-2.5 rounded-full inline-block" 
                          style={{ backgroundColor: team.color || '#3b82f6' }}
                        ></span>
                        <span>{team.name}</span>
                        <span className="font-mono text-slate-400">[{team.tag}]</span>
                      </button>
                    </div>

                    {/* Torneio e Data da Conquista */}
                    <div className="pt-2 border-t border-slate-800/80 flex items-center gap-2 text-xs text-amber-400/90 font-mono">
                      <span>📅</span>
                      <span>Data do Título: <strong className="text-white">{formattedDate}</strong></span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ------------------------------------------------------------------- */}
      {/* ABA 4: HISTÓRICO DE PARTIDAS */}
      {/* ------------------------------------------------------------------- */}
      {activeTab === 'matches' && (
        <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-2xl">
          <div className="p-6 border-b border-slate-800 bg-slate-950/50 flex items-center justify-between">
            <h3 className="text-base font-bold text-white">Todas as Partidas Disputadas</h3>
            <span className="text-xs text-slate-400 font-mono">{globalStats.filteredMatches.length} partidas</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-400 bg-slate-950/60">
                  <th className="p-3.5 pl-6">Data</th>
                  <th className="p-3.5">Campeonato / Etapa</th>
                  <th className="p-3.5">Mapa</th>
                  <th className="p-3.5">Confronto</th>
                  <th className="p-3.5 text-center w-20">Resultado</th>
                  <th className="p-3.5 text-center w-16 text-emerald-400">K</th>
                  <th className="p-3.5 text-center w-16 text-rose-400">D</th>
                  <th className="p-3.5 text-center w-16 text-sky-400">A</th>
                  <th className="p-3.5 text-center w-20">Dano</th>
                  <th className="p-3.5 text-center w-16 text-purple-400">%HS</th>
                  <th className="p-3.5 text-center w-20 pr-6 text-emerald-400 font-black">K/D</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 text-xs">
                {globalStats.filteredMatches.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="p-8 text-center text-slate-500">
                      Nenhuma partida encontrada para os filtros selecionados.
                    </td>
                  </tr>
                ) : (
                  globalStats.filteredMatches.map(m => (
                    <tr key={`${m.id}_${m.mapName}`} className="hover:bg-slate-800/30 transition-colors">
                      <td className="p-3.5 pl-6 text-slate-400 font-mono">
                        {new Date(m.date).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}
                      </td>
                      <td className="p-3.5">
                        <span className="font-bold text-slate-200 block truncate max-w-xs">{m.championshipName}</span>
                        <span className="text-[10px] text-slate-500">{m.stage}</span>
                      </td>
                      <td className="p-3.5 font-bold text-purple-300 font-gaming uppercase tracking-wider">{m.mapName}</td>
                      <td className="p-3.5 font-medium text-slate-300">
                        <span>{m.myTeamName}</span>
                        <span className="text-slate-500 mx-1.5 font-mono">({m.myTeamScore} x {m.opponentTeamScore})</span>
                        <span className="text-slate-400">{m.opponentTeamName}</span>
                      </td>
                      <td className="p-3.5 text-center">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${m.won ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'}`}>
                          {m.won ? 'Vitória' : 'Derrota'}
                        </span>
                      </td>
                      <td className="p-3.5 text-center font-mono text-emerald-400 font-bold">{m.kills}</td>
                      <td className="p-3.5 text-center font-mono text-rose-400">{m.deaths}</td>
                      <td className="p-3.5 text-center font-mono text-sky-400">{m.assists}</td>
                      <td className="p-3.5 text-center font-mono text-slate-300">{m.damage}</td>
                      <td className="p-3.5 text-center font-mono text-purple-400">{m.hsPercent}%</td>
                      <td className="p-3.5 text-center font-mono font-bold text-emerald-400 pr-6">
                        {m.kd.toFixed(2)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default PlayerProfile;
