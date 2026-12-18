import React, { useState, useMemo, useEffect } from 'react';
import { Championship, ChampionshipTeam, ChampionshipMatch, Player, PlayerStats, CustomTrophy, PlayerTransfer } from '../types';
import { getPlayerAvatar, DEFAULT_PLAYER_AVATAR, calculateHLTVTeamRankings } from '../utils';
import { getStoredTeamMetaMap, saveTeamMeta } from '../services/databaseService';

interface TeamProfileProps {
  teamKey: string; // tag ou id do time
  teams: ChampionshipTeam[];
  championships: Championship[];
  matches: ChampionshipMatch[];
  players: Player[];
  stats: PlayerStats[];
  transfers?: PlayerTransfer[];
  isAdmin?: boolean;
  onBack: () => void;
  onSelectPlayer: (playerId: string) => void;
  onSelectMatch: (matchId: string) => void;
  onSelectChampionship?: (championshipId: string) => void;
  onUpdateTeam?: (teamId: string, updatedData: Partial<ChampionshipTeam>) => void;
  onSelectTeam?: (teamKey: string) => void;
  onOpenAdmin?: () => void;
}

export const TeamProfile: React.FC<TeamProfileProps> = ({
  teamKey,
  teams,
  championships,
  matches,
  players,
  stats,
  transfers = [],
  isAdmin = false,
  onBack,
  onSelectPlayer,
  onSelectMatch,
  onSelectChampionship,
  onUpdateTeam,
  onSelectTeam,
  onOpenAdmin
}) => {
  // Somente administradores autenticados podem alterar coach e troféus avulsos
  const effectiveIsAdmin = isAdmin || (typeof window !== 'undefined' && sessionStorage.getItem('x5_is_admin') === 'true');

  const [activeTab, setActiveTab] = useState<'info' | 'roster' | 'transfers' | 'matches' | 'achievements' | 'stats'>('matches');
  const [transferFilter, setTransferFilter] = useState<'all' | 'arrivals' | 'departures'>('all');

  // Encontra todas as instâncias do time em todos os campeonatos (mais recente primeiro)
  const matchingTeams = useMemo(() => {
    const normKey = teamKey.trim().toUpperCase();
    const matched = teams.filter(t => (t.tag || t.name).trim().toUpperCase() === normKey || t.id === teamKey);
    return [...matched].sort((a, b) => {
      const champA = a.championshipId ? championships.find(c => c.id === a.championshipId) : undefined;
      const champB = b.championshipId ? championships.find(c => c.id === b.championshipId) : undefined;
      const dateA = champA?.startDate || (champA ? '1970-01-01' : '0000-00-00');
      const dateB = champB?.startDate || (champB ? '1970-01-01' : '0000-00-00');
      if (dateB !== dateA) return dateB.localeCompare(dateA);
      return (b.playerIds?.length || 0) - (a.playerIds?.length || 0);
    });
  }, [teams, championships, teamKey]);

  const primaryTeam = matchingTeams[0] || teams[0];

  // Resolve metadados (Coach, IGL e Troféus) combinando todas as instâncias do time e localStorage
  const resolvedMeta = useMemo(() => {
    const metaMap = getStoredTeamMetaMap();
    const normTag = (primaryTeam?.tag || teamKey || '').trim().toUpperCase();
    const tagMeta = (normTag && metaMap[normTag]) || {};

    let coach: string | undefined = matchingTeams.find(t => t.coach !== undefined)?.coach;
    if (coach === undefined) coach = tagMeta.coach;
    if (coach === undefined) {
      for (const mt of matchingTeams) {
        if (metaMap[mt.id]?.coach !== undefined) {
          coach = metaMap[mt.id].coach;
          break;
        }
      }
    }

    let iglPlayerId: string | undefined = matchingTeams.find(t => t.iglPlayerId !== undefined)?.iglPlayerId;
    if (iglPlayerId === undefined) iglPlayerId = tagMeta.iglPlayerId;
    if (iglPlayerId === undefined) {
      for (const mt of matchingTeams) {
        if (metaMap[mt.id]?.iglPlayerId !== undefined) {
          iglPlayerId = metaMap[mt.id].iglPlayerId;
          break;
        }
      }
    }

    let customTrophiesList: CustomTrophy[] | undefined = matchingTeams.find(t => t.customTrophies && t.customTrophies.length > 0)?.customTrophies;
    if (!customTrophiesList || customTrophiesList.length === 0) {
      if (tagMeta.customTrophies && tagMeta.customTrophies.length > 0) {
        customTrophiesList = tagMeta.customTrophies;
      } else {
        for (const mt of matchingTeams) {
          if (metaMap[mt.id]?.customTrophies && metaMap[mt.id].customTrophies!.length > 0) {
            customTrophiesList = metaMap[mt.id].customTrophies;
            break;
          }
        }
      }
    }

    return {
      coach: coach || '',
      iglPlayerId,
      customTrophies: customTrophiesList || []
    };
  }, [matchingTeams, primaryTeam, teamKey]);

  const [currentCoach, setCurrentCoach] = useState<string>(() => resolvedMeta.coach);
  const [isEditingCoach, setIsEditingCoach] = useState(false);
  const [coachInput, setCoachInput] = useState('');
  const [coachSuccessFeedback, setCoachSuccessFeedback] = useState(false);

  const [currentIglPlayerId, setCurrentIglPlayerId] = useState<string | undefined>(() => resolvedMeta.iglPlayerId);
  const [isEditingIgl, setIsEditingIgl] = useState(false);
  const [iglInput, setIglInput] = useState('');
  const [iglSuccessFeedback, setIglSuccessFeedback] = useState(false);

  const [customTrophies, setCustomTrophies] = useState<CustomTrophy[]>(() => resolvedMeta.customTrophies);
  const [isAddingCustomTrophy, setIsAddingCustomTrophy] = useState(false);
  const [newTrophyTitle, setNewTrophyTitle] = useState('');
  const [newTrophyIcon, setNewTrophyIcon] = useState('🏆');
  const [newTrophyEvent, setNewTrophyEvent] = useState('');
  const [newTrophyDate, setNewTrophyDate] = useState('');

  // Reset edit state when switching teams
  useEffect(() => {
    setIsEditingCoach(false);
    setIsEditingIgl(false);
  }, [teamKey]);

  // Sincroniza se primaryTeam ou matchingTeams atualizar
  useEffect(() => {
    setCurrentCoach(resolvedMeta.coach);
    setCurrentIglPlayerId(resolvedMeta.iglPlayerId);
    setCustomTrophies(resolvedMeta.customTrophies);
  }, [resolvedMeta]);

  const handleStartEditCoach = () => {
    if (!effectiveIsAdmin) return;
    setCoachInput(currentCoach || '');
    setIsEditingCoach(true);
  };

  const handleSaveCoach = () => {
    if (!effectiveIsAdmin) {
      setIsEditingCoach(false);
      return;
    }
    const val = coachInput.trim();
    setCurrentCoach(val);
    setIsEditingCoach(false);
    setCoachSuccessFeedback(true);
    setTimeout(() => setCoachSuccessFeedback(false), 3000);

    if (primaryTeam) {
      matchingTeams.forEach(mt => {
        saveTeamMeta(mt.id, mt.tag, val, customTrophies, currentIglPlayerId);
      });
      if (onUpdateTeam) {
        onUpdateTeam(primaryTeam.id, { coach: val });
      }
    }
  };

  const handleStartEditIgl = (activeId: string) => {
    if (!effectiveIsAdmin) return;
    setIglInput(activeId || '');
    setIsEditingIgl(true);
  };

  const handleSaveIgl = () => {
    if (!effectiveIsAdmin) {
      setIsEditingIgl(false);
      return;
    }
    const val = iglInput; // '' significa "Não definido"
    setCurrentIglPlayerId(val);
    setIsEditingIgl(false);
    setIglSuccessFeedback(true);
    setTimeout(() => setIglSuccessFeedback(false), 3000);

    if (primaryTeam) {
      matchingTeams.forEach(mt => {
        saveTeamMeta(mt.id, mt.tag, currentCoach, customTrophies, val);
      });
      if (onUpdateTeam) {
        onUpdateTeam(primaryTeam.id, { iglPlayerId: val });
      }
    }
  };

  const handleAddCustomTrophy = (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveIsAdmin) {
      setIsAddingCustomTrophy(false);
      return;
    }
    if (!newTrophyTitle.trim()) return;

    const newTrophy: CustomTrophy = {
      id: `ct_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
      title: newTrophyTitle.trim(),
      icon: newTrophyIcon || '🏆',
      event: newTrophyEvent.trim() || undefined,
      date: newTrophyDate.trim() || new Date().getFullYear().toString()
    };

    const updated = [...customTrophies, newTrophy];
    setCustomTrophies(updated);

    if (primaryTeam) {
      matchingTeams.forEach(mt => {
        saveTeamMeta(mt.id, mt.tag, currentCoach, updated, currentIglPlayerId);
      });
      if (onUpdateTeam) {
        onUpdateTeam(primaryTeam.id, { customTrophies: updated });
      }
    }

    setNewTrophyTitle('');
    setNewTrophyEvent('');
    setNewTrophyDate('');
    setNewTrophyIcon('🏆');
    setIsAddingCustomTrophy(false);
  };

  const handleRemoveCustomTrophy = (trophyId: string) => {
    if (!effectiveIsAdmin) return;
    const updated = customTrophies.filter(t => t.id !== trophyId);
    setCustomTrophies(updated);

    if (primaryTeam) {
      matchingTeams.forEach(mt => {
        saveTeamMeta(mt.id, mt.tag, currentCoach, updated, currentIglPlayerId);
      });
      if (onUpdateTeam) {
        onUpdateTeam(primaryTeam.id, { customTrophies: updated });
      }
    }
  };

  // Identidade do Time
  const teamName = primaryTeam ? primaryTeam.name : teamKey;
  const teamTag = primaryTeam ? primaryTeam.tag : teamKey;
  const teamColor = primaryTeam?.color || '#3b82f6';
  const teamLogoUrl = primaryTeam?.logoUrl;

  // Busca ranking e pontuação HLTV oficial (contabilizada a partir do término de campeonatos)
  const teamRankInfo = useMemo(() => {
    const ranked = calculateHLTVTeamRankings(teams, championships, matches, players);
    const normKey = (teamTag || teamName).trim().toUpperCase();
    return ranked.find(r => r.key === normKey || r.name.toLowerCase() === teamName.toLowerCase());
  }, [teams, championships, matches, players, teamTag, teamName]);

  // IDs de todas as instâncias deste time
  const teamInstanceIds = useMemo(() => {
    return new Set(matchingTeams.map(t => t.id));
  }, [matchingTeams]);

  // Jogadores atuais (lineup mais recente com 5 jogadores)
  const currentRoster = useMemo(() => {
    const list: Player[] = [];
    const addedIds = new Set<string>();

    // Pega primeiro os da última edição
    matchingTeams.forEach(t => {
      t.playerIds.forEach(pid => {
        if (!addedIds.has(pid)) {
          addedIds.add(pid);
          const p = players.find(pl => pl.id === pid);
          if (p) list.push(p);
        }
      });
    });

    return list.slice(0, 5);
  }, [matchingTeams, players]);

  // IGL (Capitão) efetivo da equipe
  const activeIglPlayerId = useMemo(() => {
    if (currentIglPlayerId === '') return '';
    if (currentIglPlayerId && currentRoster.some(p => p.id === currentIglPlayerId)) {
      return currentIglPlayerId;
    }
    return currentRoster[0]?.id || '';
  }, [currentIglPlayerId, currentRoster]);

  const activeIglPlayer = useMemo(() => {
    if (!activeIglPlayerId) return null;
    return currentRoster.find(p => p.id === activeIglPlayerId) || null;
  }, [currentRoster, activeIglPlayerId]);

  // Histórico de transferências deste time (chegadas e saídas)
  const teamTransfers = useMemo(() => {
    const normKey = teamKey.trim().toUpperCase();
    const myTeamIds = new Set(matchingTeams.map(t => t.id));
    const myTags = new Set(matchingTeams.map(t => (t.tag || '').trim().toUpperCase()));
    const myNames = new Set(matchingTeams.map(t => (t.name || '').trim().toUpperCase()));
    myTags.add(normKey);
    myNames.add(normKey);

    return transfers.filter(tr => {
      const isFrom = (tr.fromTeamId && myTeamIds.has(tr.fromTeamId)) || 
                     (tr.fromTeamTag && myTags.has(tr.fromTeamTag.trim().toUpperCase())) ||
                     (tr.fromTeamName && myNames.has(tr.fromTeamName.trim().toUpperCase()));
      const isTo = (tr.toTeamId && myTeamIds.has(tr.toTeamId)) || 
                   (tr.toTeamTag && myTags.has(tr.toTeamTag.trim().toUpperCase())) ||
                   (tr.toTeamName && myNames.has(tr.toTeamName.trim().toUpperCase()));
      return isFrom || isTo;
    }).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [transfers, teamKey, matchingTeams]);

  // Particionamento de chegadas, saídas e ex-jogadores
  const { recentArrivals, recentDepartures, formerPlayers } = useMemo(() => {
    const normKey = teamKey.trim().toUpperCase();
    const myTeamIds = new Set(matchingTeams.map(t => t.id));
    const myTags = new Set(matchingTeams.map(t => (t.tag || '').trim().toUpperCase()));
    const myNames = new Set(matchingTeams.map(t => (t.name || '').trim().toUpperCase()));
    myTags.add(normKey);
    myNames.add(normKey);

    const arrivals: { transfer: PlayerTransfer; player?: Player }[] = [];
    const departures: { transfer: PlayerTransfer; player?: Player }[] = [];

    teamTransfers.forEach(tr => {
      const p = players.find(player => player.id === tr.playerId || player.nick.toLowerCase() === tr.playerNick?.toLowerCase());
      const isTo = (tr.toTeamId && myTeamIds.has(tr.toTeamId)) || 
                   (tr.toTeamTag && myTags.has(tr.toTeamTag.trim().toUpperCase())) ||
                   (tr.toTeamName && myNames.has(tr.toTeamName.trim().toUpperCase()));
      const isFrom = (tr.fromTeamId && myTeamIds.has(tr.fromTeamId)) || 
                     (tr.fromTeamTag && myTags.has(tr.fromTeamTag.trim().toUpperCase())) ||
                     (tr.fromTeamName && myNames.has(tr.fromTeamName.trim().toUpperCase()));

      if (isTo && (tr.type === 'joined' || tr.type === 'transferred')) {
        arrivals.push({ transfer: tr, player: p });
      }
      if (isFrom && (tr.type === 'left' || tr.type === 'transferred')) {
        departures.push({ transfer: tr, player: p });
      }
    });

    // Ex-jogadores da equipe que não estão no currentRoster
    const currentRosterIds = new Set(currentRoster.map(p => p.id));
    const formerMap = new Map<string, { player: Player; departureInfo?: PlayerTransfer; matchesPlayed: number }>();

    departures.forEach(({ transfer, player: p }) => {
      if (p && !currentRosterIds.has(p.id)) {
        formerMap.set(p.id, { player: p, departureInfo: transfer, matchesPlayed: 0 });
      }
    });

    // Também verifica jogadores que jogaram mapas por essa equipe no passado
    matches.forEach(m => {
      const isMyTeam = matchingTeams.some(mt => mt.id === m.team1Id || mt.id === m.team2Id);
      if (isMyTeam) {
        m.maps?.forEach(mp => {
          mp.players?.forEach(stat => {
            const matchingTeamId = stat.team === 'team1' ? m.team1Id : m.team2Id;
            if (matchingTeams.some(mt => mt.id === matchingTeamId)) {
              const p = players.find(pl => pl.id === stat.playerId || pl.nick.toLowerCase() === stat.nick.toLowerCase());
              if (p && !currentRosterIds.has(p.id)) {
                const cur = formerMap.get(p.id);
                if (cur) {
                  cur.matchesPlayed++;
                } else {
                  formerMap.set(p.id, { player: p, matchesPlayed: 1 });
                }
              }
            }
          });
        });
      }
    });

    return {
      recentArrivals: arrivals,
      recentDepartures: departures,
      formerPlayers: Array.from(formerMap.values())
    };
  }, [teamTransfers, matchingTeams, teamKey, players, currentRoster, matches]);

  // Helper para formatar data estilo HLTV (ex: "Aug 19th" / "2025")
  const formatHltvDate = (dateStr?: string) => {
    if (!dateStr) return { line1: '—', line2: '' };
    try {
      const d = new Date(dateStr.includes('T') ? dateStr : `${dateStr}T12:00:00`);
      if (isNaN(d.getTime())) return { line1: dateStr, line2: '' };
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const month = months[d.getMonth()];
      const day = d.getDate();
      const suffix = (n: number) => {
        if (n >= 11 && n <= 13) return 'th';
        switch (n % 10) {
          case 1: return 'st';
          case 2: return 'nd';
          case 3: return 'rd';
          default: return 'th';
        }
      };
      return {
        line1: `${month} ${day}${suffix(day)}`,
        line2: `${d.getFullYear()}`
      };
    } catch {
      return { line1: dateStr, line2: '' };
    }
  };

  const renderHltvTransferList = (items: PlayerTransfer[]) => {
    if (items.length === 0) {
      return (
        <div className="py-12 text-center text-xs text-slate-500 bg-slate-900/40 rounded-xl border border-slate-800/80">
          <span className="text-2xl block mb-2">🔄</span>
          <p className="font-bold text-slate-300 mb-1">Nenhuma transferência encontrada</p>
          <p className="text-[11px] text-slate-500 font-mono">
            As transferências de jogadores registradas no painel aparecerão aqui no estilo HLTV.
          </p>
        </div>
      );
    }

    return (
      <div className="divide-y divide-slate-800/80 bg-[#161c26] rounded-xl border border-slate-800/90 overflow-hidden shadow-lg">
        {items.map(tr => {
          const player = players.find(p => p.id === tr.playerId || p.nick.toLowerCase() === tr.playerNick?.toLowerCase());
          const playerAvatar = getPlayerAvatar(player?.avatarUrl || tr.playerAvatarUrl);

          // Busca instâncias dos times de origem e destino
          const fromTeamObj = teams.find(t => 
            t.id === tr.fromTeamId || 
            (tr.fromTeamTag && (t.tag || '').trim().toUpperCase() === tr.fromTeamTag.trim().toUpperCase()) ||
            (tr.fromTeamName && (t.name || '').trim().toLowerCase() === tr.fromTeamName.trim().toLowerCase())
          );
          const toTeamObj = teams.find(t => 
            t.id === tr.toTeamId || 
            (tr.toTeamTag && (t.tag || '').trim().toUpperCase() === tr.toTeamTag.trim().toUpperCase()) ||
            (tr.toTeamName && (t.name || '').trim().toLowerCase() === tr.toTeamName.trim().toLowerCase())
          );

          // Identifica se a ação foi bench (reserva)
          const isBenchedAction = tr.type === 'benched' || (tr.reason && /benched|reserva|banco/i.test(tr.reason));
          const isFromBench = Boolean(tr.isBenchFrom || (tr.reason && /saiu do banco|veio da reserva/i.test(tr.reason)));
          const isToBench = Boolean(tr.isBenchTo || isBenchedAction);

          const effectiveFromTeamObj = fromTeamObj || (isBenchedAction ? primaryTeam : null);
          const effectiveToTeamObj = isBenchedAction ? (effectiveFromTeamObj || primaryTeam) : toTeamObj;

          const fromName = tr.fromTeamName && tr.fromTeamName !== 'Sem time (Agente Livre)' 
            ? tr.fromTeamName 
            : (effectiveFromTeamObj?.name || 'Sem time');
          const toName = isBenchedAction 
            ? (effectiveFromTeamObj?.name || tr.fromTeamName || teamName)
            : (tr.toTeamName && tr.toTeamName !== 'Sem time (Agente Livre)' ? tr.toTeamName : (effectiveToTeamObj?.name || 'Sem time'));

          const fromTag = tr.fromTeamTag || effectiveFromTeamObj?.tag || (fromName !== 'Sem time' ? fromName.slice(0, 3).toUpperCase() : 'FA');
          const toTag = isBenchedAction 
            ? fromTag 
            : (tr.toTeamTag || effectiveToTeamObj?.tag || (toName !== 'Sem time' ? toName.slice(0, 3).toUpperCase() : 'FA'));

          const fromLogo = effectiveFromTeamObj?.logoUrl;
          const toLogo = effectiveToTeamObj?.logoUrl;

          const dateObj = formatHltvDate(tr.date);

          return (
            <div
              key={tr.id}
              className="flex items-center gap-3 sm:gap-4 px-4 sm:px-5 py-3 hover:bg-slate-800/40 transition-colors"
            >
              {/* 1. Avatar circular do jogador (estilo HLTV) */}
              <div
                onClick={() => onSelectPlayer(tr.playerId)}
                className="w-10 h-10 rounded-full overflow-hidden bg-slate-800 border border-slate-700/80 flex-shrink-0 cursor-pointer hover:border-blue-400 hover:scale-105 transition-all flex items-center justify-center shadow-md"
                title={`Ver perfil de ${tr.playerNick || 'Jogador'}`}
              >
                <img
                  src={playerAvatar}
                  alt={tr.playerNick || 'Jogador'}
                  className="w-full h-full object-cover"
                />
              </div>

              {/* 2. Logo do time de origem + badge BENCH */}
              <div className="w-12 sm:w-14 flex flex-col items-center justify-center flex-shrink-0">
                {fromLogo ? (
                  <img
                    src={fromLogo}
                    alt={fromName}
                    className="w-7 h-7 sm:w-8 sm:h-8 object-contain cursor-pointer hover:scale-110 transition-transform drop-shadow"
                    onClick={() => effectiveFromTeamObj && onSelectTeam && onSelectTeam(effectiveFromTeamObj.tag || effectiveFromTeamObj.id)}
                    title={fromName}
                  />
                ) : (
                  <div
                    onClick={() => effectiveFromTeamObj && onSelectTeam && onSelectTeam(effectiveFromTeamObj.tag || effectiveFromTeamObj.id)}
                    className={`w-7 h-7 sm:w-8 sm:h-8 rounded bg-slate-800/90 border border-slate-700/80 flex items-center justify-center text-[10px] font-bold text-slate-300 ${effectiveFromTeamObj && onSelectTeam ? 'cursor-pointer hover:border-slate-500' : ''}`}
                    title={fromName}
                  >
                    {fromTag}
                  </div>
                )}
                {isFromBench && (
                  <span className="text-[9px] font-extrabold text-amber-400 tracking-wider uppercase mt-0.5 leading-none">
                    BENCH
                  </span>
                )}
              </div>

              {/* 3. Seta HLTV */}
              <span className="text-slate-500 font-bold text-xs select-none px-0.5 flex-shrink-0">
                →
              </span>

              {/* 4. Logo do time de destino + badge BENCH */}
              <div className="w-12 sm:w-14 flex flex-col items-center justify-center flex-shrink-0">
                {toLogo ? (
                  <img
                    src={toLogo}
                    alt={toName}
                    className="w-7 h-7 sm:w-8 sm:h-8 object-contain cursor-pointer hover:scale-110 transition-transform drop-shadow"
                    onClick={() => effectiveToTeamObj && onSelectTeam && onSelectTeam(effectiveToTeamObj.tag || effectiveToTeamObj.id)}
                    title={toName}
                  />
                ) : (
                  <div
                    onClick={() => effectiveToTeamObj && onSelectTeam && onSelectTeam(effectiveToTeamObj.tag || effectiveToTeamObj.id)}
                    className={`w-7 h-7 sm:w-8 sm:h-8 rounded bg-slate-800/90 border border-slate-700/80 flex items-center justify-center text-[10px] font-bold text-slate-300 ${effectiveToTeamObj && onSelectTeam ? 'cursor-pointer hover:border-slate-500' : ''}`}
                    title={toName}
                  >
                    {toTag}
                  </div>
                )}
                {isToBench && (
                  <span className="text-[9px] font-extrabold text-amber-400 tracking-wider uppercase mt-0.5 leading-none">
                    BENCH
                  </span>
                )}
              </div>

              {/* 5. Frase de Transferência HLTV */}
              <div className="flex-1 min-w-0 text-xs sm:text-sm text-slate-300 leading-snug pl-1">
                <button
                  type="button"
                  onClick={() => onSelectPlayer(tr.playerId)}
                  className="font-bold text-white hover:text-blue-400 transition-colors inline mr-1 cursor-pointer"
                >
                  {tr.playerNick || 'Jogador'}
                </button>

                {isBenchedAction ? (
                  <span>
                    is benched on{' '}
                    <strong
                      className={`font-bold text-white ${effectiveFromTeamObj && onSelectTeam ? 'hover:text-blue-400 cursor-pointer' : ''}`}
                      onClick={() => effectiveFromTeamObj && onSelectTeam && onSelectTeam(effectiveFromTeamObj.tag || effectiveFromTeamObj.id)}
                    >
                      {fromName}
                    </strong>
                  </span>
                ) : (fromName && toName && fromName !== 'Sem time' && toName !== 'Sem time') ? (
                  <span>
                    transfers from{' '}
                    <strong
                      className={`font-bold text-white ${effectiveFromTeamObj && onSelectTeam ? 'hover:text-blue-400 cursor-pointer' : ''}`}
                      onClick={() => effectiveFromTeamObj && onSelectTeam && onSelectTeam(effectiveFromTeamObj.tag || effectiveFromTeamObj.id)}
                    >
                      {fromName}
                    </strong>{' '}
                    to{' '}
                    <strong
                      className={`font-bold text-white ${effectiveToTeamObj && onSelectTeam ? 'hover:text-blue-400 cursor-pointer' : ''}`}
                      onClick={() => effectiveToTeamObj && onSelectTeam && onSelectTeam(effectiveToTeamObj.tag || effectiveToTeamObj.id)}
                    >
                      {toName}
                    </strong>
                  </span>
                ) : (toName && toName !== 'Sem time') ? (
                  <span>
                    joins{' '}
                    <strong
                      className={`font-bold text-white ${effectiveToTeamObj && onSelectTeam ? 'hover:text-blue-400 cursor-pointer' : ''}`}
                      onClick={() => effectiveToTeamObj && onSelectTeam && onSelectTeam(effectiveToTeamObj.tag || effectiveToTeamObj.id)}
                    >
                      {toName}
                    </strong>
                  </span>
                ) : (fromName && fromName !== 'Sem time') ? (
                  <span>
                    leaves{' '}
                    <strong
                      className={`font-bold text-white ${effectiveFromTeamObj && onSelectTeam ? 'hover:text-blue-400 cursor-pointer' : ''}`}
                      onClick={() => effectiveFromTeamObj && onSelectTeam && onSelectTeam(effectiveFromTeamObj.tag || effectiveFromTeamObj.id)}
                    >
                      {fromName}
                    </strong>
                  </span>
                ) : (
                  <span>{tr.reason || 'Movimentação no elenco'}</span>
                )}
              </div>

              {/* 6. Data HLTV (2 linhas, alinhada à direita) */}
              <div className="text-right flex-shrink-0 pl-2">
                <div className="text-xs font-semibold text-slate-300 whitespace-nowrap">
                  {dateObj.line1}
                </div>
                <div className="text-[11px] font-medium text-slate-500 whitespace-nowrap">
                  {dateObj.line2}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  // Todas as partidas da equipe (agendadas e finalizadas)
  const allTeamMatches = useMemo(() => {
    return matches.filter(m => teamInstanceIds.has(m.team1Id) || teamInstanceIds.has(m.team2Id));
  }, [matches, teamInstanceIds]);

  // Partidas futuras / agendadas
  const upcomingMatches = useMemo(() => {
    return allTeamMatches
      .filter(m => m.status === 'scheduled' || m.status === 'live')
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  }, [allTeamMatches]);

  // Resultados recentes (finalizadas)
  const recentResults = useMemo(() => {
    return allTeamMatches
      .filter(m => m.status === 'finished')
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [allTeamMatches]);

  // Agrupamento de resultados recentes por campeonato
  const recentResultsByChamp = useMemo(() => {
    const grouped: { championship: Championship; matches: ChampionshipMatch[] }[] = [];
    const map = new Map<string, ChampionshipMatch[]>();

    recentResults.forEach(m => {
      const cId = m.championshipId;
      if (!map.has(cId)) {
        map.set(cId, []);
      }
      map.get(cId)!.push(m);
    });

    map.forEach((champMatches, cId) => {
      const champ = championships.find(c => c.id === cId) || {
        id: cId,
        name: 'Circuito X5 Season',
        defaultFormat: 'MD3',
        status: 'finished'
      } as Championship;
      grouped.push({ championship: champ, matches: champMatches });
    });

    return grouped;
  }, [recentResults, championships]);

  // Estatísticas agregadas do time
  const teamMetrics = useMemo(() => {
    let mapsPlayed = 0;
    let mapsWon = 0;
    let mapsLost = 0;
    let seriesPlayed = 0;
    let seriesWon = 0;
    let seriesLost = 0;
    let winStreak = 0;

    // Cronológico para calcular win streak
    const chronological = [...recentResults].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    chronological.forEach(m => {
      seriesPlayed++;
      const isTeam1 = teamInstanceIds.has(m.team1Id);
      const won = (isTeam1 && m.team1Score > m.team2Score) || (!isTeam1 && m.team2Score > m.team1Score);

      if (won) {
        seriesWon++;
        winStreak++;
      } else {
        seriesLost++;
        winStreak = 0;
      }

      m.maps.forEach(mp => {
        mapsPlayed++;
        const mapWon = (isTeam1 && mp.winningTeam === 'team1') || (!isTeam1 && mp.winningTeam === 'team2');
        if (mapWon) mapsWon++;
        else mapsLost++;
      });
    });

    const winRate = mapsPlayed > 0 ? Number(((mapsWon / mapsPlayed) * 100).toFixed(1)) : 50.0;

    return {
      mapsPlayed,
      mapsWon,
      mapsLost,
      seriesPlayed,
      seriesWon,
      seriesLost,
      winStreak,
      winRate
    };
  }, [recentResults, teamInstanceIds]);

  // Conquistas e títulos ganhos
  const trophies = useMemo(() => {
    return championships.filter(c => {
      if (c.status !== 'finished' || !c.winnerTeamId) return false;
      return teamInstanceIds.has(c.winnerTeamId);
    });
  }, [championships, teamInstanceIds]);

  // Helper para buscar nome do oponente
  const getOpponentInfo = (match: ChampionshipMatch) => {
    const isTeam1 = teamInstanceIds.has(match.team1Id);
    const oppId = isTeam1 ? match.team2Id : match.team1Id;
    const opp = teams.find(t => t.id === oppId);
    const myScore = isTeam1 ? match.team1Score : match.team2Score;
    const oppScore = isTeam1 ? match.team2Score : match.team1Score;
    const won = myScore > oppScore;

    return {
      opponentName: opp ? opp.name : 'Adversário',
      opponentTag: opp ? opp.tag : 'ADV',
      opponentColor: opp?.color || '#64748b',
      opponentLogoUrl: opp?.logoUrl,
      myScore,
      oppScore,
      won
    };
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300 max-w-5xl mx-auto text-slate-100">
      {/* Top Back Navigation Bar */}
      <div className="flex items-center justify-between">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs font-bold text-slate-400 hover:text-white transition-colors bg-slate-900 border border-slate-800 px-3.5 py-2 rounded-xl shadow-sm"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path>
          </svg>
          Voltar para Lista de Times
        </button>

        <span className="text-[11px] font-mono text-slate-500">
          HLTV Team Profile &bull; {teamName}
        </span>
      </div>

      {/* 1. TOP HERO: 5 PLAYER BUSTS SIDE BY SIDE (ESTILO EXATO HLTV) */}
      <div className="bg-[#1b222d] border border-slate-800 rounded-t-2xl overflow-hidden shadow-2xl relative">
        <div className="grid grid-cols-5 gap-0.5 sm:gap-1 p-1 sm:p-2 bg-gradient-to-b from-[#1b222d] to-[#141922]">
          {currentRoster.length === 0 ? (
            <div className="col-span-5 py-12 text-center text-xs text-slate-500 italic">
              Nenhum jogador escalado para esta equipe no momento.
            </div>
          ) : (
            currentRoster.map((player) => {
              const isCaptain = Boolean(activeIglPlayerId && player.id === activeIglPlayerId);

              return (
                <div
                  key={player.id}
                  onClick={() => onSelectPlayer(player.id)}
                  className="group cursor-pointer relative flex flex-col items-center justify-end overflow-hidden transition-all duration-200"
                >
                  {/* Bust Container */}
                  <div className="w-full aspect-[4/5] sm:aspect-[3/4] relative flex items-end justify-center overflow-hidden">
                    {/* Corner badge for IGL / Captain */}
                    {isCaptain && (
                      <div className="absolute top-1.5 left-1.5 z-10 w-5 h-5 rounded-full bg-blue-600/90 text-white flex items-center justify-center text-[10px] shadow-md" title="IGL / Capitão">
                        👑
                      </div>
                    )}

                    <img
                      src={getPlayerAvatar(player.avatarUrl)}
                      alt={player.nick}
                      className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300 drop-shadow-lg"
                    />
                  </div>

                  {/* Player Name Banner under the photo */}
                  <div className="w-full py-1.5 px-1 bg-black/60 group-hover:bg-purple-950/80 transition-colors border-t border-white/10 flex items-center justify-center gap-1.5 z-10">
                    <span className="text-[11px]" title="Brasil">🇧🇷</span>
                    <span className="font-gaming font-bold text-xs sm:text-sm text-white group-hover:text-purple-300 transition-colors truncate">
                      {player.nick}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* 2. TEAM IDENTITY, RANKINGS, SOCIALS & CORE METADATA */}
      <div className="bg-[#1b222d] border border-t-0 border-slate-800 p-5 sm:p-6 shadow-xl -mt-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-5 border-b border-slate-800/80">
          {/* Logo, Name, Country */}
          <div className="flex items-center gap-4">
            <div 
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl flex items-center justify-center font-gaming text-2xl sm:text-3xl font-black text-white shadow-2xl flex-shrink-0 border-2 border-white/10"
              style={{ backgroundColor: teamColor }}
            >
              {teamLogoUrl ? (
                <img src={teamLogoUrl} alt={teamName} className="w-full h-full object-cover rounded-2xl" />
              ) : (
                teamTag
              )}
            </div>

            <div>
              <div className="flex items-center gap-1.5 text-xs text-slate-400 font-medium">
                <span>🇧🇷</span>
                <span>Brasil</span>
              </div>
              <h1 className="text-3xl sm:text-4xl font-gaming font-bold text-white tracking-tight uppercase">
                {teamName}
              </h1>
            </div>
          </div>

        </div>

        {/* Detailed Metadata Grid (World ranking, IGL & Coach) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 py-4 text-xs font-mono border-b border-slate-800/80">
          <div className="flex items-center justify-between py-1.5 border-b md:border-b-0 border-slate-800/40 md:pr-4 md:border-r md:border-slate-800/60">
            <span className="text-slate-400 flex items-center gap-1.5">
              <span>☑️</span> World ranking
            </span>
            <span className="font-bold text-white">
              {teamRankInfo && teamRankInfo.points > 0 ? (
                <>
                  #{teamRankInfo.rank}{' '}
                  <span className="text-purple-400 text-xs font-mono">({teamRankInfo.points} pts)</span>
                </>
              ) : (
                <span className="text-slate-500 font-mono text-xs" title="A pontuação só é contabilizada a partir do término de um campeonato">
                  - (0 pts)
                </span>
              )}
            </span>
          </div>

          <div className="flex items-center justify-between py-1.5 border-b md:border-b-0 border-slate-800/40 md:pr-4 md:border-r md:border-slate-800/60 relative">
            <span className="text-slate-400 flex items-center gap-1.5">
              <span>👑</span> IGL
            </span>

            {effectiveIsAdmin && isEditingIgl ? (
              <div className="flex items-center gap-1.5">
                <select
                  value={iglInput}
                  onChange={(e) => setIglInput(e.target.value)}
                  className="bg-slate-950 border border-purple-500 rounded-lg px-2 py-1 text-xs text-white outline-none font-bold max-w-[130px]"
                  autoFocus
                >
                  <option value="">Não definido</option>
                  {currentRoster.map(p => (
                    <option key={p.id} value={p.id}>{p.nick}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleSaveIgl}
                  className="px-2 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[11px] font-bold shadow-sm transition-all"
                >
                  Salvar
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditingIgl(false)}
                  className="px-2 py-1 bg-slate-800 text-slate-400 hover:text-white rounded-lg text-[11px] transition-all"
                >
                  ✕
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                {iglSuccessFeedback && (
                  <span className="text-[10px] text-emerald-400 font-bold animate-pulse">✓ Salvo!</span>
                )}
                {activeIglPlayer ? (
                  <button
                    type="button"
                    onClick={() => onSelectPlayer(activeIglPlayer.id)}
                    className="font-bold text-slate-200 hover:text-purple-300 transition-colors flex items-center gap-1.5"
                    title={`Ver perfil de ${activeIglPlayer.nick}`}
                  >
                    <img
                      src={getPlayerAvatar(activeIglPlayer.avatarUrl)}
                      alt={activeIglPlayer.nick}
                      className="w-4 h-4 rounded-full object-cover border border-slate-700"
                    />
                    <span>{activeIglPlayer.nick}</span>
                  </button>
                ) : (
                  <span className="text-slate-500 italic">Não definido</span>
                )}
                {effectiveIsAdmin && (
                  <button
                    type="button"
                    onClick={() => handleStartEditIgl(activeIglPlayerId)}
                    className="p-1 rounded-lg bg-slate-800/80 hover:bg-purple-900/40 hover:text-purple-300 text-slate-400 border border-slate-700/60 transition-colors ml-1"
                    title="Alterar IGL do time (Admin)"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"></path>
                    </svg>
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between py-1.5 relative">
            <span className="text-slate-400 flex items-center gap-1.5">
              <span>🧢</span> Coach
            </span>
            
            {effectiveIsAdmin && isEditingCoach ? (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={coachInput}
                  onChange={(e) => setCoachInput(e.target.value)}
                  placeholder="Nome do Coach"
                  className="bg-slate-950 border border-purple-500 rounded-lg px-2.5 py-1 text-xs text-white outline-none font-bold max-w-[130px]"
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveCoach();
                    if (e.key === 'Escape') setIsEditingCoach(false);
                  }}
                />
                <button
                  type="button"
                  onClick={handleSaveCoach}
                  className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[11px] font-bold shadow-sm transition-all"
                >
                  Salvar
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditingCoach(false)}
                  className="px-2 py-1 bg-slate-800 text-slate-400 hover:text-white rounded-lg text-[11px] transition-all"
                >
                  ✕
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                {coachSuccessFeedback && (
                  <span className="text-[10px] text-emerald-400 font-bold animate-pulse">✓ Salvo!</span>
                )}
                <span className="font-bold text-slate-200 flex items-center gap-1.5">
                  <span>🇧🇷</span>
                  {currentCoach ? (
                    <span>{currentCoach}</span>
                  ) : (
                    <span className="text-slate-500 italic">Não definido</span>
                  )}
                </span>
                {effectiveIsAdmin && (
                  <button
                    type="button"
                    onClick={handleStartEditCoach}
                    className="p-1 rounded-lg bg-slate-800/80 hover:bg-purple-900/40 hover:text-purple-300 text-slate-400 border border-slate-700/60 transition-colors ml-1"
                    title="Alterar Coach do time (Admin)"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"></path>
                    </svg>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Trophy Showcase Row: Only shown if won championships or custom trophies added */}
        {trophies.length === 0 && customTrophies.length === 0 ? (
          <div className="pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 bg-slate-950/40 rounded-xl border border-slate-800/60">
            <div className="flex items-center gap-2.5 text-xs text-slate-400">
              <span className="text-xl opacity-50">🏆</span>
              <span className="leading-snug">
                Esta equipe ainda não possui troféus conquistados. Troféus oficiais serão exibidos quando vencer algum campeonato da liga.
              </span>
            </div>
            {effectiveIsAdmin && (
              <button
                type="button"
                onClick={() => setIsAddingCustomTrophy(true)}
                className="self-start sm:self-auto px-3.5 py-1.5 bg-amber-600/20 hover:bg-amber-600/30 text-amber-300 border border-amber-500/30 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap shadow-sm"
              >
                <span>+</span>
                <span>Adicionar Troféu Avulso</span>
              </button>
            )}
          </div>
        ) : (
          <div className="pt-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono text-amber-400 font-bold flex items-center gap-1.5">
                <span>🏆</span> Galeria de Troféus ({trophies.length + customTrophies.length})
              </span>
              {effectiveIsAdmin && (
                <button
                  type="button"
                  onClick={() => setIsAddingCustomTrophy(true)}
                  className="px-2.5 py-1 bg-amber-600/20 hover:bg-amber-600/30 text-amber-300 border border-amber-500/30 rounded-lg text-[11px] font-bold transition-all flex items-center gap-1 shadow-sm"
                >
                  <span>+</span>
                  <span>Adicionar Troféu Avulso</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-3 overflow-x-auto py-2">
              {/* Troféus Oficiais de Campeonatos Vencidos */}
              {trophies.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center gap-2.5 bg-gradient-to-r from-amber-950/40 via-slate-900 to-slate-950 p-2.5 rounded-xl border border-amber-500/50 flex-shrink-0 shadow-lg group hover:border-amber-400 transition-all"
                  title={`Campeão Oficial do Circuito: ${c.name}`}
                >
                  <span className="text-2xl animate-bounce">🏆</span>
                  <div className="text-left">
                    <div className="text-xs font-gaming font-bold text-amber-200 truncate max-w-[150px]">
                      {c.name}
                    </div>
                    <div className="text-[10px] font-mono text-amber-400/80">
                      Campeão Oficial {c.endDate ? new Date(c.endDate).getFullYear() : ''}
                    </div>
                  </div>
                </div>
              ))}

              {/* Troféus Avulsos Adicionados */}
              {customTrophies.map((ct) => (
                <div
                  key={ct.id}
                  className="flex items-center gap-2.5 bg-slate-900/90 p-2.5 rounded-xl border border-slate-700/80 flex-shrink-0 shadow-lg group hover:border-purple-500/70 transition-all relative"
                >
                  <span className="text-2xl">{ct.icon || '🏆'}</span>
                  <div className="text-left pr-4">
                    <div className="text-xs font-gaming font-bold text-white truncate max-w-[150px]">
                      {ct.title}
                    </div>
                    <div className="text-[10px] font-mono text-slate-400 truncate max-w-[150px]">
                      {ct.event || ct.date || 'Troféu Avulso'}
                    </div>
                  </div>
                  {effectiveIsAdmin && (
                    <button
                      type="button"
                      onClick={() => handleRemoveCustomTrophy(ct.id)}
                      className="absolute top-1 right-1 text-slate-500 hover:text-rose-400 p-0.5 rounded opacity-0 group-hover:opacity-100 transition-opacity"
                      title="Remover Troféu Avulso (Admin)"
                    >
                      ✕
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 3. HLTV HORIZONTAL NAVIGATION TABS (Info, Roster, Transfers, Matches, Achievements, Stats) */}
      <div className="flex items-center gap-1 bg-[#1b222d] p-1.5 rounded-xl border border-slate-800 overflow-x-auto shadow-md">
        {(['Info', 'Roster', 'Transfers', 'Matches', 'Achievements', 'Stats'] as const).map(tab => {
          const tabKey = tab.toLowerCase() as any;
          const isActive = activeTab === tabKey;

          return (
            <button
              key={tab}
              onClick={() => setActiveTab(tabKey)}
              className={`px-4 py-2 rounded-lg font-bold text-xs transition-all whitespace-nowrap flex items-center gap-1.5 ${
                isActive
                  ? 'bg-slate-800 text-white shadow-sm border border-slate-700'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
              }`}
            >
              <span>{tab}</span>
              {tab === 'Transfers' && teamTransfers.length > 0 && (
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                  isActive ? 'bg-purple-600 text-white' : 'bg-slate-700 text-slate-300'
                }`}>
                  {teamTransfers.length}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* 4. TAB CONTENT: MATCHES (EXATAMENTE COMO NO PRINT DO USUÁRIO) */}
      {activeTab === 'matches' && (
        <div className="space-y-6">
          {/* Match stats for TEAM (Split Box) */}
          <div>
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2 font-mono">
              Match stats for {teamName}
            </h3>

            <div className="grid grid-cols-2 bg-[#1b222d] border border-slate-800 rounded-xl overflow-hidden shadow-xl">
              {/* Left Box: Current Win Streak */}
              <div className="p-6 text-center border-r border-slate-800 flex flex-col justify-center items-center">
                <span className="text-3xl sm:text-4xl font-gaming font-bold text-white mb-1">
                  {teamMetrics.winStreak}
                </span>
                <span className="text-xs text-slate-400 font-mono">
                  Current win streak
                </span>
              </div>

              {/* Right Box: Win Rate */}
              <div className="p-6 text-center relative flex flex-col justify-center items-center">
                <span className="absolute top-2 right-3 text-[10px] text-slate-500 font-mono">
                  Last 3 months
                </span>
                <span className="text-3xl sm:text-4xl font-gaming font-bold text-white mb-1">
                  {teamMetrics.winRate}%
                </span>
                <span className="text-xs text-slate-400 font-mono">
                  Win rate
                </span>
              </div>
            </div>
          </div>

          {/* Upcoming matches for TEAM */}
          <div>
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2 font-mono">
              Upcoming matches for {teamName}
            </h3>

            <div className="bg-[#1b222d] border border-slate-800 rounded-xl overflow-hidden shadow-xl">
              {/* Table Header: Date | Matches */}
              <div className="px-4 py-2.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-[11px] font-mono text-slate-400 font-bold uppercase">
                <span className="w-24">Date</span>
                <span className="flex-1 text-center">Matches</span>
                <span className="w-16 text-right"></span>
              </div>

              {upcomingMatches.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">
                  Nenhuma partida agendada no momento para {teamName}.
                </div>
              ) : (
                <div className="divide-y divide-slate-800/60">
                  {upcomingMatches.map(m => {
                    const opp = getOpponentInfo(m);
                    const champ = championships.find(c => c.id === m.championshipId);

                    return (
                      <div key={m.id}>
                        {/* Event Title Banner */}
                        <div className="py-2 px-4 bg-slate-900/60 text-center border-b border-slate-800/40 text-xs font-gaming font-bold text-slate-300">
                          {champ?.name || 'Campeonato X5 Oficial'}
                        </div>

                        {/* Match Row */}
                        <div className="px-4 py-3 flex items-center justify-between text-xs hover:bg-slate-800/30 transition-colors">
                          <span className="w-24 text-slate-400 font-mono text-[11px]">
                            {new Date(m.date).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                          </span>

                          <div className="flex-1 flex items-center justify-center gap-3">
                            <span className="font-gaming font-bold text-white text-sm">
                              {teamName}
                            </span>
                            <div 
                              className="w-5 h-5 rounded flex items-center justify-center font-gaming text-[10px] text-white font-bold"
                              style={{ backgroundColor: teamColor }}
                            >
                              {teamTag}
                            </div>

                            <span className="font-mono text-slate-500 font-bold px-2">
                              - : -
                            </span>

                            <div 
                              className="w-5 h-5 rounded flex items-center justify-center font-gaming text-[10px] text-white font-bold"
                              style={{ backgroundColor: opp.opponentColor }}
                            >
                              {opp.opponentTag}
                            </div>
                            <span className="font-gaming font-bold text-slate-300 text-sm">
                              {opp.opponentName}
                            </span>
                          </div>

                          <div className="w-16 text-right">
                            <button
                              onClick={() => onSelectMatch(m.id)}
                              className="px-2.5 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded text-[11px] font-bold transition-colors shadow-sm"
                            >
                              Match
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Recent results for TEAM (Grouped by Tournament) */}
          <div>
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2 font-mono">
              Recent results for {teamName}
            </h3>

            <div className="bg-[#1b222d] border border-slate-800 rounded-xl overflow-hidden shadow-xl">
              {/* Table Header: Date | Matches */}
              <div className="px-4 py-2.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-[11px] font-mono text-slate-400 font-bold uppercase">
                <span className="w-24">Date</span>
                <span className="flex-1 text-center">Matches</span>
                <span className="w-16 text-right"></span>
              </div>

              {recentResultsByChamp.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  Nenhum resultado de partida finalizada registrado para esta equipe.
                </div>
              ) : (
                recentResultsByChamp.map(group => (
                  <div key={group.championship.id} className="border-b border-slate-800 last:border-b-0">
                    {/* Tournament Banner Header (ex: ESL Pro League Season 24) */}
                    <div className="py-2.5 px-4 bg-slate-900/80 text-center border-b border-slate-800/60 text-xs font-gaming font-bold text-slate-200">
                      {group.championship.name}
                    </div>

                    {/* Results Rows */}
                    <div className="divide-y divide-slate-800/40">
                      {group.matches.map(m => {
                        const opp = getOpponentInfo(m);

                        return (
                          <div 
                            key={m.id}
                            className="px-4 py-3 flex items-center justify-between text-xs hover:bg-slate-800/40 transition-colors"
                          >
                            {/* Date */}
                            <span className="w-24 text-slate-400 font-mono text-[11px]">
                              {new Date(m.date).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })}
                            </span>

                            {/* Matchup & Score */}
                            <div className="flex-1 flex items-center justify-center gap-3">
                              <span className="font-gaming font-bold text-white text-sm">
                                {teamName}
                              </span>
                              <div 
                                className="w-5 h-5 rounded flex items-center justify-center font-gaming text-[10px] text-white font-bold"
                                style={{ backgroundColor: teamColor }}
                              >
                                {teamTag}
                              </div>

                              <span className={`font-mono font-black text-sm px-2 ${opp.won ? 'text-emerald-400' : 'text-rose-400'}`}>
                                {opp.myScore} : {opp.oppScore}
                              </span>

                              <div 
                                className="w-5 h-5 rounded flex items-center justify-center font-gaming text-[10px] text-white font-bold"
                                style={{ backgroundColor: opp.opponentColor }}
                              >
                                {opp.opponentTag}
                              </div>
                              <span className="font-gaming font-bold text-slate-300 text-sm">
                                {opp.opponentName}
                              </span>
                            </div>

                            {/* Match Blue Button */}
                            <div className="w-16 text-right">
                              <button
                                onClick={() => onSelectMatch(m.id)}
                                className="px-2.5 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded text-[11px] font-bold transition-colors shadow-sm"
                              >
                                Match
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* 5. TAB CONTENT: ROSTER */}
      {activeTab === 'roster' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3">
            {currentRoster.map((player) => {
              const pStatsList = stats.filter(s => s.playerId === player.id);
              let totalKills = 0;
              let totalDeaths = 0;
              let totalMatches = 0;
              pStatsList.forEach(s => {
                totalKills += s.kills;
                totalDeaths += s.deaths;
                totalMatches += s.matches;
              });
              const kd = totalDeaths === 0 ? totalKills : Number((totalKills / totalDeaths).toFixed(2));
              const isCaptain = Boolean(activeIglPlayerId && player.id === activeIglPlayerId);

              return (
                <div
                  key={player.id}
                  onClick={() => onSelectPlayer(player.id)}
                  className="bg-[#1b222d] border border-slate-800 hover:border-purple-500/70 rounded-xl overflow-hidden cursor-pointer transition-all p-3 text-center group"
                >
                  <div className="relative w-16 h-16 mx-auto mb-2">
                    <div className="w-16 h-16 rounded-full overflow-hidden bg-slate-800 border-2 border-slate-700 group-hover:border-purple-400 transition-colors">
                      <img src={getPlayerAvatar(player.avatarUrl)} alt={player.nick} className="w-full h-full object-cover" />
                    </div>
                    {isCaptain && (
                      <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-blue-600 text-white text-[10px] flex items-center justify-center shadow-md font-bold" title="IGL / Capitão">
                        👑
                      </span>
                    )}
                  </div>

                  <h4 className="font-gaming font-bold text-sm text-white group-hover:text-purple-300 transition-colors">
                    {player.nick}
                  </h4>

                  <div className="mt-2 pt-2 border-t border-slate-800 text-[10px] font-mono flex justify-between text-slate-400">
                    <span>K/D: <strong className="text-emerald-400">{kd}</strong></span>
                    <span>{totalMatches} jogos</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Movimentações Recentes no Elenco (Chegadas e Saídas) */}
          <div className="mt-6 pt-6 border-t border-slate-800/80">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xs font-mono font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2">
                <span>🔁</span> Movimentações Recentes no Elenco
              </h3>
              <button
                type="button"
                onClick={() => setActiveTab('transfers')}
                className="text-xs font-bold text-purple-400 hover:text-purple-300 transition-colors flex items-center gap-1"
              >
                <span>Ver linha do tempo completa</span>
                <span>➔</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Chegadas Recentes */}
              <div className="bg-[#1b222d] border border-slate-800 rounded-xl p-4">
                <span className="text-[11px] font-mono font-bold text-emerald-400 uppercase tracking-wider block mb-3 flex items-center gap-1.5">
                  <span>📥</span> Chegadas Recentes ({recentArrivals.length})
                </span>

                {recentArrivals.length === 0 ? (
                  <p className="text-xs text-slate-500 italic py-3 text-center">Nenhuma chegada recente registrada.</p>
                ) : (
                  <div className="space-y-2">
                    {recentArrivals.slice(0, 4).map(({ transfer, player }) => (
                      <div 
                        key={transfer.id}
                        onClick={() => player && onSelectPlayer(player.id)}
                        className="flex items-center justify-between p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 hover:border-emerald-500/50 cursor-pointer transition-all group"
                      >
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full overflow-hidden bg-slate-800 flex-shrink-0 border border-slate-700 group-hover:border-emerald-400">
                            <img src={getPlayerAvatar(player?.avatarUrl || transfer.playerAvatarUrl)} alt={player?.nick || transfer.playerNick} className="w-full h-full object-cover" />
                          </div>
                          <div>
                            <span className="font-gaming font-bold text-white text-xs group-hover:text-emerald-300 transition-colors block">
                              {player?.nick || transfer.playerNick}
                            </span>
                            <span className="text-[10px] text-slate-400 font-mono block">
                              Veio de: <strong className="text-purple-300">{transfer.fromTeamName || 'Agente Livre'}</strong>
                            </span>
                          </div>
                        </div>

                        <span className="text-[10px] text-slate-500 font-mono">
                          {transfer.date ? new Date(transfer.date).toLocaleDateString('pt-BR') : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Saídas Recentes */}
              <div className="bg-[#1b222d] border border-slate-800 rounded-xl p-4">
                <span className="text-[11px] font-mono font-bold text-rose-400 uppercase tracking-wider block mb-3 flex items-center gap-1.5">
                  <span>📤</span> Saídas Recentes ({recentDepartures.length})
                </span>

                {recentDepartures.length === 0 ? (
                  <p className="text-xs text-slate-500 italic py-3 text-center">Nenhuma saída recente registrada.</p>
                ) : (
                  <div className="space-y-2">
                    {recentDepartures.slice(0, 4).map(({ transfer, player }) => (
                      <div 
                        key={transfer.id}
                        onClick={() => player && onSelectPlayer(player.id)}
                        className="flex items-center justify-between p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 hover:border-rose-500/50 cursor-pointer transition-all group"
                      >
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full overflow-hidden bg-slate-800 flex-shrink-0 border border-slate-700 group-hover:border-rose-400">
                            <img src={getPlayerAvatar(player?.avatarUrl || transfer.playerAvatarUrl)} alt={player?.nick || transfer.playerNick} className="w-full h-full object-cover" />
                          </div>
                          <div>
                            <span className="font-gaming font-bold text-white text-xs group-hover:text-rose-300 transition-colors block">
                              {player?.nick || transfer.playerNick}
                            </span>
                            <span className="text-[10px] text-slate-400 font-mono block">
                              Foi para: <strong className="text-purple-300">{transfer.toTeamName || 'Sem time (Agente Livre)'}</strong>
                            </span>
                          </div>
                        </div>

                        <span className="text-[10px] text-slate-500 font-mono">
                          {transfer.date ? new Date(transfer.date).toLocaleDateString('pt-BR') : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 5.1 TAB CONTENT: TRANSFERS & LINHA DO TEMPO DOS JOGADORES */}
      {activeTab === 'transfers' && (
        <div className="space-y-6">
          {/* Métricas do Mercado */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-[#1b222d] border border-slate-800 p-5 rounded-xl flex items-center gap-4 shadow-md">
              <div className="w-12 h-12 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center text-2xl font-bold">
                📥
              </div>
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block font-mono">
                  Contratações / Chegadas
                </span>
                <span className="font-gaming font-bold text-white text-2xl">
                  {recentArrivals.length}
                </span>
              </div>
            </div>

            <div className="bg-[#1b222d] border border-slate-800 p-5 rounded-xl flex items-center gap-4 shadow-md">
              <div className="w-12 h-12 rounded-xl bg-rose-500/10 text-rose-400 flex items-center justify-center text-2xl font-bold">
                📤
              </div>
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block font-mono">
                  Saídas / Dispensas
                </span>
                <span className="font-gaming font-bold text-white text-2xl">
                  {recentDepartures.length}
                </span>
              </div>
            </div>

            <div className="bg-[#1b222d] border border-slate-800 p-5 rounded-xl flex items-center gap-4 shadow-md">
              <div className="w-12 h-12 rounded-xl bg-purple-500/10 text-purple-400 flex items-center justify-center text-2xl font-bold">
                👥
              </div>
              <div>
                <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block font-mono">
                  Ex-jogadores da equipe
                </span>
                <span className="font-gaming font-bold text-purple-300 text-2xl">
                  {formerPlayers.length}
                </span>
              </div>
            </div>
          </div>

          {/* Chegadas e Saídas Recentes - Destaques lado a lado */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Quem foi adicionado recentemente e de qual time veio */}
            <div className="bg-[#1b222d] border border-slate-800 rounded-xl p-5 shadow-lg">
              <div className="flex items-center justify-between pb-3 border-b border-slate-800/80 mb-3">
                <span className="text-xs font-mono font-bold text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
                  <span>📥</span> Chegadas Recentes
                </span>
                <span className="text-[11px] text-slate-500 font-mono">
                  De qual time veio
                </span>
              </div>

              {recentArrivals.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500 italic">
                  Nenhuma contratação registrada até o momento.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {recentArrivals.map(({ transfer, player }) => (
                    <div 
                      key={transfer.id}
                      onClick={() => player && onSelectPlayer(player.id)}
                      className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 hover:border-emerald-500/50 transition-all flex items-center justify-between cursor-pointer group"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full overflow-hidden bg-slate-800 flex-shrink-0 border border-slate-700 group-hover:border-emerald-400 transition-colors">
                          <img src={getPlayerAvatar(player?.avatarUrl || transfer.playerAvatarUrl)} alt={player?.nick || transfer.playerNick} className="w-full h-full object-cover" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-gaming font-bold text-white text-sm group-hover:text-emerald-300 transition-colors">
                              {player?.nick || transfer.playerNick}
                            </span>
                            <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                              Entrou
                            </span>
                          </div>
                          <p className="text-xs text-slate-400 mt-0.5 font-mono">
                            Veio de: <strong className="text-purple-300">{transfer.fromTeamName || 'Agente Livre'}</strong>
                            {transfer.fromTeamTag && ` [${transfer.fromTeamTag}]`}
                          </p>
                        </div>
                      </div>

                      <div className="text-right">
                        <span className="text-xs font-mono text-slate-400 block">
                          {transfer.date ? new Date(transfer.date).toLocaleDateString('pt-BR') : ''}
                        </span>
                        {transfer.reason && (
                          <span className="text-[10px] text-slate-500 italic line-clamp-1 max-w-[140px]">
                            {transfer.reason}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Quem saiu recentemente e pra qual time foi */}
            <div className="bg-[#1b222d] border border-slate-800 rounded-xl p-5 shadow-lg">
              <div className="flex items-center justify-between pb-3 border-b border-slate-800/80 mb-3">
                <span className="text-xs font-mono font-bold text-rose-400 uppercase tracking-wider flex items-center gap-1.5">
                  <span>📤</span> Saídas Recentes
                </span>
                <span className="text-[11px] text-slate-500 font-mono">
                  Pra qual time foi
                </span>
              </div>

              {recentDepartures.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500 italic">
                  Nenhuma saída registrada até o momento.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {recentDepartures.map(({ transfer, player }) => (
                    <div 
                      key={transfer.id}
                      onClick={() => player && onSelectPlayer(player.id)}
                      className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 hover:border-rose-500/50 transition-all flex items-center justify-between cursor-pointer group"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full overflow-hidden bg-slate-800 flex-shrink-0 border border-slate-700 group-hover:border-rose-400 transition-colors">
                          <img src={getPlayerAvatar(player?.avatarUrl || transfer.playerAvatarUrl)} alt={player?.nick || transfer.playerNick} className="w-full h-full object-cover" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-gaming font-bold text-white text-sm group-hover:text-rose-300 transition-colors">
                              {player?.nick || transfer.playerNick}
                            </span>
                            <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-400 border border-rose-500/20">
                              Saiu
                            </span>
                          </div>
                          <p className="text-xs text-slate-400 mt-0.5 font-mono">
                            Foi para: <strong className="text-purple-300">{transfer.toTeamName || 'Sem time (Agente Livre)'}</strong>
                            {transfer.toTeamTag && ` [${transfer.toTeamTag}]`}
                          </p>
                        </div>
                      </div>

                      <div className="text-right">
                        <span className="text-xs font-mono text-slate-400 block">
                          {transfer.date ? new Date(transfer.date).toLocaleDateString('pt-BR') : ''}
                        </span>
                        {transfer.reason && (
                          <span className="text-[10px] text-slate-500 italic line-clamp-1 max-w-[140px]">
                            {transfer.reason}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Linha do Tempo Cronológica Completa dos Jogadores que passaram pelo time */}
          <div className="bg-[#1b222d] border border-slate-800 rounded-xl p-5 sm:p-6 shadow-xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800/80 mb-6">
              <div>
                <h3 className="text-sm font-gaming font-bold text-white uppercase tracking-wider flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-purple-500"></span>
                  Linha do Tempo dos Jogadores que passaram pelo time
                </h3>
                <p className="text-xs text-slate-400 font-mono mt-1">
                  Movimentações cronológicas de chegadas, saídas e transferências de {teamName}.
                </p>
              </div>

              {/* Filtros da Linha do Tempo */}
              <div className="flex items-center gap-1.5 bg-slate-900 p-1 rounded-xl border border-slate-800">
                <button
                  type="button"
                  onClick={() => setTransferFilter('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    transferFilter === 'all'
                      ? 'bg-purple-600 text-white shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Todas ({teamTransfers.length})
                </button>
                <button
                  type="button"
                  onClick={() => setTransferFilter('arrivals')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    transferFilter === 'arrivals'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Chegadas ({recentArrivals.length})
                </button>
                <button
                  type="button"
                  onClick={() => setTransferFilter('departures')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    transferFilter === 'departures'
                      ? 'bg-rose-600 text-white shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Saídas ({recentDepartures.length})
                </button>
              </div>
            </div>

            {(() => {
              const myTeamIds = new Set(matchingTeams.map(t => t.id));
              const normKey = teamKey.trim().toUpperCase();
              const myTags = new Set(matchingTeams.map(t => (t.tag || '').trim().toUpperCase()));
              myTags.add(normKey);

              const filtered = teamTransfers.filter(tr => {
                const isTo = (tr.toTeamId && myTeamIds.has(tr.toTeamId)) || (tr.toTeamTag && myTags.has(tr.toTeamTag.trim().toUpperCase()));
                const isFrom = (tr.fromTeamId && myTeamIds.has(tr.fromTeamId)) || (tr.fromTeamTag && myTags.has(tr.fromTeamTag.trim().toUpperCase()));
                if (transferFilter === 'arrivals') return isTo;
                if (transferFilter === 'departures') return isFrom;
                return true;
              });

              if (filtered.length === 0) {
                return (
                  <div className="py-10 text-center text-xs text-slate-500 italic bg-slate-900/40 rounded-xl">
                    Nenhuma transferência encontrada para o filtro selecionado.
                  </div>
                );
              }

              return renderHltvTransferList(filtered);
            })()}
          </div>

          {/* Ex-jogadores que passaram pelo time */}
          <div className="bg-[#1b222d] border border-slate-800 rounded-xl p-5 sm:p-6 shadow-xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-800/80 mb-4">
              <div>
                <h3 className="text-sm font-gaming font-bold text-white uppercase tracking-wider flex items-center gap-2">
                  <span>👥</span> Ex-jogadores que passaram por {teamName}
                </h3>
                <p className="text-xs text-slate-400 font-mono mt-0.5">
                  Atletas que defenderam a equipe e já não fazem parte do elenco titular ativo.
                </p>
              </div>
              <span className="text-xs font-mono font-bold text-purple-300 bg-purple-950/60 border border-purple-500/30 px-3 py-1 rounded-xl">
                {formerPlayers.length} ex-jogador{formerPlayers.length !== 1 ? 'es' : ''}
              </span>
            </div>

            {formerPlayers.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500 italic bg-slate-900/40 rounded-xl">
                Nenhum ex-jogador registrado ainda para esta organização.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                {formerPlayers.map(({ player, departureInfo, matchesPlayed }) => (
                  <div
                    key={player.id}
                    onClick={() => onSelectPlayer(player.id)}
                    className="bg-slate-900/80 border border-slate-800 hover:border-purple-500/70 p-3.5 rounded-xl cursor-pointer transition-all group flex flex-col justify-between"
                  >
                    <div>
                      <div className="w-14 h-14 mx-auto rounded-full overflow-hidden bg-slate-800 border-2 border-slate-700 mb-2 group-hover:border-purple-400 transition-colors">
                        <img src={getPlayerAvatar(player.avatarUrl)} alt={player.nick} className="w-full h-full object-cover" />
                      </div>

                      <h4 className="font-gaming font-bold text-sm text-center text-white group-hover:text-purple-300 transition-colors">
                        {player.nick}
                      </h4>
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-slate-800/80 text-[10px] font-mono space-y-1">
                      {departureInfo ? (
                        <div className="text-slate-400 truncate">
                          Destino: <strong className="text-purple-300">{departureInfo.toTeamName || 'Agente Livre'}</strong>
                        </div>
                      ) : (
                        <div className="text-slate-400">
                          {matchesPlayed > 0 ? `${matchesPlayed} mapa(s) disputado(s)` : 'Passagem registrada'}
                        </div>
                      )}
                      {departureInfo?.date && (
                        <div className="text-slate-500">
                          Saída: {new Date(departureInfo.date).toLocaleDateString('pt-BR')}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 6. TAB CONTENT: ACHIEVEMENTS */}
      {activeTab === 'achievements' && (
        <div className="bg-[#1b222d] border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h3 className="text-sm font-gaming font-bold text-white uppercase">
              Campeonatos & Conquistas de {teamName}
            </h3>
            <button
              type="button"
              onClick={() => setIsAddingCustomTrophy(true)}
              className="self-start sm:self-auto px-3 py-1.5 bg-amber-600/20 hover:bg-amber-600/30 text-amber-300 border border-amber-500/30 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm"
            >
              <span>+</span>
              <span>Adicionar Troféu Avulso</span>
            </button>
          </div>

          <div className="space-y-3">
            {matchingTeams.map(mt => {
              const champ = championships.find(c => c.id === mt.championshipId);
              if (!champ) return null;
              const isWinner = champ.status === 'finished' && champ.winnerTeamId === mt.id;

              return (
                <div 
                  key={mt.id}
                  className="bg-slate-900 border border-slate-800 p-4 rounded-xl flex items-center justify-between"
                >
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">{isWinner ? '🏆' : '🎮'}</span>
                    <div>
                      <h4 
                        onClick={() => onSelectChampionship?.(champ.id)}
                        className="font-gaming font-bold text-base text-white hover:text-purple-400 cursor-pointer transition-colors"
                      >
                        {champ.name}
                      </h4>
                      <span className="text-xs text-slate-400 font-mono">
                        Formato: {champ.defaultFormat} &bull; {mt.playerIds.length} jogadores escalados
                      </span>
                    </div>
                  </div>

                  {isWinner ? (
                    <span className="text-xs font-bold text-amber-400 bg-amber-500/10 border border-amber-500/30 px-3 py-1 rounded-lg">
                      CAMPEÃO 🏆
                    </span>
                  ) : (
                    <span className="text-xs text-slate-500 font-mono">
                      Participante Oficial
                    </span>
                  )}
                </div>
              );
            })}

            {/* Troféus Avulsos Adicionados */}
            {customTrophies.length > 0 && (
              <div className="pt-4 border-t border-slate-800/80 space-y-3">
                <h4 className="text-xs font-mono font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                  <span>🏆</span> Troféus Avulsos & Títulos Extras ({customTrophies.length})
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {customTrophies.map(ct => (
                    <div key={ct.id} className="bg-slate-900 border border-slate-800 p-3.5 rounded-xl flex items-center justify-between group hover:border-purple-500/50 transition-all">
                      <div className="flex items-center gap-3">
                        <span className="text-2xl">{ct.icon || '🏆'}</span>
                        <div>
                          <div className="text-xs font-gaming font-bold text-white">{ct.title}</div>
                          <div className="text-[10px] font-mono text-slate-400">{ct.event || ct.date || 'Conquista Avulsa'}</div>
                        </div>
                      </div>
                      {effectiveIsAdmin && (
                        <button
                          type="button"
                          onClick={() => handleRemoveCustomTrophy(ct.id)}
                          className="text-slate-500 hover:text-rose-400 text-xs px-2 py-1 rounded hover:bg-slate-800 transition-colors"
                          title="Remover troféu avulso (Admin)"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 7. TAB CONTENT: STATS */}
      {activeTab === 'stats' && (
        <div className="bg-[#1b222d] border border-slate-800 rounded-xl p-6">
          <h3 className="text-sm font-gaming font-bold text-white uppercase mb-4">
            Estatísticas Gerais da Equipe
          </h3>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
            <div className="bg-slate-900 p-4 rounded-xl border border-slate-800">
              <span className="text-[10px] text-slate-500 uppercase font-bold block mb-1">Total de Séries</span>
              <span className="text-2xl font-gaming font-bold text-white">{teamMetrics.seriesPlayed}</span>
            </div>
            <div className="bg-slate-900 p-4 rounded-xl border border-slate-800">
              <span className="text-[10px] text-slate-500 uppercase font-bold block mb-1">Séries Vencidas</span>
              <span className="text-2xl font-gaming font-bold text-emerald-400">{teamMetrics.seriesWon}</span>
            </div>
            <div className="bg-slate-900 p-4 rounded-xl border border-slate-800">
              <span className="text-[10px] text-slate-500 uppercase font-bold block mb-1">Mapas Disputados</span>
              <span className="text-2xl font-gaming font-bold text-white">{teamMetrics.mapsPlayed}</span>
            </div>
            <div className="bg-slate-900 p-4 rounded-xl border border-slate-800">
              <span className="text-[10px] text-slate-500 uppercase font-bold block mb-1">Taxa de Vitória</span>
              <span className="text-2xl font-gaming font-bold text-teal-400">{teamMetrics.winRate}%</span>
            </div>
          </div>
        </div>
      )}

      {/* 8. TAB CONTENT: INFO */}
      {activeTab === 'info' && (
        <div className="space-y-6">
          {/* 1. Lineup Ativa da Equipe (permanece ACIMA da Team Transfers) */}
          <div className="bg-[#1b222d] border border-slate-800 rounded-xl overflow-hidden shadow-xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 bg-slate-900/60">
              <div className="flex items-center gap-2.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-sm shadow-emerald-500/50"></span>
                <h3 className="text-sm font-gaming font-bold text-white uppercase tracking-wider">
                  Lineup Ativa ({currentRoster.length})
                </h3>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {activeIglPlayer && (
                  <span className="text-xs font-mono text-slate-300 bg-blue-950/50 px-2.5 py-1 rounded-lg border border-blue-500/30">
                    👑 IGL: <strong className="text-blue-300 font-bold">{activeIglPlayer.nick}</strong>
                  </span>
                )}
                {currentCoach && (
                  <span className="text-xs font-mono text-slate-300 bg-slate-800/80 px-2.5 py-1 rounded-lg border border-slate-700/60">
                    Coach: <strong className="text-amber-400 font-bold">{currentCoach}</strong>
                  </span>
                )}
              </div>
            </div>

            {currentRoster.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500 italic">
                Nenhum jogador escalado para esta equipe no momento.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 p-4">
                {currentRoster.map((player) => {
                  const pStatsList = stats.filter(s => s.playerId === player.id);
                  let totalKills = 0;
                  let totalDeaths = 0;
                  let totalMatches = 0;
                  pStatsList.forEach(s => {
                    totalKills += s.kills;
                    totalDeaths += s.deaths;
                    totalMatches += s.matches;
                  });
                  const kd = totalDeaths === 0 ? totalKills : Number((totalKills / totalDeaths).toFixed(2));
                  const isCaptain = Boolean(activeIglPlayerId && player.id === activeIglPlayerId);

                  return (
                    <div
                      key={player.id}
                      onClick={() => onSelectPlayer(player.id)}
                      className="bg-slate-900/80 border border-slate-800 hover:border-emerald-500/60 rounded-xl p-3 flex flex-col items-center text-center cursor-pointer group transition-all shadow-md hover:scale-[1.02]"
                    >
                      <div className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-full overflow-hidden bg-slate-800 border-2 border-slate-700/80 mb-2.5 group-hover:border-emerald-400 transition-colors shadow-inner flex-shrink-0">
                        <img
                          src={getPlayerAvatar(player.avatarUrl)}
                          alt={player.nick}
                          className="w-full h-full object-cover"
                        />
                        {isCaptain && (
                          <span className="absolute bottom-0 right-0 w-5 h-5 rounded-full bg-blue-600 text-white text-[10px] flex items-center justify-center shadow-md font-bold" title="IGL / Capitão">
                            👑
                          </span>
                        )}
                      </div>

                      <span className="font-gaming font-bold text-xs sm:text-sm text-white group-hover:text-emerald-300 transition-colors truncate max-w-full">
                        {player.nick}
                      </span>

                      <div className="mt-2 pt-1.5 border-t border-slate-800/80 w-full flex items-center justify-between text-[10px] font-mono text-slate-400">
                        <span>K/D: <strong className="text-emerald-400">{kd}</strong></span>
                        <span>{totalMatches} jogos</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 2. Card Oficial HLTV: Team Transfers (abaixo da Lineup Ativa) */}
          <div className="bg-[#1b222d] border border-slate-800 rounded-xl overflow-hidden shadow-xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 bg-slate-900/60">
              <div className="flex items-center gap-2.5">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-500 shadow-sm shadow-blue-500/50"></span>
                <h3 className="text-sm font-gaming font-bold text-white uppercase tracking-wider">
                  Team transfers
                </h3>
              </div>
              <span className="text-xs font-mono text-slate-400">
                {teamTransfers.length} {teamTransfers.length === 1 ? 'movimentação' : 'movimentações'}
              </span>
            </div>

            <div className="p-2 sm:p-3">
              {renderHltvTransferList(teamTransfers)}
            </div>
          </div>

          {/* 3. Sobre a Organização */}
          <div className="bg-[#1b222d] border border-slate-800 rounded-xl p-6 text-slate-300 text-xs leading-relaxed space-y-3 shadow-md">
            <h3 className="text-sm font-gaming font-bold text-white uppercase flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-blue-500"></span>
              Sobre a Organização {teamName}
            </h3>
            <p>
              Equipe competitiva cadastrada no circuito X5 dos Amigos. Disputa partidas e torneios nos formatos MD1, MD3 e MD5, com pontuação agregada no Ranking Mundial HLTV.
            </p>
            <div className="bg-slate-900 p-3 rounded-lg border border-slate-800 font-mono text-[11px] text-slate-400">
              Lineup ativa: {currentRoster.map(p => p.nick).join(' • ')}
            </div>
          </div>
        </div>
      )}

      {/* Modal para Adicionar Troféu Avulso (Apenas Administrador) */}
      {effectiveIsAdmin && isAddingCustomTrophy && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl p-6 md:p-8 max-w-md w-full shadow-2xl relative overflow-hidden animate-in zoom-in-95">
            <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-amber-500 to-purple-600"></div>

            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-2.5">
                <span className="text-2xl">🏆</span>
                <div>
                  <h4 className="text-base font-gaming font-bold text-white">Adicionar Troféu Avulso</h4>
                  <p className="text-[11px] text-slate-400">Adicione uma conquista ou título avulso para {teamName}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAddingCustomTrophy(false)}
                className="text-slate-400 hover:text-white text-xs font-bold px-2 py-1 rounded-lg hover:bg-slate-800"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddCustomTrophy} className="space-y-4">
              <div>
                <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                  Título / Nome da Conquista *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Major Rio 2023, ESL Pro League, Copa X5..."
                  value={newTrophyTitle}
                  onChange={(e) => setNewTrophyTitle(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-white outline-none focus:border-amber-500 font-bold"
                  autoFocus
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                  Ícone do Troféu
                </label>
                <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                  {['🏆', '🥇', '🥈', '🥉', '🎖️', '👑', '⭐', '🛡️'].map(icon => (
                    <button
                      key={icon}
                      type="button"
                      onClick={() => setNewTrophyIcon(icon)}
                      className={`h-10 rounded-xl flex items-center justify-center text-lg transition-all ${
                        newTrophyIcon === icon
                          ? 'bg-amber-500/20 border-2 border-amber-400 scale-105 shadow-md'
                          : 'bg-slate-950 border border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      {icon}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                  Evento / Descrição (Opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ex: 1º Lugar - Campeão Invicto"
                  value={newTrophyEvent}
                  onChange={(e) => setNewTrophyEvent(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-white outline-none focus:border-amber-500 font-mono"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                  Ano / Data (Opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ex: 2024, Maio/2024"
                  value={newTrophyDate}
                  onChange={(e) => setNewTrophyDate(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-white outline-none focus:border-amber-500 font-mono"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsAddingCustomTrophy(false)}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold rounded-xl transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 text-slate-950 font-black text-xs rounded-xl shadow-lg transition-transform active:scale-95 flex items-center gap-1.5"
                >
                  <span>✓</span>
                  <span>Adicionar Troféu</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default TeamProfile;
