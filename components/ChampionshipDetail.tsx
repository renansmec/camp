import React, { useState, useMemo } from 'react';
import { Championship, ChampionshipTeam, ChampionshipMatch, Player, PlayerStats } from '../types';

interface ChampionshipDetailProps {
  championship: Championship;
  teams: ChampionshipTeam[];
  matches: ChampionshipMatch[];
  players: Player[];
  stats: PlayerStats[];
  onBack: () => void;
  onSelectMatch: (matchId: string) => void;
  onSelectPlayer?: (playerId: string) => void;
  onSelectTeam?: (teamKey: string) => void;
  onOpenAdminForMatch?: (matchId?: string) => void;
  isAdmin?: boolean;
}

export const ChampionshipDetail: React.FC<ChampionshipDetailProps> = ({
  championship,
  teams,
  matches,
  players,
  stats,
  onBack,
  onSelectMatch,
  onSelectPlayer,
  onSelectTeam,
  onOpenAdminForMatch,
  isAdmin
}) => {
  const [activeTab, setActiveTab] = useState<'matches' | 'standings' | 'teams' | 'players'>('matches');
  const [stageFilter, setStageFilter] = useState<string>('all');
  const [standingsSubTab, setStandingsSubTab] = useState<'points' | 'playoffs' | 'maps'>('points');

  // Times vinculados a este campeonato
  const champTeams = useMemo(() => {
    return teams.filter(t => t.championshipId === championship.id);
  }, [teams, championship.id]);

  // Resolve logo do time (usa a própria ou herda do cadastro global/outra instância com a mesma tag)
  const resolveTeamLogo = (team?: ChampionshipTeam): string | undefined => {
    if (!team) return undefined;
    if (team.logoUrl) return team.logoUrl;
    const normTag = (team.tag || '').trim().toUpperCase();
    if (!normTag) return undefined;
    return teams.find(t => (t.tag || '').trim().toUpperCase() === normTag && Boolean(t.logoUrl))?.logoUrl;
  };

  const renderTeamBadge = (team: ChampionshipTeam | undefined, sizeClass: string, textClass: string, roundedClass = 'rounded-lg') => {
    const logo = resolveTeamLogo(team);
    const label = (team?.tag || team?.name?.slice(0, 3) || '?').toUpperCase();
    return (
      <div
        className={`${sizeClass} ${roundedClass} flex items-center justify-center font-gaming font-bold text-white flex-shrink-0 overflow-hidden border border-white/10 shadow-sm`}
        style={{ backgroundColor: logo ? '#0f172a' : (team?.color || '#3b82f6') }}
      >
        {logo ? (
          <img src={logo} alt={team?.name || label} className="w-full h-full object-cover" />
        ) : (
          <span className={textClass}>{label.slice(0, 3)}</span>
        )}
      </div>
    );
  };

  // Partidas deste campeonato
  const champMatches = useMemo(() => {
    return matches.filter(m => m.championshipId === championship.id);
  }, [matches, championship.id]);

  // Lista de etapas/fases únicas para filtro
  const stages = useMemo(() => {
    const list = Array.from(new Set(champMatches.map(m => m.stage || 'Geral')));
    return list;
  }, [champMatches]);

  const filteredMatches = useMemo(() => {
    if (stageFilter === 'all') return champMatches;
    return champMatches.filter(m => (m.stage || 'Geral') === stageFilter);
  }, [champMatches, stageFilter]);

  // Cálculo da tabela de classificação de times
  const teamStandings = useMemo(() => {
    const standingsMap: Record<string, {
      team: ChampionshipTeam;
      played: number;
      won: number;
      lost: number;
      roundsWon: number;
      roundsLost: number;
      points: number;
    }> = {};

    champTeams.forEach(t => {
      standingsMap[t.id] = {
        team: t,
        played: 0,
        won: 0,
        lost: 0,
        roundsWon: 0,
        roundsLost: 0,
        points: 0
      };
    });

    champMatches.forEach(m => {
      if (m.status !== 'finished' && m.maps.length === 0) return;

      const t1 = standingsMap[m.team1Id];
      const t2 = standingsMap[m.team2Id];

      if (t1 && t2) {
        if (m.status === 'finished') {
          t1.played += 1;
          t2.played += 1;

          if (m.team1Score > m.team2Score) {
            t1.won += 1;
            t1.points += 3;
            t2.lost += 1;
          } else if (m.team2Score > m.team1Score) {
            t2.won += 1;
            t2.points += 3;
            t1.lost += 1;
          }
        }

        // Soma rounds de todos os mapas jogados
        m.maps.forEach(map => {
          t1.roundsWon += map.team1Score;
          t1.roundsLost += map.team2Score;
          t2.roundsWon += map.team2Score;
          t2.roundsLost += map.team1Score;
        });
      }
    });

    return Object.values(standingsMap).sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      const diffB = b.roundsWon - b.roundsLost;
      const diffA = a.roundsWon - a.roundsLost;
      if (diffB !== diffA) return diffB - diffA;
      return b.roundsWon - a.roundsWon;
    });
  }, [champTeams, champMatches]);

  // Partidas de Playoffs / Mata-mata do Campeonato
  const playoffMatches = useMemo(() => {
    return champMatches.filter(m => 
      (m.stage || '').toLowerCase().includes('playoff') || 
      (m.stage || '').toLowerCase().includes('final') || 
      (m.stage || '').toLowerCase().includes('semi') ||
      (m.stage || '').toLowerCase().includes('quarta')
    );
  }, [champMatches]);

  // Estatísticas por Mapa Jogados
  const mapStandings = useMemo(() => {
    const mapCount: Record<string, { mapName: string; timesPlayed: number; t1Wins: number; t2Wins: number; totalRounds: number }> = {};
    champMatches.forEach(m => {
      m.maps.forEach(map => {
        if (!mapCount[map.mapName]) {
          mapCount[map.mapName] = { mapName: map.mapName, timesPlayed: 0, t1Wins: 0, t2Wins: 0, totalRounds: 0 };
        }
        mapCount[map.mapName].timesPlayed += 1;
        mapCount[map.mapName].totalRounds += (map.team1Score + map.team2Score);
        if (map.winningTeam === 'team1') mapCount[map.mapName].t1Wins += 1;
        else if (map.winningTeam === 'team2') mapCount[map.mapName].t2Wins += 1;
      });
    });
    return Object.values(mapCount).sort((a, b) => b.timesPlayed - a.timesPlayed);
  }, [champMatches]);

  // Estatísticas dos jogadores no campeonato
  const championshipPlayersStats = useMemo(() => {
    const mapStats: Record<string, {
      player: Player;
      teamName: string;
      team?: ChampionshipTeam;
      kills: number;
      deaths: number;
      assists: number;
      damage: number;
      matchesCount: number;
      hsPercentTotal: number;
    }> = {};

    champMatches.forEach(m => {
      const t1 = champTeams.find(t => t.id === m.team1Id);
      const t2 = champTeams.find(t => t.id === m.team2Id);

      m.maps.forEach(map => {
        map.players.forEach(p => {
          const registeredPlayer = players.find(rp => rp.id === p.playerId || rp.nick.toLowerCase() === p.nick.toLowerCase());
          const playerId = registeredPlayer ? registeredPlayer.id : p.playerId;
          const playerObj = registeredPlayer || { id: playerId, nick: p.nick };
          const playerTeam = p.team === 'team1' ? t1 : t2;
          const teamName = playerTeam?.name || (p.team === 'team1' ? 'Time 1' : 'Time 2');

          if (!mapStats[playerId]) {
            mapStats[playerId] = {
              player: playerObj,
              teamName,
              team: playerTeam,
              kills: 0,
              deaths: 0,
              assists: 0,
              damage: 0,
              matchesCount: 0,
              hsPercentTotal: 0
            };
          }

          mapStats[playerId].kills += p.kills;
          mapStats[playerId].deaths += p.deaths;
          mapStats[playerId].assists += p.assists;
          mapStats[playerId].damage += p.damage;
          mapStats[playerId].hsPercentTotal += p.hsPercent;
          mapStats[playerId].matchesCount += 1;
        });
      });
    });

    return Object.values(mapStats).map(item => {
      const kd = item.deaths === 0 ? item.kills : item.kills / item.deaths;
      const avgHs = item.matchesCount > 0 ? Math.round(item.hsPercentTotal / item.matchesCount) : 0;
      const adr = item.matchesCount > 0 ? Math.round(item.damage / item.matchesCount) : 0;
      return {
        ...item,
        kd,
        avgHs,
        adr
      };
    }).sort((a, b) => b.kd - a.kd);
  }, [champMatches, champTeams, players]);

  const winnerTeam = champTeams.find(t => t.id === championship.winnerTeamId);

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      {/* Top Navigation / Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-bold text-slate-400 hover:text-white transition-colors bg-slate-900 border border-slate-800 px-4 py-2 rounded-xl"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path>
          </svg>
          Voltar para Campeonatos
        </button>

        {isAdmin && onOpenAdminForMatch && (
          <button
            onClick={() => onOpenAdminForMatch()}
            className="inline-flex items-center gap-2 text-xs font-bold text-white bg-purple-600 hover:bg-purple-500 px-4 py-2 rounded-xl shadow-lg shadow-purple-600/20 transition-all"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6"></path>
            </svg>
            Gerenciar / Alimentar Partidas
          </button>
        )}
      </div>

      {/* Championship Header Card */}
      <div className="relative overflow-hidden bg-slate-900/90 border border-slate-800 rounded-3xl p-6 md:p-8 shadow-2xl">
        <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-purple-500 via-blue-500 to-emerald-500"></div>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
          <div>
            <div className="flex flex-wrap items-center gap-3 mb-3">
              <span
                className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
                  championship.status === 'ongoing'
                    ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                    : championship.status === 'finished'
                    ? 'bg-slate-800 text-slate-300 border border-slate-700'
                    : 'bg-amber-500/10 text-amber-400 border border-amber-500/30'
                }`}
              >
                {championship.status === 'ongoing' ? '● Em Andamento' : championship.status === 'finished' ? 'Finalizado' : 'Em Breve'}
              </span>

              <span className="px-3 py-1 rounded-full bg-purple-500/10 border border-purple-500/30 text-purple-300 text-xs font-mono font-bold uppercase">
                Formato: {championship.defaultFormat || 'MD3'}
              </span>

              {championship.startDate && (
                <span className="text-xs text-slate-500">
                  {new Date(championship.startDate).toLocaleDateString('pt-BR')} {championship.endDate ? `até ${new Date(championship.endDate).toLocaleDateString('pt-BR')}` : ''}
                </span>
              )}
            </div>

            <h1 className="text-3xl md:text-5xl font-gaming font-bold text-white tracking-tight">
              {championship.name}
            </h1>

            <p className="text-slate-400 text-sm md:text-base mt-2 max-w-2xl">
              {championship.description || 'Campeonato oficial com modelo de partidas MD1, MD3 e MD5, estatísticas detalhadas e rankings dos times.'}
            </p>
          </div>

          {winnerTeam && (
            <div className="bg-gradient-to-br from-amber-500/10 to-amber-500/5 border border-amber-500/30 p-5 rounded-2xl flex items-center gap-4">
              {resolveTeamLogo(winnerTeam) ? (
                <div className="w-12 h-12 rounded-xl bg-slate-950 border border-amber-500/40 overflow-hidden shadow-inner flex-shrink-0">
                  <img src={resolveTeamLogo(winnerTeam)} alt={winnerTeam.name} className="w-full h-full object-cover" />
                </div>
              ) : (
                <div className="w-12 h-12 rounded-xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-2xl shadow-inner flex-shrink-0">
                  🏆
                </div>
              )}
              <div>
                <span className="text-[10px] text-amber-400 font-bold uppercase tracking-widest block">Grande Campeão</span>
                <span className="text-xl font-gaming font-bold text-white block">{winnerTeam.name}</span>
                <span className="text-xs text-slate-400 font-mono">Tag: [{winnerTeam.tag}]</span>
              </div>
            </div>
          )}
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-2 mt-8 pt-6 border-t border-slate-800/80 overflow-x-auto">
          <button
            onClick={() => setActiveTab('matches')}
            className={`px-5 py-2.5 rounded-xl font-bold text-xs transition-all whitespace-nowrap flex items-center gap-2 ${
              activeTab === 'matches'
                ? 'bg-purple-600 text-white shadow-lg shadow-purple-600/20'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
            }`}
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z"></path>
            </svg>
            Partidas & Confrontos ({champMatches.length})
          </button>

          <button
            onClick={() => setActiveTab('standings')}
            className={`px-5 py-2.5 rounded-xl font-bold text-xs transition-all whitespace-nowrap flex items-center gap-2 ${
              activeTab === 'standings'
                ? 'bg-purple-600 text-white shadow-lg shadow-purple-600/20'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
            }`}
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"></path>
            </svg>
            Tabela de Classificação ({champTeams.length})
          </button>

          <button
            onClick={() => setActiveTab('teams')}
            className={`px-5 py-2.5 rounded-xl font-bold text-xs transition-all whitespace-nowrap flex items-center gap-2 ${
              activeTab === 'teams'
                ? 'bg-purple-600 text-white shadow-lg shadow-purple-600/20'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
            }`}
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"></path>
            </svg>
            Times & Elencos ({champTeams.length})
          </button>

          <button
            onClick={() => setActiveTab('players')}
            className={`px-5 py-2.5 rounded-xl font-bold text-xs transition-all whitespace-nowrap flex items-center gap-2 ${
              activeTab === 'players'
                ? 'bg-purple-600 text-white shadow-lg shadow-purple-600/20'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
            }`}
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"></path>
            </svg>
            Estatísticas dos Jogadores ({championshipPlayersStats.length})
          </button>
        </div>
      </div>

      {/* TAB CONTENT: MATCHES */}
      {activeTab === 'matches' && (
        <div className="space-y-6">
          {stages.length > 1 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-2">
              <button
                onClick={() => setStageFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  stageFilter === 'all' ? 'bg-slate-700 text-white' : 'bg-slate-900 text-slate-400 hover:text-slate-200'
                }`}
              >
                Todas as Etapas
              </button>
              {stages.map(st => (
                <button
                  key={st}
                  onClick={() => setStageFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                    stageFilter === st ? 'bg-purple-600 text-white' : 'bg-slate-900 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          )}

          {filteredMatches.length === 0 ? (
            <div className="bg-slate-900/50 border border-slate-800 rounded-3xl p-12 text-center">
              <svg className="w-12 h-12 text-slate-600 mx-auto mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z"></path>
              </svg>
              <h3 className="text-lg font-bold text-slate-300">Nenhuma partida registrada nesta etapa</h3>
              <p className="text-slate-500 text-xs mt-1 mb-4">
                Cadastre confrontos entre os times participantes e alimente os placares com prints.
              </p>
              {isAdmin && onOpenAdminForMatch && (
                <button
                  onClick={() => onOpenAdminForMatch()}
                  className="bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold px-5 py-2.5 rounded-xl shadow-lg"
                >
                  Criar Partida no Admin
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {filteredMatches.map(match => {
                const team1 = champTeams.find(t => t.id === match.team1Id);
                const team2 = champTeams.find(t => t.id === match.team2Id);
                const t1Name = team1?.name || 'Time 1';
                const t2Name = team2?.name || 'Time 2';
                const isFinished = match.status === 'finished';
                const isLive = match.status === 'live';
                const t1Won = isFinished && match.team1Score > match.team2Score;
                const t2Won = isFinished && match.team2Score > match.team1Score;

                return (
                  <div
                    key={match.id}
                    onClick={() => onSelectMatch(match.id)}
                    className="group bg-slate-900/80 hover:bg-slate-850 border border-slate-800 hover:border-purple-500/50 rounded-2xl p-5 md:p-6 transition-all duration-200 cursor-pointer shadow-lg hover:shadow-purple-500/10 relative overflow-hidden"
                  >
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                      {/* Left: Stage, Format, Date */}
                      <div className="flex items-center gap-3">
                        <span className="px-3 py-1 rounded-md bg-slate-800 border border-slate-700 text-xs font-bold text-slate-300 uppercase">
                          {match.stage || 'Partida'}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-md bg-purple-950/80 border border-purple-500/30 text-purple-300 text-xs font-mono font-bold">
                          {match.format}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                            isLive
                              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 animate-pulse'
                              : isFinished
                              ? 'bg-slate-800 text-slate-400 border border-slate-700'
                              : 'bg-amber-500/10 text-amber-400 border border-amber-500/30'
                          }`}
                        >
                          {isLive ? 'AO VIVO' : isFinished ? 'Finalizada' : 'Agendada'}
                        </span>
                      </div>

                      {/* Center: Head to Head Score */}
                      <div className="flex items-center justify-center gap-3 md:gap-5 flex-1">
                        <div className={`flex-1 flex items-center justify-end gap-2.5 min-w-0 font-bold text-base md:text-xl ${t1Won ? 'text-emerald-400' : 'text-slate-300'}`}>
                          <span className="truncate">
                            {t1Name}
                            {team1?.tag && <span className="text-xs text-slate-500 ml-1">[{team1.tag}]</span>}
                          </span>
                          {renderTeamBadge(team1, 'w-8 h-8 md:w-9 md:h-9', 'text-[10px]')}
                        </div>

                        <div className="flex items-center gap-3 bg-slate-950 px-4 py-2 rounded-xl border border-slate-800 shadow-inner flex-shrink-0">
                          <span className={`text-2xl md:text-3xl font-gaming font-bold ${t1Won ? 'text-emerald-400' : isFinished ? 'text-rose-400' : 'text-slate-300'}`}>
                            {match.team1Score}
                          </span>
                          <span className="text-slate-600 font-bold text-xs">X</span>
                          <span className={`text-2xl md:text-3xl font-gaming font-bold ${t2Won ? 'text-emerald-400' : isFinished ? 'text-rose-400' : 'text-slate-300'}`}>
                            {match.team2Score}
                          </span>
                        </div>

                        <div className={`flex-1 flex items-center justify-start gap-2.5 min-w-0 font-bold text-base md:text-xl ${t2Won ? 'text-emerald-400' : 'text-slate-300'}`}>
                          {renderTeamBadge(team2, 'w-8 h-8 md:w-9 md:h-9', 'text-[10px]')}
                          <span className="truncate">
                            {team2?.tag && <span className="text-xs text-slate-500 mr-1">[{team2.tag}]</span>}
                            {t2Name}
                          </span>
                        </div>
                      </div>

                      {/* Right: Maps Chips & Action */}
                      <div className="flex items-center justify-between md:justify-end gap-3">
                        {match.maps && match.maps.length > 0 && (
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {match.maps.map(mp => (
                              <span
                                key={mp.mapNumber}
                                className="px-2 py-1 rounded bg-slate-800/80 border border-slate-700/80 text-[10px] text-slate-300 font-mono"
                                title={`${mp.mapName}: ${mp.team1Score} x ${mp.team2Score}`}
                              >
                                {mp.mapName} ({mp.team1Score}x{mp.team2Score})
                              </span>
                            ))}
                          </div>
                        )}

                        <span className="text-xs font-bold text-purple-400 group-hover:text-purple-300 flex items-center gap-1 transition-colors whitespace-nowrap bg-purple-500/10 px-3 py-1.5 rounded-lg border border-purple-500/20">
                          Ver Estatísticas
                          <svg className="w-4 h-4 transform group-hover:translate-x-1 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7"></path>
                          </svg>
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB CONTENT: STANDINGS (TODAS AS TABELAS DO CAMPEONATO) */}
      {activeTab === 'standings' && (
        <div className="bg-slate-900/90 border border-slate-800 rounded-3xl overflow-hidden shadow-2xl space-y-0">
          <div className="p-6 border-b border-slate-800 bg-slate-950/40 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-gaming font-bold text-white flex items-center gap-2">
                <span>📋</span> Tabelas do Campeonato
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Classificação por pontos, chaveamento de playoffs e desempenho por mapa.
              </p>
            </div>

            {/* Sub-Tabs de Tabelas */}
            <div className="flex items-center gap-1.5 bg-slate-900 p-1 rounded-xl border border-slate-800">
              <button
                type="button"
                onClick={() => setStandingsSubTab('points')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  standingsSubTab === 'points'
                    ? 'bg-purple-600 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                📊 Classificação Geral ({champTeams.length})
              </button>
              <button
                type="button"
                onClick={() => setStandingsSubTab('playoffs')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  standingsSubTab === 'playoffs'
                    ? 'bg-purple-600 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                🏆 Playoffs / Mata-Mata ({playoffMatches.length})
              </button>
              <button
                type="button"
                onClick={() => setStandingsSubTab('maps')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  standingsSubTab === 'maps'
                    ? 'bg-purple-600 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                🗺️ Tabela por Mapas ({mapStandings.length})
              </button>
            </div>
          </div>

          {/* SUB-TAB 1: TABELA DE PONTOS / CLASSIFICAÇÃO */}
          {standingsSubTab === 'points' && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-400 bg-slate-950/60">
                    <th className="p-4 pl-6 text-center w-12">#</th>
                    <th className="p-4">Time</th>
                    <th className="p-4 text-center w-20">PJ</th>
                    <th className="p-4 text-center w-20 text-emerald-400">V</th>
                    <th className="p-4 text-center w-20 text-rose-400">D</th>
                    <th className="p-4 text-center w-24">RP</th>
                    <th className="p-4 text-center w-24">RC</th>
                    <th className="p-4 text-center w-24">Saldo</th>
                    <th className="p-4 text-center w-24 pr-6 text-purple-400 font-extrabold">PTS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-sm">
                  {teamStandings.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="p-8 text-center text-slate-500">
                        Nenhum time cadastrado neste campeonato.
                      </td>
                    </tr>
                  ) : (
                    teamStandings.map((st, idx) => {
                      const diff = st.roundsWon - st.roundsLost;
                      return (
                        <tr key={st.team.id} className="hover:bg-slate-800/30 transition-colors">
                          <td className="p-4 pl-6 text-center font-bold">
                            <span
                              className={`w-6 h-6 rounded-full inline-flex items-center justify-center text-xs ${
                                idx === 0
                                  ? 'bg-amber-500 text-slate-950 font-black shadow-lg shadow-amber-500/30'
                                  : idx === 1
                                  ? 'bg-slate-300 text-slate-950 font-black'
                                  : idx === 2
                                  ? 'bg-amber-700 text-white font-black'
                                  : 'text-slate-400'
                              }`}
                            >
                              {idx + 1}
                            </span>
                          </td>
                          <td className="p-4 font-bold text-white flex items-center gap-3">
                            <div
                              onClick={() => onSelectTeam?.(st.team.tag || st.team.name)}
                              className={onSelectTeam ? 'cursor-pointer hover:scale-105 transition-transform flex-shrink-0' : 'flex-shrink-0'}
                            >
                              {renderTeamBadge(st.team, 'w-8 h-8', 'text-[10px]')}
                            </div>
                            <span
                              onClick={() => onSelectTeam?.(st.team.tag || st.team.name)}
                              className={onSelectTeam ? 'cursor-pointer hover:text-purple-400 transition-colors' : ''}
                            >
                              {st.team.name}
                            </span>
                            <span className="text-xs text-slate-500 font-mono">[{st.team.tag}]</span>
                          </td>
                          <td className="p-4 text-center font-mono text-slate-300">{st.played}</td>
                          <td className="p-4 text-center font-mono text-emerald-400 font-bold">{st.won}</td>
                          <td className="p-4 text-center font-mono text-rose-400">{st.lost}</td>
                          <td className="p-4 text-center font-mono text-slate-300">{st.roundsWon}</td>
                          <td className="p-4 text-center font-mono text-slate-400">{st.roundsLost}</td>
                          <td className={`p-4 text-center font-mono font-bold ${diff > 0 ? 'text-emerald-400' : diff < 0 ? 'text-rose-400' : 'text-slate-400'}`}>
                            {diff > 0 ? `+${diff}` : diff}
                          </td>
                          <td className="p-4 text-center font-mono font-black text-purple-400 pr-6 text-base">
                            {st.points}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* SUB-TAB 2: TABELA DE PLAYOFFS / MATA-MATA (BRACKET) */}
          {standingsSubTab === 'playoffs' && (
            <div className="p-6 space-y-6">
              {playoffMatches.length === 0 ? (
                <div className="text-center py-12 text-slate-500">
                  <div className="text-4xl mb-3">🏆</div>
                  <h4 className="text-base font-bold text-slate-300">Nenhum confronto de Playoffs cadastrado</h4>
                  <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                    Acesse o Painel de Administração e use o botão <strong>"1-Click: Criar Todas as Tabelas"</strong> para gerar as Semifinais e Grande Final automaticamente.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {playoffMatches.map(m => {
                    const t1 = champTeams.find(t => t.id === m.team1Id);
                    const t2 = champTeams.find(t => t.id === m.team2Id);
                    const isFinished = m.status === 'finished';
                    const t1Won = isFinished && m.team1Score > m.team2Score;
                    const t2Won = isFinished && m.team2Score > m.team1Score;

                    return (
                      <div
                        key={m.id}
                        onClick={() => onSelectMatch(m.id)}
                        className="bg-slate-950/80 border border-slate-800 hover:border-purple-500/50 rounded-2xl p-4 cursor-pointer transition-all hover:scale-[1.01]"
                      >
                        <div className="flex items-center justify-between text-xs mb-3 pb-2 border-b border-slate-800">
                          <span className="font-bold text-purple-300 uppercase tracking-wider text-[11px]">
                            {m.stage}
                          </span>
                          <span className="font-mono bg-purple-950 text-purple-400 px-2 py-0.5 rounded text-[10px] font-bold">
                            {m.format}
                          </span>
                        </div>

                        <div className="space-y-2">
                          <div className={`flex items-center justify-between p-2 rounded-xl ${
                            t1Won ? 'bg-emerald-950/40 border border-emerald-500/30' : 'bg-slate-900'
                          }`}>
                            <div className="flex items-center gap-2 min-w-0">
                              {renderTeamBadge(t1, 'w-6 h-6', 'text-[9px]', 'rounded-md')}
                              <span className={`text-xs font-bold truncate ${t1Won ? 'text-emerald-300' : 'text-slate-200'}`}>
                                {t1?.name || 'Time 1'}
                              </span>
                            </div>
                            <span className="text-sm font-gaming font-bold">{m.team1Score}</span>
                          </div>

                          <div className={`flex items-center justify-between p-2 rounded-xl ${
                            t2Won ? 'bg-emerald-950/40 border border-emerald-500/30' : 'bg-slate-900'
                          }`}>
                            <div className="flex items-center gap-2 min-w-0">
                              {renderTeamBadge(t2, 'w-6 h-6', 'text-[9px]', 'rounded-md')}
                              <span className={`text-xs font-bold truncate ${t2Won ? 'text-emerald-300' : 'text-slate-200'}`}>
                                {t2?.name || 'Time 2'}
                              </span>
                            </div>
                            <span className="text-sm font-gaming font-bold">{m.team2Score}</span>
                          </div>
                        </div>

                        <div className="mt-3 text-[10px] text-slate-500 flex justify-between items-center">
                          <span>Status: {isFinished ? '✓ Finalizada' : '⏳ Agendada'}</span>
                          <span className="text-purple-400 font-bold hover:underline">Ver Detalhes →</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* SUB-TAB 3: TABELA POR MAPAS */}
          {standingsSubTab === 'maps' && (
            <div className="overflow-x-auto">
              {mapStandings.length === 0 ? (
                <div className="p-8 text-center text-slate-500">
                  Nenhum mapa registrado neste campeonato ainda.
                </div>
              ) : (
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-400 bg-slate-950/60">
                      <th className="p-4 pl-6">Mapa</th>
                      <th className="p-4 text-center">Partidas Disputadas</th>
                      <th className="p-4 text-center">Total de Rounds</th>
                      <th className="p-4 text-center text-emerald-400">Vitórias Time 1</th>
                      <th className="p-4 text-center text-rose-400">Vitórias Time 2</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 text-sm">
                    {mapStandings.map(mp => (
                      <tr key={mp.mapName} className="hover:bg-slate-800/30 transition-colors">
                        <td className="p-4 pl-6 font-bold text-white flex items-center gap-2 font-mono">
                          <span>🗺️</span> {mp.mapName}
                        </td>
                        <td className="p-4 text-center font-mono font-bold text-purple-400">{mp.timesPlayed}</td>
                        <td className="p-4 text-center font-mono text-slate-300">{mp.totalRounds}</td>
                        <td className="p-4 text-center font-mono text-emerald-400">{mp.t1Wins}</td>
                        <td className="p-4 text-center font-mono text-rose-400">{mp.t2Wins}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB CONTENT: TEAMS & ROSTERS */}
      {activeTab === 'teams' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {champTeams.length === 0 ? (
            <div className="col-span-2 bg-slate-900/50 border border-slate-800 rounded-3xl p-12 text-center text-slate-500">
              Nenhum time cadastrado neste campeonato. Cadastre times no painel de administração.
            </div>
          ) : (
            champTeams.map(team => {
              const rosterPlayers = team.playerIds.map(pid => players.find(p => p.id === pid)).filter(Boolean) as Player[];

              return (
                <div key={team.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl relative overflow-hidden">
                  <div
                    className="absolute top-0 left-0 w-full h-1"
                    style={{ backgroundColor: team.color || '#3b82f6' }}
                  ></div>

                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-3">
                      <div
                        onClick={() => onSelectTeam?.(team.tag || team.name)}
                        className={`flex-shrink-0 ${
                          onSelectTeam ? 'cursor-pointer hover:scale-105 transition-transform' : ''
                        }`}
                        title={onSelectTeam ? `Ver perfil do time ${team.name}` : undefined}
                      >
                        {renderTeamBadge(team, 'w-10 h-10', 'text-xs', 'rounded-xl')}
                      </div>
                      <div>
                        <h4 
                          onClick={() => onSelectTeam?.(team.tag || team.name)}
                          className={`text-xl font-gaming font-bold text-white ${
                            onSelectTeam ? 'cursor-pointer hover:text-purple-400 transition-colors' : ''
                          }`}
                        >
                          {team.name}
                        </h4>
                        <span className="text-xs text-slate-400 font-mono">Sigla: [{team.tag}]</span>
                      </div>
                    </div>

                    <span className="text-xs px-3 py-1 rounded-full bg-slate-800 border border-slate-700 text-slate-300 font-bold">
                      {rosterPlayers.length} Jogadores
                    </span>
                  </div>

                  <div className="space-y-2 mt-4">
                    <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block">Elenco Escalado:</span>
                    {rosterPlayers.length === 0 ? (
                      <p className="text-xs text-slate-600 italic py-2">Nenhum jogador escalado para este time ainda.</p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {rosterPlayers.map(p => (
                          <div 
                            key={p.id} 
                            onClick={() => onSelectPlayer?.(p.id)}
                            className={`flex items-center gap-2.5 p-2 bg-slate-800/40 rounded-xl border border-slate-700/50 transition-all ${
                              onSelectPlayer ? 'hover:bg-purple-950/40 hover:border-purple-500/50 cursor-pointer group' : ''
                            }`}
                          >
                            <div className="w-8 h-8 rounded-full overflow-hidden bg-slate-800 border border-slate-700 flex-shrink-0 group-hover:border-purple-400">
                              {p.avatarUrl ? (
                                <img src={p.avatarUrl} alt={p.nick} className="w-full h-full object-cover" />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-xs font-bold text-purple-400">
                                  {p.nick.slice(0, 2).toUpperCase()}
                                </div>
                              )}
                            </div>
                            <div className="overflow-hidden flex-1">
                              <span className="text-xs font-bold text-slate-200 group-hover:text-purple-300 transition-colors truncate block">
                                {p.nick}
                              </span>
                              {p.steamUrl && (
                                <a
                                  href={p.steamUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  className="text-[10px] text-blue-400 hover:underline truncate block"
                                >
                                  Steam ↗
                                </a>
                              )}
                            </div>
                            {onSelectPlayer && (
                              <span className="text-[10px] text-purple-400 opacity-0 group-hover:opacity-100 transition-opacity">
                                ↗
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB CONTENT: PLAYERS STATS */}
      {activeTab === 'players' && (
        <div className="bg-slate-900/90 border border-slate-800 rounded-3xl overflow-hidden shadow-2xl">
          <div className="p-6 border-b border-slate-800 bg-slate-950/40 flex justify-between items-center">
            <div>
              <h3 className="text-lg font-bold text-white">Ranking de Jogadores do Campeonato</h3>
              <p className="text-xs text-slate-400 mt-0.5">Estatísticas acumuladas em todos os mapas disputados deste campeonato.</p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-400 bg-slate-950/60">
                  <th className="p-4 pl-6 text-center w-12">#</th>
                  <th className="p-4">Jogador</th>
                  <th className="p-4">Time</th>
                  <th className="p-4 text-center w-20">Mapas</th>
                  <th className="p-4 text-center w-20 text-emerald-400">Kills</th>
                  <th className="p-4 text-center w-20 text-rose-400">Deaths</th>
                  <th className="p-4 text-center w-20 text-sky-400">Assists</th>
                  <th className="p-4 text-center w-20 text-purple-400">%HS</th>
                  <th className="p-4 text-center w-24 text-amber-400">ADR</th>
                  <th className="p-4 text-center w-24 pr-6 text-emerald-400 font-extrabold">K/D</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 text-sm">
                {championshipPlayersStats.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="p-8 text-center text-slate-500">
                      Nenhuma estatística de jogador registrada ainda para este campeonato.
                    </td>
                  </tr>
                ) : (
                  championshipPlayersStats.map((item, idx) => (
                    <tr 
                      key={item.player.id} 
                      onClick={() => onSelectPlayer?.(item.player.id)}
                      className={`transition-colors ${
                        onSelectPlayer ? 'hover:bg-purple-950/30 cursor-pointer group' : 'hover:bg-slate-800/30'
                      }`}
                    >
                      <td className="p-4 pl-6 text-center font-bold text-slate-400">{idx + 1}</td>
                      <td className="p-4 font-bold text-white flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full overflow-hidden bg-slate-800 border border-slate-700 flex-shrink-0 group-hover:border-purple-400">
                          {item.player.avatarUrl ? (
                            <img src={item.player.avatarUrl} alt={item.player.nick} className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-xs font-bold text-purple-400">
                              {item.player.nick.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                        </div>
                        <span className="group-hover:text-purple-300 transition-colors">{item.player.nick}</span>
                        {onSelectPlayer && (
                          <span className="text-[10px] text-purple-400 opacity-0 group-hover:opacity-100 transition-opacity">
                            ↗
                          </span>
                        )}
                      </td>
                      <td className="p-4 text-xs text-slate-400 font-medium">
                        <div className="flex items-center gap-2">
                          {renderTeamBadge(item.team, 'w-5 h-5', 'text-[8px]', 'rounded-md')}
                          <span className="truncate">{item.teamName}</span>
                        </div>
                      </td>
                      <td className="p-4 text-center font-mono text-slate-300">{item.matchesCount}</td>
                      <td className="p-4 text-center font-mono text-emerald-400 font-bold">{item.kills}</td>
                      <td className="p-4 text-center font-mono text-rose-400">{item.deaths}</td>
                      <td className="p-4 text-center font-mono text-sky-400">{item.assists}</td>
                      <td className="p-4 text-center font-mono text-purple-400">{item.avgHs}%</td>
                      <td className="p-4 text-center font-mono text-amber-400 font-bold">{item.adr}</td>
                      <td className="p-4 text-center font-mono font-bold text-emerald-400 pr-6 text-base">
                        {item.kd.toFixed(2)}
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

export default ChampionshipDetail;
