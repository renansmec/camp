import React, { useState, useMemo } from 'react';
import { Championship, ChampionshipTeam, ChampionshipMatch, Player, PlayerStats } from '../types';
import { getPlayerAvatar, calculateHLTVTeamRankings, HLTVTeamRanking, TeamChampionshipEdition } from '../utils';

interface TeamsListProps {
  teams: ChampionshipTeam[];
  championships: Championship[];
  matches: ChampionshipMatch[];
  players: Player[];
  stats: PlayerStats[];
  onSelectPlayer: (playerId: string) => void;
  onSelectTeam?: (teamKey: string) => void;
  onSelectChampionship?: (championshipId: string) => void;
  onOpenAdmin?: () => void;
}

export const TeamsList: React.FC<TeamsListProps> = ({
  teams,
  championships,
  matches,
  players,
  stats,
  onSelectPlayer,
  onSelectTeam,
  onSelectChampionship,
  onOpenAdmin
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedChampFilter, setSelectedChampFilter] = useState<string>('all');
  const [expandedTeamKeys, setExpandedTeamKeys] = useState<Record<string, boolean>>({});
  const [activeSubTab, setActiveSubTab] = useState<Record<string, 'roster' | 'editions' | 'stats'>>({});

  // Consolidação e Ranking HLTV de equipes (pontuação válida a partir do término de um campeonato)
  const rankedTeams: HLTVTeamRanking[] = useMemo(() => {
    return calculateHLTVTeamRankings(teams, championships, matches, players);
  }, [teams, championships, matches, players]);

  // Filtro de pesquisa e campeonato
  const filteredRankedTeams = useMemo(() => {
    return rankedTeams.filter(team => {
      if (selectedChampFilter !== 'all') {
        const participated = team.editions.some(e => e.championship.id === selectedChampFilter);
        if (!participated) return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchName = team.name.toLowerCase().includes(q);
        const matchTag = team.tag.toLowerCase().includes(q);
        const matchPlayer = team.latestRoster.some(p => p.nick.toLowerCase().includes(q)) ||
          team.allPlayerIds.some(pid => {
            const p = players.find(pl => pl.id === pid);
            return p?.nick.toLowerCase().includes(q);
          });

        if (!matchName && !matchTag && !matchPlayer) return false;
      }

      return true;
    });
  }, [rankedTeams, selectedChampFilter, searchQuery, players]);

  // Controla expansão individual de times
  const toggleExpandTeam = (key: string) => {
    setExpandedTeamKeys(prev => ({
      ...prev,
      [key]: prev[key] === undefined ? false : !prev[key]
    }));
  };

  // Se nada foi expandido manualmente pelo usuário, por padrão o #1 fica aberto (exatamente como na HLTV)
  const isTeamExpanded = (key: string, rank: number) => {
    if (expandedTeamKeys[key] !== undefined) {
      return expandedTeamKeys[key];
    }
    // #1 aberto por padrão como no print
    return rank === 1;
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300 max-w-5xl mx-auto">
      {/* HLTV-style Header Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
          <div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-purple-500 animate-pulse"></span>
              <h1 className="text-xl sm:text-2xl font-gaming font-bold text-white tracking-wide uppercase">
                Ranking Mundial de Equipes X5
              </h1>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Tabela oficial de equipes e escalações atualizada com base no desempenho competitivo.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <span className="text-[11px] font-mono text-slate-400 bg-slate-950 px-3 py-1.5 rounded-lg border border-slate-800">
              {filteredRankedTeams.length} times rankeados
            </span>
          </div>
        </div>

        {/* Filtros rápidos e busca estilo HLTV */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 mt-4">
          <div className="relative flex-1">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar equipe, tag ou jogador (ex: Spirit, FURIA, FalleN)..."
              className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-4 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-purple-500 transition-colors font-mono"
            />
            <svg className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path>
            </svg>
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-2 text-[10px] text-slate-500 hover:text-slate-300"
              >
                ✕
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <select
              value={selectedChampFilter}
              onChange={(e) => setSelectedChampFilter(e.target.value)}
              className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-slate-300 outline-none focus:border-purple-500 shadow-sm"
            >
              <option value="all">Todos os Campeonatos</option>
              {championships.map(c => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>

            <button
              onClick={() => {
                const allKeys: Record<string, boolean> = {};
                filteredRankedTeams.forEach(t => allKeys[t.key] = true);
                setExpandedTeamKeys(allKeys);
              }}
              className="px-3 py-2 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-xl text-[11px] font-bold text-slate-400 hover:text-white transition-colors whitespace-nowrap"
            >
              Expandir Todos
            </button>
            <button
              onClick={() => setExpandedTeamKeys({})}
              className="px-3 py-2 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-xl text-[11px] font-bold text-slate-400 hover:text-white transition-colors whitespace-nowrap"
            >
              Recolher
            </button>
          </div>
        </div>
      </div>

      {/* LISTA DE TIMES ESTILO HLTV */}
      {filteredRankedTeams.length === 0 ? (
        <div className="text-center py-24 bg-slate-900/60 border border-slate-800 rounded-2xl shadow-xl">
          <div className="w-14 h-14 mx-auto mb-3 rounded-2xl bg-slate-800 flex items-center justify-center text-2xl">
            🛡️
          </div>
          <h3 className="text-base font-bold text-slate-300">Nenhuma equipe encontrada</h3>
          <p className="text-slate-500 text-xs mt-1 max-w-sm mx-auto">
            {searchQuery 
              ? `Nenhum time corresponde ao termo "${searchQuery}".`
              : 'Nenhuma equipe cadastrada ainda no sistema.'}
          </p>
          {onOpenAdmin && (
            <button
              onClick={onOpenAdmin}
              className="mt-4 px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-bold transition-all shadow-md"
            >
              ⚙️ Cadastrar Times no Admin
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          {filteredRankedTeams.map((team) => {
            const expanded = isTeamExpanded(team.key, team.rank);
            const currentSubTab = activeSubTab[team.key] || 'roster';

            // 5 slots de lineup garantidos para a visualização
            const displayRoster = [...team.latestRoster];
            while (displayRoster.length < 5 && team.allPlayerIds.length > displayRoster.length) {
              const nextId = team.allPlayerIds[displayRoster.length];
              const p = players.find(pl => pl.id === nextId);
              if (p && !displayRoster.some(r => r.id === p.id)) {
                displayRoster.push(p);
              } else {
                break;
              }
            }

            const activeIglId = team.iglPlayerId === ''
              ? ''
              : (team.iglPlayerId && displayRoster.some(p => p.id === team.iglPlayerId)
                  ? team.iglPlayerId
                  : (displayRoster[0]?.id || ''));

            return (
              <div 
                key={team.key}
                className="bg-slate-900/95 border border-slate-800/90 hover:border-slate-700/80 rounded-xl overflow-hidden shadow-lg transition-all"
              >
                {/* CABEÇALHO DO CARD (LINHA PRINCIPAL HLTV) */}
                <div 
                  onClick={() => toggleExpandTeam(team.key)}
                  className="px-4 py-3 flex items-center justify-between cursor-pointer hover:bg-slate-800/40 transition-colors select-none"
                >
                  <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                    {/* #1, #2, #3 Rank Number */}
                    <span className="font-gaming font-bold text-base sm:text-lg text-slate-400 w-8 sm:w-10 text-left flex-shrink-0">
                      #{team.rank}
                    </span>

                    {/* Logo do Time */}
                    <div 
                      onClick={(e) => {
                        if (onSelectTeam) {
                          e.stopPropagation();
                          onSelectTeam(team.key);
                        }
                      }}
                      className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center font-gaming text-sm sm:text-base font-black text-white shadow-md flex-shrink-0 border border-white/10 hover:opacity-90 transition-opacity"
                      style={{ backgroundColor: team.color || '#3b82f6' }}
                    >
                      {team.logoUrl ? (
                        <img src={team.logoUrl} alt={team.name} className="w-full h-full object-cover rounded-lg" />
                      ) : (
                        team.tag
                      )}
                    </div>

                    {/* Nome do Time + Pontos HLTV + Roster se recolhido */}
                    <div className="min-w-0">
                      <div className="flex items-baseline gap-2 truncate">
                        <span 
                          onClick={(e) => {
                            if (onSelectTeam) {
                              e.stopPropagation();
                              onSelectTeam(team.key);
                            }
                          }}
                          className="font-gaming font-bold text-base sm:text-lg text-white tracking-tight truncate hover:text-purple-400 transition-colors cursor-pointer"
                        >
                          {team.name}
                        </span>
                        <span className="text-xs font-mono text-slate-400">
                          ({team.points} Pontos)
                        </span>
                        {team.totalTrophies > 0 && (
                          <span className="text-xs text-amber-400" title={`${team.totalTrophies} títulos conquistados`}>
                            🏆 {team.totalTrophies}
                          </span>
                        )}
                      </div>

                      {/* Lineup recolhida: fotos e nicks */}
                      {!expanded && (
                        <div className="flex items-center gap-1.5 text-xs text-slate-400 mt-1 truncate">
                          {displayRoster.length > 0 ? (
                            <div className="flex items-center gap-2 flex-wrap">
                              {displayRoster.map((player, pIdx) => {
                                const isIgl = Boolean(activeIglId && player.id === activeIglId);
                                return (
                                  <div
                                    key={player.id}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onSelectPlayer(player.id);
                                    }}
                                    className="flex items-center gap-1 hover:text-purple-300 hover:underline transition-colors cursor-pointer group/pl"
                                    title={isIgl ? `IGL / Capitão • Ver perfil de ${player.nick}` : `Ver perfil de ${player.nick}`}
                                  >
                                    <img
                                      src={getPlayerAvatar(player.avatarUrl)}
                                      alt={player.nick}
                                      className="w-4 h-4 rounded-full object-cover border border-slate-700 group-hover/pl:border-purple-400 flex-shrink-0"
                                    />
                                    <span className="font-mono text-xs text-slate-300">{player.nick}</span>
                                    {isIgl && <span className="text-[10px]" title="IGL / Capitão">👑</span>}
                                    {pIdx < displayRoster.length - 1 && (
                                      <span className="text-slate-600 select-none ml-1">•</span>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <span className="text-slate-600 italic">Sem jogadores cadastrados</span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Indicador de Tendência à Direita (+1, -1, -) */}
                  <div className="flex items-center gap-3 flex-shrink-0 ml-2">
                    <span 
                      className={`font-mono font-bold text-sm sm:text-base w-7 text-right ${
                        team.trend > 0 
                          ? 'text-emerald-400 font-extrabold' 
                          : team.trend < 0 
                          ? 'text-rose-400 font-extrabold' 
                          : 'text-slate-400'
                      }`}
                    >
                      {team.trend > 0 ? `+${team.trend}` : team.trend < 0 ? team.trend : '-'}
                    </span>

                    <svg 
                      className={`w-4 h-4 text-slate-500 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`} 
                      fill="none" 
                      stroke="currentColor" 
                      viewBox="0 0 24 24"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path>
                    </svg>
                  </div>
                </div>

                {/* VISUALIZAÇÃO EXPANDIDA (FOTOS 5 JOGADORES ESTILO HLTV) */}
                {expanded && (
                  <div className="border-t border-slate-800 bg-slate-950/70 p-4 sm:p-5">
                    {/* BARRA SUPERIOR DAS FOTOS: ROSTER ATUAL */}
                    {currentSubTab === 'roster' && (
                      <div>
                        {displayRoster.length === 0 ? (
                          <div className="py-8 text-center text-xs text-slate-500 italic">
                            Nenhum jogador escalado nesta equipe ainda.
                          </div>
                        ) : (
                          <div className="grid grid-cols-5 gap-1.5 sm:gap-2.5 p-1 bg-slate-900/80 rounded-xl border border-slate-800 overflow-x-auto min-w-[500px] sm:min-w-0">
                            {displayRoster.slice(0, 5).map((player) => {
                              const isIgl = Boolean(activeIglId && player.id === activeIglId);
                              return (
                                <div
                                  key={player.id}
                                  onClick={() => onSelectPlayer(player.id)}
                                  className="group cursor-pointer bg-slate-950 border border-slate-800 hover:border-purple-500/80 rounded-lg overflow-hidden transition-all duration-200 flex flex-col hover:shadow-lg hover:shadow-purple-500/10"
                                >
                                  {/* FOTO DO JOGADOR COM IMAGEM PADRÃO / PERSONALIZADA */}
                                  <div className="relative aspect-[4/5] bg-gradient-to-b from-slate-800 via-slate-850 to-slate-900 flex items-center justify-center overflow-hidden border-b border-slate-800">
                                    {isIgl && (
                                      <div className="absolute top-1.5 left-1.5 z-10 w-5 h-5 rounded-full bg-blue-600/90 text-white flex items-center justify-center text-[10px] shadow-md" title="IGL / Capitão">
                                        👑
                                      </div>
                                    )}
                                    <img 
                                      src={getPlayerAvatar(player.avatarUrl)} 
                                      alt={player.nick} 
                                      className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
                                    />
                                  </div>

                                  {/* NICK DO JOGADOR COM BANDEIRA ABAIXO DA FOTO (COMO NO HLTV) */}
                                  <div className="py-1.5 px-1 bg-slate-900 text-center flex items-center justify-center gap-1 border-t border-slate-800/80 group-hover:bg-purple-950/40 transition-colors">
                                    <span className="text-[11px]" title="Brasil">🇧🇷</span>
                                    <h4 className="font-gaming font-bold text-xs sm:text-sm text-slate-200 group-hover:text-purple-300 transition-colors truncate">
                                      {player.nick}
                                    </h4>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    {/* SUBTAB: HISTÓRICO DE CAMPEONATOS & EDIÇÕES DA EQUIPE */}
                    {currentSubTab === 'editions' && (
                      <div className="space-y-3">
                        <div className="text-xs text-slate-400 font-mono mb-2">
                          Participações competitivas de <strong className="text-white">{team.name}</strong> ({team.editions.length} campeonatos disputados):
                        </div>

                        {team.editions.length === 0 ? (
                          <div className="py-6 text-center text-xs text-slate-500">
                            Sem histórico de edições registrado.
                          </div>
                        ) : (
                          <div className="space-y-2">
                            {team.editions.map(ed => (
                              <div 
                                key={ed.championship.id}
                                className="bg-slate-900 border border-slate-800 p-3.5 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                              >
                                <div className="flex items-center gap-3">
                                  {ed.isChampion ? (
                                    <span className="text-xl">🏆</span>
                                  ) : (
                                    <span className="text-base text-slate-500">🎮</span>
                                  )}
                                  <div>
                                    <div className="flex items-center gap-2">
                                      <button
                                        onClick={() => onSelectChampionship?.(ed.championship.id)}
                                        className="text-sm font-bold text-white hover:text-purple-400 transition-colors font-gaming text-left"
                                      >
                                        {ed.championship.name}
                                      </button>
                                      {ed.isChampion && (
                                        <span className="text-[10px] bg-amber-500/20 text-amber-300 font-bold px-2 py-0.5 rounded border border-amber-500/30">
                                          🏆 Campeão da Edição
                                        </span>
                                      )}
                                      {ed.championship.status === 'finished' && !ed.isChampion && (
                                        <span className="text-[10px] bg-slate-800 text-slate-300 font-bold px-1.5 py-0.5 rounded border border-slate-700">
                                          Finalizado
                                        </span>
                                      )}
                                      {ed.championship.status === 'ongoing' && (
                                        <span className="text-[10px] bg-emerald-500/20 text-emerald-400 font-bold px-1.5 py-0.5 rounded border border-emerald-500/30">
                                          Em andamento
                                        </span>
                                      )}
                                      {ed.championship.status === 'upcoming' && (
                                        <span className="text-[10px] bg-blue-500/20 text-blue-400 font-bold px-1.5 py-0.5 rounded border border-blue-500/30">
                                          Em breve
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                                      Campanha: {ed.seriesWon}V - {ed.seriesLost}D ({ed.mapsPlayed} mapas) &bull; Roster com {ed.roster.length} jogadores
                                    </div>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5 flex-wrap">
                                  {ed.roster.map(p => (
                                    <button
                                      key={p.id}
                                      onClick={() => onSelectPlayer(p.id)}
                                      className="text-[11px] font-mono px-2 py-1 bg-slate-950 hover:bg-purple-950/60 border border-slate-800 hover:border-purple-500/50 rounded-lg text-slate-300 hover:text-purple-300 transition-colors"
                                      title={`Ver perfil de ${p.nick}`}
                                    >
                                      {p.nick}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* SUBTAB: DETALHES DE PONTUAÇÃO & ESTATÍSTICAS */}
                    {currentSubTab === 'stats' && (
                      <div className="space-y-3">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-900 border border-slate-800 p-4 rounded-xl text-center">
                          <div>
                            <span className="text-[10px] text-slate-500 uppercase font-bold block">Pontos no Ranking</span>
                            <span className="text-xl font-gaming font-bold text-purple-400">{team.points} pts</span>
                          </div>
                          <div>
                            <span className="text-[10px] text-slate-500 uppercase font-bold block">Campeonatos Concluídos</span>
                            <span className="text-xl font-gaming font-bold text-white">{team.finishedChampionshipsCount}</span>
                          </div>
                          <div>
                            <span className="text-[10px] text-slate-500 uppercase font-bold block">Vitórias / Derrotas</span>
                            <span className="text-xl font-gaming font-bold text-emerald-400">{team.totalMapsWon}V - {team.totalMapsLost}D</span>
                          </div>
                          <div>
                            <span className="text-[10px] text-slate-500 uppercase font-bold block">Winrate Global</span>
                            <span className="text-xl font-gaming font-bold text-teal-400">{team.winRate}%</span>
                          </div>
                        </div>

                        {team.finishedChampionshipsCount === 0 && (
                          <div className="text-[11px] font-mono text-slate-400 bg-slate-950/70 border border-slate-800/80 p-2.5 rounded-lg text-center">
                            ℹ️ A pontuação só é contabilizada a partir do término de um campeonato.
                          </div>
                        )}
                      </div>
                    )}

                    {/* RODAPÉ DO CARD EXPANDIDO: LINKS (Perfil do time / Detalhes do Ranking) */}
                    <div className="mt-4 pt-3.5 border-t border-slate-800/80 flex items-center justify-around text-xs">
                      <button
                        onClick={() => {
                          if (onSelectTeam) {
                            onSelectTeam(team.key);
                          }
                        }}
                        className="font-bold transition-colors py-1.5 px-4 rounded-lg flex items-center gap-2 text-purple-300 hover:text-white bg-purple-950/30 hover:bg-purple-900/50 border border-purple-500/30 hover:border-purple-500/60 cursor-pointer shadow-sm"
                        title={`Abrir página com perfil completo de ${team.name}`}
                      >
                        <span>🛡️</span>
                        <span>Perfil do time ↗</span>
                        {team.editions.length > 0 && (
                          <span className="text-[10px] text-purple-300/70 font-mono">({team.editions.length} campanhas)</span>
                        )}
                      </button>

                      <div className="h-4 w-px bg-slate-800"></div>

                      <button
                        onClick={() => setActiveSubTab(prev => ({ 
                          ...prev, 
                          [team.key]: prev[team.key] === 'stats' ? 'roster' : 'stats' 
                        }))}
                        className={`font-bold transition-colors py-1 px-4 rounded-lg flex items-center gap-1.5 ${
                          currentSubTab === 'stats'
                            ? 'text-purple-400 bg-purple-950/40 border border-purple-500/30'
                            : 'text-slate-300 hover:text-white hover:underline'
                        }`}
                      >
                        <span>📊</span>
                        <span>Detalhes</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default TeamsList;
