import React, { useState, useMemo } from 'react';
import { Championship, ChampionshipTeam, ChampionshipMatch, Player, PlayerStats } from '../types';
import { getPlayerAvatar } from '../utils';

interface TeamsHubProps {
  teams: ChampionshipTeam[];
  championships: Championship[];
  matches: ChampionshipMatch[];
  players: Player[];
  stats: PlayerStats[];
  onSelectPlayer: (playerId: string) => void;
  onSelectTeam?: (teamKey: string) => void;
  onSelectChampionship: (championshipId: string) => void;
}

export const TeamsHub: React.FC<TeamsHubProps> = ({
  teams,
  championships,
  matches,
  players,
  stats,
  onSelectPlayer,
  onSelectTeam,
  onSelectChampionship
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedChampFilter, setSelectedChampFilter] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'by_edition' | 'by_franchise'>('by_edition');

  // Filtra times por campeonato e termo de busca
  const filteredTeams = useMemo(() => {
    return teams.filter(t => {
      if (selectedChampFilter !== 'all' && t.championshipId !== selectedChampFilter) {
        return false;
      }

      if (searchTerm.trim()) {
        const term = searchTerm.toLowerCase();
        const matchesName = t.name.toLowerCase().includes(term);
        const matchesTag = t.tag.toLowerCase().includes(term);
        
        // Verifica se algum jogador na lineup corresponde à busca
        const rosterPlayers = t.playerIds.map(pid => players.find(p => p.id === pid)).filter(Boolean);
        const matchesPlayer = rosterPlayers.some(p => p?.nick.toLowerCase().includes(term));

        if (!matchesName && !matchesTag && !matchesPlayer) {
          return false;
        }
      }

      return true;
    });
  }, [teams, selectedChampFilter, searchTerm, players]);

  // Agrupamento por franquia (mesmo nome/tag em diferentes edições)
  const franchiseGroups = useMemo(() => {
    const map: Record<string, {
      name: string;
      tag: string;
      color: string;
      instances: {
        team: ChampionshipTeam;
        championship?: Championship;
      }[];
    }> = {};

    teams.forEach(t => {
      const champ = championships.find(c => c.id === t.championshipId);
      const key = (t.tag || t.name).toUpperCase().trim();

      if (!map[key]) {
        map[key] = {
          name: t.name,
          tag: t.tag,
          color: t.color || '#3b82f6',
          instances: []
        };
      }

      map[key].instances.push({ team: t, championship: champ });
    });

    return Object.values(map).filter(group => {
      if (!searchTerm.trim()) return true;
      const term = searchTerm.toLowerCase();
      const matchesName = group.name.toLowerCase().includes(term);
      const matchesTag = group.tag.toLowerCase().includes(term);
      const matchesAnyPlayer = group.instances.some(inst => {
        const roster = inst.team.playerIds.map(pid => players.find(p => p.id === pid));
        return roster.some(p => p?.nick.toLowerCase().includes(term));
      });
      return matchesName || matchesTag || matchesAnyPlayer;
    });
  }, [teams, championships, players, searchTerm]);

  // Estatísticas calculadas para um time específico em um campeonato
  const getTeamStats = (team: ChampionshipTeam) => {
    const teamMatches = matches.filter(
      m => m.championshipId === team.championshipId && (m.team1Id === team.id || m.team2Id === team.id)
    );

    let played = 0;
    let wins = 0;
    let losses = 0;
    let roundsWon = 0;
    let roundsLost = 0;

    teamMatches.forEach(m => {
      if (m.status === 'finished') {
        played++;
        const isTeam1 = m.team1Id === team.id;
        if (isTeam1) {
          if (m.team1Score > m.team2Score) wins++;
          else losses++;
        } else {
          if (m.team2Score > m.team1Score) wins++;
          else losses++;
        }
      }

      m.maps.forEach(mp => {
        const isTeam1 = m.team1Id === team.id;
        if (isTeam1) {
          roundsWon += mp.team1Score;
          roundsLost += mp.team2Score;
        } else {
          roundsWon += mp.team2Score;
          roundsLost += mp.team1Score;
        }
      });
    });

    const champ = championships.find(c => c.id === team.championshipId);
    const isChampion = champ?.status === 'finished' && champ.winnerTeamId === team.id;

    return {
      played,
      wins,
      losses,
      roundsWon,
      roundsLost,
      winRate: played > 0 ? Math.round((wins / played) * 100) : 0,
      isChampion,
      championship: champ
    };
  };

  const totalRegisteredTeams = new Set(teams.map(t => (t.tag || t.name).toUpperCase())).size;
  const totalLineupsCount = teams.length;

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      {/* Top Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-slate-900 via-blue-950/40 to-slate-900 border border-blue-500/20 p-8 shadow-2xl">
        <div className="absolute top-0 right-0 w-96 h-96 bg-blue-600/10 rounded-full blur-3xl pointer-events-none"></div>
        <div className="absolute bottom-0 left-0 w-80 h-80 bg-purple-600/10 rounded-full blur-3xl pointer-events-none"></div>

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/30 text-blue-400 text-xs font-bold uppercase tracking-widest mb-3">
              <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse"></span>
              Histórico de Equipes & Lineups
            </div>
            <h2 className="text-3xl md:text-5xl font-gaming font-bold text-white tracking-tight">
              Times e Escalações X5
            </h2>
            <p className="text-slate-400 text-sm md:text-base mt-2 max-w-xl">
              Confira todos os times cadastrados, suas formações em cada campeonato e clique em qualquer jogador para ver o perfil completo.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 bg-slate-950/70 border border-slate-800 p-4 rounded-2xl shadow-inner text-center">
            <div className="px-3">
              <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block">Franquias</span>
              <span className="text-2xl md:text-3xl font-gaming font-bold text-blue-400">{totalRegisteredTeams}</span>
            </div>
            <div className="px-3 border-l border-slate-800">
              <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block">Lineups em Torneios</span>
              <span className="text-2xl md:text-3xl font-gaming font-bold text-emerald-400">{totalLineupsCount}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Filter and Search Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* Toggle Mode */}
        <div className="flex items-center gap-1 bg-slate-900/90 p-1.5 rounded-xl border border-slate-800">
          <button
            onClick={() => setViewMode('by_edition')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
              viewMode === 'by_edition' ? 'bg-blue-600 text-white shadow-md' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            📋 Por Campeonato / Edição
          </button>
          <button
            onClick={() => setViewMode('by_franchise')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
              viewMode === 'by_franchise' ? 'bg-blue-600 text-white shadow-md' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            🛡️ Por Equipe (Histórico Completo)
          </button>
        </div>

        {/* Filter and Search */}
        <div className="flex flex-col sm:flex-row items-center gap-3 w-full md:w-auto">
          {viewMode === 'by_edition' && (
            <select
              value={selectedChampFilter}
              onChange={(e) => setSelectedChampFilter(e.target.value)}
              className="w-full sm:w-60 bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 font-bold outline-none focus:border-blue-500"
            >
              <option value="all">Todos os Campeonatos</option>
              {championships.map(c => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          )}

          <div className="relative w-full sm:w-72">
            <svg className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path>
            </svg>
            <input
              type="text"
              placeholder="Buscar por time, tag ou jogador..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-10 pr-4 py-2 text-xs text-slate-200 placeholder:text-slate-500 outline-none focus:border-blue-500 transition-colors"
            />
          </div>
        </div>
      </div>

      {/* ------------------------------------------------------------------ */}
      {/* MODO 1: VISUALIZAÇÃO POR EDIÇÃO / CAMPEONATO */}
      {/* ------------------------------------------------------------------ */}
      {viewMode === 'by_edition' && (
        <div className="space-y-6">
          {filteredTeams.length === 0 ? (
            <div className="bg-slate-900/50 border border-slate-800 rounded-3xl p-12 text-center text-slate-500">
              <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-blue-500/10 flex items-center justify-center text-blue-400 text-2xl">
                🛡️
              </div>
              <h3 className="text-xl font-bold text-slate-200">Nenhum time encontrado</h3>
              <p className="text-slate-400 text-sm mt-1">Verifique os filtros selecionados ou cadastre novos times no painel Admin.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {filteredTeams.map(team => {
                const teamStats = getTeamStats(team);
                const rosterPlayers = team.playerIds.map(pid => players.find(p => p.id === pid)).filter(Boolean) as Player[];

                return (
                  <div
                    key={team.id}
                    className="bg-slate-900/90 border border-slate-800 hover:border-blue-500/40 rounded-3xl p-6 shadow-xl relative overflow-hidden transition-all duration-300 flex flex-col justify-between"
                  >
                    {/* Top colored stripe */}
                    <div
                      className="absolute top-0 left-0 w-full h-1.5"
                      style={{ backgroundColor: team.color || '#3b82f6' }}
                    ></div>

                    <div>
                      {/* Team Header */}
                      <div className="flex items-start justify-between gap-4 mb-4">
                        <div className="flex items-center gap-3.5">
                          <div
                            className="w-12 h-12 rounded-2xl flex items-center justify-center font-gaming text-xl font-bold text-white shadow-xl flex-shrink-0"
                            style={{ backgroundColor: team.color || '#3b82f6' }}
                          >
                            {team.tag || team.name.slice(0, 3)}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <h3 className="text-xl font-gaming font-bold text-white">{team.name}</h3>
                              <span className="text-xs text-slate-400 font-mono">[{team.tag}]</span>
                            </div>
                            {teamStats.championship ? (
                              <button
                                onClick={() => onSelectChampionship(teamStats.championship!.id)}
                                className="text-xs text-blue-400 hover:underline flex items-center gap-1 font-medium mt-0.5"
                              >
                                <span>🏆</span> {teamStats.championship.name}
                              </button>
                            ) : (
                              <span className="text-xs text-emerald-400 font-mono mt-0.5 flex items-center gap-1">
                                <span>🌐</span> Time Global
                              </span>
                            )}
                          </div>
                        </div>

                        {teamStats.isChampion && (
                          <div className="flex items-center gap-1.5 bg-amber-500/20 border border-amber-500/40 px-3 py-1 rounded-full text-amber-300 text-xs font-bold shadow-sm flex-shrink-0">
                            <span>🏆</span> Campeão
                          </div>
                        )}
                      </div>

                      {/* Performance Bar in Championship */}
                      <div className="grid grid-cols-4 gap-2 bg-slate-950/80 p-3 rounded-2xl border border-slate-800 text-center mb-5 text-xs">
                        <div>
                          <span className="text-[10px] text-slate-500 font-bold uppercase block">Jogos</span>
                          <span className="font-mono font-bold text-slate-200">{teamStats.played}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-500 font-bold uppercase block">Vitórias</span>
                          <span className="font-mono font-bold text-emerald-400">{teamStats.wins}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-500 font-bold uppercase block">Derrotas</span>
                          <span className="font-mono font-bold text-rose-400">{teamStats.losses}</span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-500 font-bold uppercase block">Winrate</span>
                          <span className="font-mono font-bold text-purple-400">{teamStats.winRate}%</span>
                        </div>
                      </div>

                      {/* Lineup Showcase */}
                      <div>
                        <div className="flex items-center justify-between mb-2.5">
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-blue-400"></span>
                            Lineup Oficial ({rosterPlayers.length} Jogadores)
                          </span>
                          <span className="text-[10px] text-slate-500">Clique para abrir o perfil</span>
                        </div>

                        {rosterPlayers.length === 0 ? (
                          <p className="text-xs text-slate-600 italic py-3 bg-slate-950/40 rounded-xl text-center">
                            Nenhum jogador escalado para este time.
                          </p>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {rosterPlayers.map(p => {
                              // Busca KD do jogador neste campeonato
                              const pStat = stats.find(s => s.playerId === p.id && s.seasonId === team.championshipId);
                              const kd = pStat ? (pStat.deaths === 0 ? pStat.kills : pStat.kills / pStat.deaths).toFixed(2) : '-';

                              return (
                                <div
                                  key={p.id}
                                  onClick={() => onSelectPlayer(p.id)}
                                  className="group/player flex items-center justify-between p-2.5 bg-slate-950/70 hover:bg-blue-950/40 border border-slate-800 hover:border-blue-500/50 rounded-xl cursor-pointer transition-all duration-200"
                                >
                                  <div className="flex items-center gap-2.5 overflow-hidden">
                                    <div className="w-8 h-8 rounded-full overflow-hidden bg-slate-800 border border-slate-700 flex-shrink-0 group-hover/player:border-blue-400 transition-colors">
                                      <img src={getPlayerAvatar(p.avatarUrl)} alt={p.nick} className="w-full h-full object-cover" />
                                    </div>
                                    <div className="overflow-hidden">
                                      <span className="text-xs font-bold text-slate-200 group-hover/player:text-blue-300 transition-colors truncate block">
                                        {p.nick}
                                      </span>
                                      <span className="text-[10px] text-slate-500">K/D: {kd}</span>
                                    </div>
                                  </div>

                                  <span className="text-slate-600 group-hover/player:text-blue-400 transition-colors text-xs font-bold">
                                    →
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* Botão Perfil do Time */}
                      {onSelectTeam && (
                        <div className="mt-4 pt-3 border-t border-slate-800/80 flex justify-end">
                          <button
                            type="button"
                            onClick={() => onSelectTeam(team.tag || team.name)}
                            className="font-bold text-xs py-1.5 px-3.5 rounded-xl flex items-center gap-1.5 text-purple-300 hover:text-white bg-purple-950/40 hover:bg-purple-900/60 border border-purple-500/30 hover:border-purple-500/60 transition-all cursor-pointer shadow-sm"
                            title={`Abrir página de perfil do time ${team.name}`}
                          >
                            <span>🛡️</span>
                            <span>Perfil do time ↗</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* MODO 2: VISUALIZAÇÃO POR FRANQUIA / HISTÓRICO GLOBAL */}
      {/* ------------------------------------------------------------------ */}
      {viewMode === 'by_franchise' && (
        <div className="space-y-6">
          {franchiseGroups.length === 0 ? (
            <div className="bg-slate-900/50 border border-slate-800 rounded-3xl p-12 text-center text-slate-500">
              Nenhuma franquia encontrada.
            </div>
          ) : (
            franchiseGroups.map(group => {
              // Todos os jogadores que já passaram por esta franquia
              const allUniquePlayerIds = Array.from(new Set(group.instances.flatMap(inst => inst.team.playerIds)));
              const allPlayers = allUniquePlayerIds.map(pid => players.find(p => p.id === pid)).filter(Boolean) as Player[];

              // Títulos conquistados pela franquia
              const titles = group.instances.filter(inst => {
                const champ = inst.championship;
                return champ && champ.status === 'finished' && champ.winnerTeamId === inst.team.id;
              });

              return (
                <div
                  key={group.tag || group.name}
                  className="bg-slate-900 border border-slate-800 rounded-3xl p-6 md:p-8 shadow-xl relative overflow-hidden"
                >
                  <div className="absolute top-0 left-0 w-full h-1.5" style={{ backgroundColor: group.color }}></div>

                  {/* Header Franquia */}
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                    <div className="flex items-center gap-4">
                      <div
                        className="w-14 h-14 rounded-2xl flex items-center justify-center font-gaming text-2xl font-bold text-white shadow-xl flex-shrink-0"
                        style={{ backgroundColor: group.color }}
                      >
                        {group.tag}
                      </div>
                      <div>
                        <div className="flex items-center gap-3">
                          <h3 className="text-2xl font-gaming font-bold text-white">{group.name}</h3>
                          <span className="text-xs text-slate-400 font-mono">[{group.tag}]</span>
                        </div>
                        <p className="text-xs text-slate-400 mt-0.5">
                          Participou de <strong>{group.instances.length}</strong> edições de campeonatos &bull; <strong>{allPlayers.length}</strong> jogadores no histórico.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {titles.length > 0 && (
                        <div className="flex items-center gap-2 bg-amber-500/10 border border-amber-500/30 px-4 py-2 rounded-2xl">
                          <span className="text-xl">🏆</span>
                          <div>
                            <span className="text-[10px] text-amber-400 font-bold uppercase tracking-wider block">Conquistas</span>
                            <span className="text-xs font-bold text-white">{titles.length} Título(s) de Campeão</span>
                          </div>
                        </div>
                      )}

                      {onSelectTeam && (
                        <button
                          type="button"
                          onClick={() => onSelectTeam(group.tag || group.name)}
                          className="font-bold text-xs py-2 px-4 rounded-2xl flex items-center gap-1.5 text-purple-300 hover:text-white bg-purple-950/40 hover:bg-purple-900/60 border border-purple-500/30 hover:border-purple-500/60 transition-all cursor-pointer shadow-md"
                          title={`Abrir página de perfil da equipe ${group.name}`}
                        >
                          <span>🛡️</span>
                          <span>Perfil do time ↗</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Edições e Lineups Históricas */}
                  <div className="space-y-4">
                    <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
                      Escalações por Campeonato Disputado:
                    </span>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      {group.instances.map(({ team, championship }) => {
                        const roster = team.playerIds.map(pid => players.find(p => p.id === pid)).filter(Boolean) as Player[];
                        const isChampWinner = championship?.status === 'finished' && championship?.winnerTeamId === team.id;

                        return (
                          <div
                            key={team.id}
                            className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 flex flex-col justify-between"
                          >
                            <div className="flex items-center justify-between gap-2 mb-3">
                              <span className="text-xs font-bold text-slate-200 flex items-center gap-2">
                                <span>🏆</span> {championship?.name || 'Campeonato'}
                              </span>
                              {isChampWinner && (
                                <span className="text-[10px] font-bold bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded-full border border-amber-500/30">
                                  Campeão 🏆
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap gap-2">
                              {roster.map(p => (
                                <div
                                  key={p.id}
                                  onClick={() => onSelectPlayer(p.id)}
                                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-blue-950/50 border border-slate-800 hover:border-blue-500/40 cursor-pointer transition-colors"
                                  title={`Ver perfil de ${p.nick}`}
                                >
                                  <div className="w-5 h-5 rounded-full overflow-hidden bg-slate-800 flex-shrink-0">
                                    <img src={getPlayerAvatar(p.avatarUrl)} alt={p.nick} className="w-full h-full object-cover" />
                                  </div>
                                  <span className="text-xs text-slate-300 font-medium">{p.nick}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};

export default TeamsHub;
