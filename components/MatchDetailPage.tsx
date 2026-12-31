import React, { useState, useMemo } from 'react';
import { Championship, ChampionshipTeam, ChampionshipMatch, Player, MatchMapGame } from '../types';

interface MatchDetailPageProps {
  match: ChampionshipMatch;
  championship?: Championship;
  teams: ChampionshipTeam[];
  players: Player[];
  onBack: () => void;
  onSelectPlayer?: (playerId: string) => void;
  onOpenFeedPrint?: (matchId: string, mapNumber?: number) => void;
  isAdmin?: boolean;
}

export const MatchDetailPage: React.FC<MatchDetailPageProps> = ({
  match,
  championship,
  teams,
  players,
  onBack,
  onSelectPlayer,
  onOpenFeedPrint,
  isAdmin
}) => {
  // selectedView: 'all' para somar todos os mapas ou número do mapa (1, 2, 3...)
  const [selectedMapIndex, setSelectedMapIndex] = useState<'all' | number>('all');

  const team1 = useMemo(() => teams.find(t => t.id === match.team1Id), [teams, match.team1Id]);
  const team2 = useMemo(() => teams.find(t => t.id === match.team2Id), [teams, match.team2Id]);

  const t1Name = team1?.name || 'Time 1';
  const t2Name = team2?.name || 'Time 2';
  const t1Tag = team1?.tag || 'T1';
  const t2Tag = team2?.tag || 'T2';
  const t1Color = team1?.color || '#3b82f6';
  const t2Color = team2?.color || '#10b981';

  const resolveTeamLogo = (team?: ChampionshipTeam): string | undefined => {
    if (!team) return undefined;
    if (team.logoUrl) return team.logoUrl;
    const normTag = (team.tag || '').trim().toUpperCase();
    if (!normTag) return undefined;
    return teams.find(t => (t.tag || '').trim().toUpperCase() === normTag && Boolean(t.logoUrl))?.logoUrl;
  };

  const t1Logo = resolveTeamLogo(team1);
  const t2Logo = resolveTeamLogo(team2);

  const renderTeamBadge = (
    logo: string | undefined,
    label: string,
    color: string,
    sizeClass: string,
    textClass: string,
    roundedClass = 'rounded-lg'
  ) => (
    <div
      className={`${sizeClass} ${roundedClass} flex items-center justify-center font-gaming font-bold text-white flex-shrink-0 overflow-hidden border border-white/10 shadow-sm`}
      style={{ backgroundColor: logo ? '#0f172a' : color }}
    >
      {logo ? (
        <img src={logo} alt={label} className="w-full h-full object-cover" />
      ) : (
        <span className={textClass}>{label}</span>
      )}
    </div>
  );

  const isFinished = match.status === 'finished';
  const isLive = match.status === 'live';
  const t1WonSeries = isFinished && match.team1Score > match.team2Score;
  const t2WonSeries = isFinished && match.team2Score > match.team1Score;

  // Max maps needed according to format
  const totalMapsInFormat = match.format === 'MD1' ? 1 : match.format === 'MD3' ? 3 : 5;
  const mapsNeededToWin = match.format === 'MD1' ? 1 : match.format === 'MD3' ? 2 : 3;

  // Calcula estatísticas exibidas conforme a aba selecionada (todos os mapas ou mapa específico)
  const currentViewStats = useMemo(() => {
    let relevantMaps: MatchMapGame[] = [];
    if (selectedMapIndex === 'all') {
      relevantMaps = match.maps || [];
    } else {
      const single = (match.maps || []).find(m => m.mapNumber === selectedMapIndex);
      if (single) relevantMaps = [single];
    }

    const t1PlayersMap: Record<string, {
      player: Player;
      kills: number;
      deaths: number;
      assists: number;
      damage: number;
      hsPercentSum: number;
      mapsPlayed: number;
    }> = {};

    const t2PlayersMap: Record<string, {
      player: Player;
      kills: number;
      deaths: number;
      assists: number;
      damage: number;
      hsPercentSum: number;
      mapsPlayed: number;
    }> = {};

    let t1TotalKills = 0;
    let t1TotalDeaths = 0;
    let t1TotalDamage = 0;
    let t2TotalKills = 0;
    let t2TotalDeaths = 0;
    let t2TotalDamage = 0;

    relevantMaps.forEach(mp => {
      mp.players.forEach(p => {
        const registered = players.find(rp => rp.id === p.playerId || rp.nick.toLowerCase() === p.nick.toLowerCase());
        const playerObj = registered || { id: p.playerId, nick: p.nick };

        if (p.team === 'team1') {
          t1TotalKills += p.kills;
          t1TotalDeaths += p.deaths;
          t1TotalDamage += p.damage;

          if (!t1PlayersMap[p.nick]) {
            t1PlayersMap[p.nick] = {
              player: playerObj,
              kills: 0,
              deaths: 0,
              assists: 0,
              damage: 0,
              hsPercentSum: 0,
              mapsPlayed: 0
            };
          }
          t1PlayersMap[p.nick].kills += p.kills;
          t1PlayersMap[p.nick].deaths += p.deaths;
          t1PlayersMap[p.nick].assists += p.assists;
          t1PlayersMap[p.nick].damage += p.damage;
          t1PlayersMap[p.nick].hsPercentSum += p.hsPercent;
          t1PlayersMap[p.nick].mapsPlayed += 1;
        } else {
          t2TotalKills += p.kills;
          t2TotalDeaths += p.deaths;
          t2TotalDamage += p.damage;

          if (!t2PlayersMap[p.nick]) {
            t2PlayersMap[p.nick] = {
              player: playerObj,
              kills: 0,
              deaths: 0,
              assists: 0,
              damage: 0,
              hsPercentSum: 0,
              mapsPlayed: 0
            };
          }
          t2PlayersMap[p.nick].kills += p.kills;
          t2PlayersMap[p.nick].deaths += p.deaths;
          t2PlayersMap[p.nick].assists += p.assists;
          t2PlayersMap[p.nick].damage += p.damage;
          t2PlayersMap[p.nick].hsPercentSum += p.hsPercent;
          t2PlayersMap[p.nick].mapsPlayed += 1;
        }
      });
    });

    const formatList = (mapObj: typeof t1PlayersMap) => {
      return Object.values(mapObj).map(item => {
        const kd = item.deaths === 0 ? item.kills : item.kills / item.deaths;
        const diff = item.kills - item.deaths;
        const avgHs = item.mapsPlayed > 0 ? Math.round(item.hsPercentSum / item.mapsPlayed) : 0;
        const adr = item.mapsPlayed > 0 ? Math.round(item.damage / item.mapsPlayed) : 0;
        return {
          ...item,
          kd,
          diff,
          avgHs,
          adr
        };
      }).sort((a, b) => b.kills - a.kills);
    };

    const t1List = formatList(t1PlayersMap);
    const t2List = formatList(t2PlayersMap);

    // MVP da visualização selecionada
    const allPlayersList = [...t1List, ...t2List].sort((a, b) => {
      if (b.kills !== a.kills) return b.kills - a.kills;
      return b.kd - a.kd;
    });

    const mvpPlayer = allPlayersList.length > 0 ? allPlayersList[0] : null;

    return {
      t1List,
      t2List,
      t1TotalKills,
      t1TotalDeaths,
      t1TotalDamage,
      t2TotalKills,
      t2TotalDeaths,
      t2TotalDamage,
      mvpPlayer,
      relevantMaps
    };
  }, [match.maps, selectedMapIndex, players]);

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      {/* Top Header / Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-bold text-slate-400 hover:text-white transition-colors bg-slate-900 border border-slate-800 px-4 py-2 rounded-xl"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path>
          </svg>
          {championship ? `Voltar para ${championship.name}` : 'Voltar'}
        </button>

        {isAdmin && onOpenFeedPrint && (
          <button
            onClick={() => onOpenFeedPrint(match.id, typeof selectedMapIndex === 'number' ? selectedMapIndex : (match.maps.length + 1))}
            className="inline-flex items-center gap-2 text-xs font-bold text-white bg-purple-600 hover:bg-purple-500 px-4 py-2 rounded-xl shadow-lg shadow-purple-600/20 transition-all"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"></path>
            </svg>
            Alimentar com Print (IA)
          </button>
        )}
      </div>

      {/* Main Match Header & Arena Scoreboard */}
      <div className="relative overflow-hidden bg-slate-900/90 border border-slate-800 rounded-3xl p-6 md:p-10 shadow-2xl">
        <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-purple-500 via-blue-500 to-emerald-500"></div>

        {/* Match info row */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-8">
          <div className="flex items-center gap-2.5">
            <span className="px-3 py-1 rounded-full bg-slate-800 border border-slate-700 text-xs font-bold text-slate-300 uppercase tracking-wider">
              {match.stage || 'Confronto Oficial'}
            </span>
            <span className="px-3 py-1 rounded-full bg-purple-500/10 border border-purple-500/30 text-purple-300 text-xs font-mono font-bold uppercase">
              Modelo {match.format} (Primeiro a {mapsNeededToWin})
            </span>
            <span
              className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
                isLive
                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 animate-pulse'
                  : isFinished
                  ? 'bg-slate-800 text-slate-400 border border-slate-700'
                  : 'bg-amber-500/10 text-amber-400 border border-amber-500/30'
              }`}
            >
              {isLive ? '● AO VIVO' : isFinished ? 'Partida Finalizada' : 'Partida Agendada'}
            </span>
          </div>

          <span className="text-xs text-slate-500 font-medium">
            {new Date(match.date).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
          </span>
        </div>

        {/* Big Versus Banner */}
        <div className="flex flex-col md:flex-row items-center justify-between gap-8 my-6">
          {/* Team 1 */}
          <div className="flex-1 flex flex-col md:flex-row items-center md:justify-end gap-4 w-full text-center md:text-right">
            <div>
              <h2 className={`text-2xl md:text-4xl font-gaming font-bold truncate ${t1WonSeries ? 'text-emerald-400 drop-shadow-[0_0_15px_rgba(52,211,153,0.3)]' : 'text-slate-100'}`}>
                {t1Name}
              </h2>
              <span className="text-xs font-mono text-slate-400 uppercase tracking-widest">TAG: [{t1Tag}]</span>
            </div>
            {renderTeamBadge(t1Logo, t1Tag, t1Color, 'w-16 h-16 md:w-20 md:h-20 shadow-xl', 'text-2xl md:text-3xl', 'rounded-2xl')}
          </div>

          {/* Series Score Center */}
          <div className="flex flex-col items-center justify-center px-4">
            <div className="flex items-center gap-4 bg-slate-950 px-8 py-4 rounded-3xl border border-slate-800 shadow-2xl">
              <span className={`text-5xl md:text-7xl font-gaming font-black ${t1WonSeries ? 'text-emerald-400' : isFinished ? 'text-rose-400' : 'text-white'}`}>
                {match.team1Score}
              </span>
              <div className="flex flex-col items-center">
                <span className="text-xs font-bold uppercase tracking-widest text-slate-500">SÉRIE</span>
                <span className="text-slate-600 font-bold text-xl">X</span>
              </div>
              <span className={`text-5xl md:text-7xl font-gaming font-black ${t2WonSeries ? 'text-emerald-400' : isFinished ? 'text-rose-400' : 'text-white'}`}>
                {match.team2Score}
              </span>
            </div>

            {isFinished && (
              <div className="mt-3 px-4 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 shadow-sm">
                <span>🏆</span> Vencedor da Série: {t1WonSeries ? t1Name : t2Name}
              </div>
            )}
            {isLive && (
              <div className="mt-3 px-4 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 animate-pulse">
                <span>⚔️</span> Confronto em andamento
              </div>
            )}
          </div>

          {/* Team 2 */}
          <div className="flex-1 flex flex-col md:flex-row-reverse items-center md:justify-end gap-4 w-full text-center md:text-left">
            <div>
              <h2 className={`text-2xl md:text-4xl font-gaming font-bold truncate ${t2WonSeries ? 'text-emerald-400 drop-shadow-[0_0_15px_rgba(52,211,153,0.3)]' : 'text-slate-100'}`}>
                {t2Name}
              </h2>
              <span className="text-xs font-mono text-slate-400 uppercase tracking-widest">TAG: [{t2Tag}]</span>
            </div>
            {renderTeamBadge(t2Logo, t2Tag, t2Color, 'w-16 h-16 md:w-20 md:h-20 shadow-xl', 'text-2xl md:text-3xl', 'rounded-2xl')}
          </div>
        </div>

        {/* Map-by-map Summary Strip */}
        <div className="mt-8 pt-6 border-t border-slate-800/80">
          <div className="flex flex-wrap items-center justify-center gap-3">
            {match.maps && match.maps.length > 0 ? (
              match.maps.map(mp => {
                const mapWinner = mp.winningTeam === 'team1' ? t1Name : t2Name;
                const isT1Winner = mp.winningTeam === 'team1';

                return (
                  <div
                    key={mp.mapNumber}
                    onClick={() => setSelectedMapIndex(mp.mapNumber)}
                    className={`flex items-center gap-3 px-4 py-2 rounded-xl border transition-all cursor-pointer ${
                      selectedMapIndex === mp.mapNumber
                        ? 'bg-purple-600/20 border-purple-500 text-white shadow-lg'
                        : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <span className="text-[10px] text-slate-500 font-bold uppercase">MAPA {mp.mapNumber}</span>
                    <span className="font-bold text-sm text-purple-300 font-gaming uppercase tracking-wider">{mp.mapName}</span>
                    <div className="flex items-center gap-1 font-mono font-bold text-xs bg-slate-900 px-2 py-0.5 rounded border border-slate-800">
                      <span className={isT1Winner ? 'text-emerald-400' : 'text-rose-400'}>{mp.team1Score}</span>
                      <span className="text-slate-600">:</span>
                      <span className={!isT1Winner ? 'text-emerald-400' : 'text-rose-400'}>{mp.team2Score}</span>
                    </div>
                    <span className="text-[10px] font-bold text-emerald-400 hidden sm:inline">
                      ({mapWinner})
                    </span>
                  </div>
                );
              })
            ) : (
              <span className="text-xs text-slate-500 italic">Nenhum mapa alimentado ainda nesta partida.</span>
            )}

            {/* Placeholder for unplayed maps in MD3/MD5 if live */}
            {isLive && match.maps.length < totalMapsInFormat && match.team1Score < mapsNeededToWin && match.team2Score < mapsNeededToWin && (
              <div className="flex items-center gap-2 px-3 py-2 rounded-xl border border-dashed border-slate-700 text-slate-500 text-xs">
                <span>Mapa {match.maps.length + 1}: Aguardando resultado...</span>
                {isAdmin && onOpenFeedPrint && (
                  <button
                    onClick={() => onOpenFeedPrint(match.id, match.maps.length + 1)}
                    className="text-purple-400 hover:underline font-bold text-[10px] ml-1"
                  >
                    + Adicionar Print
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Map Switcher Tabs */}
      <div className="flex items-center gap-2 bg-slate-900 p-1.5 rounded-2xl border border-slate-800 overflow-x-auto">
        <button
          onClick={() => setSelectedMapIndex('all')}
          className={`px-5 py-2.5 rounded-xl font-bold text-xs transition-all whitespace-nowrap ${
            selectedMapIndex === 'all'
              ? 'bg-purple-600 text-white shadow-lg shadow-purple-600/20'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Série Completa (Estatísticas Gerais)
        </button>

        {match.maps.map(mp => (
          <button
            key={mp.mapNumber}
            onClick={() => setSelectedMapIndex(mp.mapNumber)}
            className={`px-5 py-2.5 rounded-xl font-bold text-xs transition-all whitespace-nowrap ${
              selectedMapIndex === mp.mapNumber
                ? 'bg-purple-600 text-white shadow-lg shadow-purple-600/20'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Mapa {mp.mapNumber}: {mp.mapName} ({mp.team1Score}x{mp.team2Score})
          </button>
        ))}
      </div>

      {/* MVP Highlight Card if Available */}
      {currentViewStats.mvpPlayer && (
        <div className="bg-gradient-to-r from-amber-500/10 via-slate-900 to-amber-500/10 border border-amber-500/30 rounded-3xl p-6 shadow-xl flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-3xl shadow-lg flex-shrink-0">
              👑
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-amber-400 font-black uppercase tracking-widest bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/30">
                  MVP DA {selectedMapIndex === 'all' ? 'SÉRIE' : `RODADA (MAPA ${selectedMapIndex})`}
                </span>
              </div>
              <h3 className="text-2xl font-gaming font-bold text-white mt-1">
                {currentViewStats.mvpPlayer.player.nick}
              </h3>
              <p className="text-xs text-slate-400">
                Liderou com o maior impacto de jogo e pontuação de abates.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-3 bg-slate-950/70 p-3 rounded-2xl border border-slate-800 text-center">
            <div className="px-2">
              <span className="text-[10px] text-slate-500 uppercase font-bold block">Kills</span>
              <span className="text-xl font-mono font-bold text-emerald-400">{currentViewStats.mvpPlayer.kills}</span>
            </div>
            <div className="px-2">
              <span className="text-[10px] text-slate-500 uppercase font-bold block">Deaths</span>
              <span className="text-xl font-mono font-bold text-rose-400">{currentViewStats.mvpPlayer.deaths}</span>
            </div>
            <div className="px-2">
              <span className="text-[10px] text-slate-500 uppercase font-bold block">K/D</span>
              <span className="text-xl font-mono font-bold text-amber-400">{currentViewStats.mvpPlayer.kd.toFixed(2)}</span>
            </div>
            <div className="px-2">
              <span className="text-[10px] text-slate-500 uppercase font-bold block">%HS</span>
              <span className="text-xl font-mono font-bold text-purple-400">{currentViewStats.mvpPlayer.avgHs}%</span>
            </div>
          </div>
        </div>
      )}

      {/* Comparative Team Stats Bars */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-6 shadow-xl space-y-4">
        <h4 className="text-sm font-bold text-slate-300 uppercase tracking-wider mb-2">
          Comparativo de Desempenho dos Times
        </h4>

        {/* Kills Bar */}
        <div>
          <div className="flex justify-between items-center text-xs font-bold mb-1 gap-2">
            <span className="text-blue-400 flex items-center gap-1.5 min-w-0">
              {renderTeamBadge(t1Logo, t1Tag, t1Color, 'w-4 h-4', 'text-[7px]', 'rounded')}
              <span className="truncate">{t1Name}: {currentViewStats.t1TotalKills} Kills</span>
            </span>
            <span className="text-slate-500 uppercase text-[10px] flex-shrink-0">Total de Abates</span>
            <span className="text-emerald-400 flex items-center gap-1.5 min-w-0 justify-end">
              <span className="truncate">{currentViewStats.t2TotalKills} Kills :{t2Name}</span>
              {renderTeamBadge(t2Logo, t2Tag, t2Color, 'w-4 h-4', 'text-[7px]', 'rounded')}
            </span>
          </div>
          <div className="w-full h-3 bg-slate-950 rounded-full overflow-hidden flex">
            <div
              className="h-full bg-blue-500 transition-all duration-500"
              style={{
                width: `${
                  currentViewStats.t1TotalKills + currentViewStats.t2TotalKills > 0
                    ? (currentViewStats.t1TotalKills / (currentViewStats.t1TotalKills + currentViewStats.t2TotalKills)) * 100
                    : 50
                }%`
              }}
            ></div>
            <div
              className="h-full bg-emerald-500 transition-all duration-500"
              style={{
                width: `${
                  currentViewStats.t1TotalKills + currentViewStats.t2TotalKills > 0
                    ? (currentViewStats.t2TotalKills / (currentViewStats.t1TotalKills + currentViewStats.t2TotalKills)) * 100
                    : 50
                }%`
              }}
            ></div>
          </div>
        </div>

        {/* Damage Bar */}
        <div>
          <div className="flex justify-between items-center text-xs font-bold mb-1 gap-2">
            <span className="text-blue-400 flex items-center gap-1.5 min-w-0">
              {renderTeamBadge(t1Logo, t1Tag, t1Color, 'w-4 h-4', 'text-[7px]', 'rounded')}
              <span className="truncate">{t1Name}: {currentViewStats.t1TotalDamage.toLocaleString('pt-BR')} Dano</span>
            </span>
            <span className="text-slate-500 uppercase text-[10px] flex-shrink-0">Dano Total Causado</span>
            <span className="text-emerald-400 flex items-center gap-1.5 min-w-0 justify-end">
              <span className="truncate">{currentViewStats.t2TotalDamage.toLocaleString('pt-BR')} Dano :{t2Name}</span>
              {renderTeamBadge(t2Logo, t2Tag, t2Color, 'w-4 h-4', 'text-[7px]', 'rounded')}
            </span>
          </div>
          <div className="w-full h-3 bg-slate-950 rounded-full overflow-hidden flex">
            <div
              className="h-full bg-blue-500/80 transition-all duration-500"
              style={{
                width: `${
                  currentViewStats.t1TotalDamage + currentViewStats.t2TotalDamage > 0
                    ? (currentViewStats.t1TotalDamage / (currentViewStats.t1TotalDamage + currentViewStats.t2TotalDamage)) * 100
                    : 50
                }%`
              }}
            ></div>
            <div
              className="h-full bg-emerald-500/80 transition-all duration-500"
              style={{
                width: `${
                  currentViewStats.t1TotalDamage + currentViewStats.t2TotalDamage > 0
                    ? (currentViewStats.t2TotalDamage / (currentViewStats.t1TotalDamage + currentViewStats.t2TotalDamage)) * 100
                    : 50
                }%`
              }}
            ></div>
          </div>
        </div>
      </div>

      {/* TEAM 1 DETAILED SCOREBOARD */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-3xl overflow-hidden shadow-2xl">
        <div className="p-5 border-b border-slate-800 bg-slate-950/60 flex items-center justify-between">
          <div className="flex items-center gap-3">
            {renderTeamBadge(t1Logo, t1Tag, t1Color, 'w-9 h-9', 'text-[10px]', 'rounded-xl')}
            <h3 className="text-lg font-gaming font-bold text-white tracking-wide">
              {t1Name} <span className="text-xs text-slate-500 font-mono">[{t1Tag}]</span>
            </h3>
          </div>
          <span className="text-xs text-slate-400 font-bold">
            Total Kills: <strong className="text-emerald-400">{currentViewStats.t1TotalKills}</strong>
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-400 bg-slate-950/40">
                <th className="p-3.5 pl-6">Jogador</th>
                <th className="p-3.5 text-center w-16 text-emerald-400">K</th>
                <th className="p-3.5 text-center w-16 text-rose-400">D</th>
                <th className="p-3.5 text-center w-16 text-sky-400">A</th>
                <th className="p-3.5 text-center w-16">+/-</th>
                <th className="p-3.5 text-center w-20">Dano</th>
                <th className="p-3.5 text-center w-16 text-purple-400">%HS</th>
                <th className="p-3.5 text-center w-20">ADR</th>
                <th className="p-3.5 text-center w-20 pr-6 text-emerald-400 font-black">K/D</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 text-sm">
              {currentViewStats.t1List.length === 0 ? (
                <tr>
                  <td colSpan={9} className="p-6 text-center text-slate-500">
                    Nenhuma estatística registrada para este time na seleção atual.
                  </td>
                </tr>
              ) : (
                currentViewStats.t1List.map((item, idx) => {
                  const isTopFragger = idx === 0;
                  return (
                    <tr 
                      key={item.player.nick} 
                      onClick={() => onSelectPlayer?.(item.player.id)}
                      className={`transition-colors ${
                        onSelectPlayer ? 'hover:bg-purple-950/30 cursor-pointer group' : 'hover:bg-slate-800/30'
                      }`}
                    >
                      <td className="p-3.5 pl-6 font-bold text-white flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full overflow-hidden bg-slate-800 border border-slate-700 flex-shrink-0 group-hover:border-purple-400">
                          {item.player.avatarUrl ? (
                            <img src={item.player.avatarUrl} alt={item.player.nick} className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-xs font-bold text-purple-400">
                              {item.player.nick.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                        </div>
                        <span className="flex items-center gap-1.5 group-hover:text-purple-300 transition-colors">
                          {item.player.nick}
                          {isTopFragger && (
                            <span className="text-amber-400 text-xs" title="Top Fragger do Time">★</span>
                          )}
                        </span>
                        {onSelectPlayer && (
                          <span className="text-[10px] text-purple-400 opacity-0 group-hover:opacity-100 transition-opacity">
                            ↗
                          </span>
                        )}
                      </td>
                      <td className="p-3.5 text-center font-mono text-emerald-400 font-bold">{item.kills}</td>
                      <td className="p-3.5 text-center font-mono text-rose-400">{item.deaths}</td>
                      <td className="p-3.5 text-center font-mono text-sky-400">{item.assists}</td>
                      <td className={`p-3.5 text-center font-mono font-bold ${item.diff > 0 ? 'text-emerald-400' : item.diff < 0 ? 'text-rose-400' : 'text-slate-400'}`}>
                        {item.diff > 0 ? `+${item.diff}` : item.diff}
                      </td>
                      <td className="p-3.5 text-center font-mono text-slate-300">{item.damage}</td>
                      <td className="p-3.5 text-center font-mono text-purple-400">{item.avgHs}%</td>
                      <td className="p-3.5 text-center font-mono text-amber-400">{item.adr}</td>
                      <td className="p-3.5 text-center font-mono font-bold text-emerald-400 pr-6">
                        {item.kd.toFixed(2)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* VS DIVIDER */}
      <div className="flex justify-center -my-3 relative z-10">
        <div className="bg-slate-900 border border-slate-800 text-slate-400 text-xs font-black px-6 py-2 rounded-full uppercase tracking-widest shadow-xl">
          VS
        </div>
      </div>

      {/* TEAM 2 DETAILED SCOREBOARD */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-3xl overflow-hidden shadow-2xl">
        <div className="p-5 border-b border-slate-800 bg-slate-950/60 flex items-center justify-between">
          <div className="flex items-center gap-3">
            {renderTeamBadge(t2Logo, t2Tag, t2Color, 'w-9 h-9', 'text-[10px]', 'rounded-xl')}
            <h3 className="text-lg font-gaming font-bold text-white tracking-wide">
              {t2Name} <span className="text-xs text-slate-500 font-mono">[{t2Tag}]</span>
            </h3>
          </div>
          <span className="text-xs text-slate-400 font-bold">
            Total Kills: <strong className="text-emerald-400">{currentViewStats.t2TotalKills}</strong>
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-400 bg-slate-950/40">
                <th className="p-3.5 pl-6">Jogador</th>
                <th className="p-3.5 text-center w-16 text-emerald-400">K</th>
                <th className="p-3.5 text-center w-16 text-rose-400">D</th>
                <th className="p-3.5 text-center w-16 text-sky-400">A</th>
                <th className="p-3.5 text-center w-16">+/-</th>
                <th className="p-3.5 text-center w-20">Dano</th>
                <th className="p-3.5 text-center w-16 text-purple-400">%HS</th>
                <th className="p-3.5 text-center w-20">ADR</th>
                <th className="p-3.5 text-center w-20 pr-6 text-emerald-400 font-black">K/D</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 text-sm">
              {currentViewStats.t2List.length === 0 ? (
                <tr>
                  <td colSpan={9} className="p-6 text-center text-slate-500">
                    Nenhuma estatística registrada para este time na seleção atual.
                  </td>
                </tr>
              ) : (
                currentViewStats.t2List.map((item, idx) => {
                  const isTopFragger = idx === 0;
                  return (
                    <tr 
                      key={item.player.nick} 
                      onClick={() => onSelectPlayer?.(item.player.id)}
                      className={`transition-colors ${
                        onSelectPlayer ? 'hover:bg-purple-950/30 cursor-pointer group' : 'hover:bg-slate-800/30'
                      }`}
                    >
                      <td className="p-3.5 pl-6 font-bold text-white flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full overflow-hidden bg-slate-800 border border-slate-700 flex-shrink-0 group-hover:border-purple-400">
                          {item.player.avatarUrl ? (
                            <img src={item.player.avatarUrl} alt={item.player.nick} className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-xs font-bold text-purple-400">
                              {item.player.nick.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                        </div>
                        <span className="flex items-center gap-1.5 group-hover:text-purple-300 transition-colors">
                          {item.player.nick}
                          {isTopFragger && (
                            <span className="text-amber-400 text-xs" title="Top Fragger do Time">★</span>
                          )}
                        </span>
                        {onSelectPlayer && (
                          <span className="text-[10px] text-purple-400 opacity-0 group-hover:opacity-100 transition-opacity">
                            ↗
                          </span>
                        )}
                      </td>
                      <td className="p-3.5 text-center font-mono text-emerald-400 font-bold">{item.kills}</td>
                      <td className="p-3.5 text-center font-mono text-rose-400">{item.deaths}</td>
                      <td className="p-3.5 text-center font-mono text-sky-400">{item.assists}</td>
                      <td className={`p-3.5 text-center font-mono font-bold ${item.diff > 0 ? 'text-emerald-400' : item.diff < 0 ? 'text-rose-400' : 'text-slate-400'}`}>
                        {item.diff > 0 ? `+${item.diff}` : item.diff}
                      </td>
                      <td className="p-3.5 text-center font-mono text-slate-300">{item.damage}</td>
                      <td className="p-3.5 text-center font-mono text-purple-400">{item.avgHs}%</td>
                      <td className="p-3.5 text-center font-mono text-amber-400">{item.adr}</td>
                      <td className="p-3.5 text-center font-mono font-bold text-emerald-400 pr-6">
                        {item.kd.toFixed(2)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default MatchDetailPage;
