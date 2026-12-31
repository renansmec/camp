import React, { useState } from 'react';
import { Championship, ChampionshipTeam, ChampionshipMatch } from '../types';

interface ChampionshipsHubProps {
  championships: Championship[];
  teams: ChampionshipTeam[];
  matches: ChampionshipMatch[];
  onSelectChampionship: (id: string) => void;
  onOpenAdmin: () => void;
}

export const ChampionshipsHub: React.FC<ChampionshipsHubProps> = ({
  championships,
  teams,
  matches,
  onSelectChampionship,
  onOpenAdmin
}) => {
  const [filter, setFilter] = useState<'all' | 'ongoing' | 'finished' | 'upcoming'>('all');
  const [searchTerm, setSearchTerm] = useState('');

  const filteredChampionships = championships.filter(c => {
    if (filter !== 'all' && c.status !== filter) return false;
    if (searchTerm && !c.name.toLowerCase().includes(searchTerm.toLowerCase())) return false;
    return true;
  });

  const totalMatchesCount = matches.length;
  const activeTournamentsCount = championships.filter(c => c.status === 'ongoing').length;
  const totalTeamsCount = teams.length;

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      {/* Top Banner / Hero */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-slate-900 via-purple-950/40 to-slate-900 border border-purple-500/20 p-8 shadow-2xl">
        <div className="absolute top-0 right-0 w-96 h-96 bg-purple-600/10 rounded-full blur-3xl pointer-events-none"></div>
        <div className="absolute bottom-0 left-0 w-80 h-80 bg-blue-600/10 rounded-full blur-3xl pointer-events-none"></div>

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-500/10 border border-purple-500/30 text-purple-400 text-xs font-bold uppercase tracking-widest mb-3">
              <span className="w-2 h-2 rounded-full bg-purple-500 animate-pulse"></span>
              Circuito Competitivo X5
            </div>
            <h2 className="text-3xl md:text-5xl font-gaming font-bold text-white tracking-tight">
              Tabela de Campeonatos
            </h2>
            <p className="text-slate-400 text-sm md:text-base mt-2 max-w-xl">
              Acompanhe as disputas, confrontos MD1, MD3 e MD5, classificação dos times e estatísticas completas de cada partida.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 md:gap-4 bg-slate-950/70 border border-slate-800 p-4 rounded-2xl shadow-inner">
            <div className="text-center px-2">
              <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block">Ativos</span>
              <span className="text-2xl md:text-3xl font-gaming font-bold text-emerald-400">{activeTournamentsCount}</span>
            </div>
            <div className="text-center px-2 border-x border-slate-800">
              <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block">Times</span>
              <span className="text-2xl md:text-3xl font-gaming font-bold text-blue-400">{totalTeamsCount}</span>
            </div>
            <div className="text-center px-2">
              <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block">Partidas</span>
              <span className="text-2xl md:text-3xl font-gaming font-bold text-purple-400">{totalMatchesCount}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-1 bg-slate-900/90 p-1.5 rounded-xl border border-slate-800 w-full sm:w-auto overflow-x-auto">
          <button
            onClick={() => setFilter('all')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${filter === 'all' ? 'bg-purple-600 text-white shadow-md' : 'text-slate-400 hover:text-slate-200'}`}
          >
            Todos ({championships.length})
          </button>
          <button
            onClick={() => setFilter('ongoing')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${filter === 'ongoing' ? 'bg-emerald-600 text-white shadow-md' : 'text-slate-400 hover:text-slate-200'}`}
          >
            Em Andamento ({championships.filter(c => c.status === 'ongoing').length})
          </button>
          <button
            onClick={() => setFilter('finished')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${filter === 'finished' ? 'bg-slate-700 text-white shadow-md' : 'text-slate-400 hover:text-slate-200'}`}
          >
            Finalizados ({championships.filter(c => c.status === 'finished').length})
          </button>
          <button
            onClick={() => setFilter('upcoming')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${filter === 'upcoming' ? 'bg-amber-600 text-white shadow-md' : 'text-slate-400 hover:text-slate-200'}`}
          >
            Em Breve ({championships.filter(c => c.status === 'upcoming').length})
          </button>
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-72">
            <svg className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path>
            </svg>
            <input
              type="text"
              placeholder="Buscar campeonato..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-10 pr-4 py-2 text-xs text-slate-200 placeholder:text-slate-500 outline-none focus:border-purple-500 transition-colors"
            />
          </div>

          <button
            onClick={onOpenAdmin}
            className="hidden md:flex items-center gap-2 bg-slate-800 hover:bg-slate-700 text-slate-200 px-4 py-2 rounded-xl text-xs font-bold transition-colors border border-slate-700 whitespace-nowrap"
          >
            <svg className="w-4 h-4 text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6"></path>
            </svg>
            Novo Campeonato
          </button>
        </div>
      </div>

      {/* Championships Table / Grid Display */}
      {filteredChampionships.length === 0 ? (
        <div className="bg-slate-900/50 border border-slate-800 rounded-3xl p-12 text-center">
          <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-purple-500/10 flex items-center justify-center text-purple-400">
            <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 002-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"></path>
            </svg>
          </div>
          <h3 className="text-xl font-bold text-slate-200">Nenhum campeonato encontrado</h3>
          <p className="text-slate-400 text-sm max-w-md mx-auto mt-2 mb-6">
            Não há nenhum campeonato correspondente aos filtros selecionados. Crie ou gerencie campeonatos no painel de administração.
          </p>
          <button
            onClick={onOpenAdmin}
            className="bg-purple-600 hover:bg-purple-500 text-white px-6 py-2.5 rounded-xl font-bold text-xs shadow-lg shadow-purple-600/20"
          >
            Acessar Painel Admin
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredChampionships.map((champ) => {
            const champTeams = teams.filter(t => t.championshipId === champ.id);
            const champMatches = matches.filter(m => m.championshipId === champ.id);
            const finishedMatches = champMatches.filter(m => m.status === 'finished');
            const liveMatches = champMatches.filter(m => m.status === 'live');
            const winnerTeam = teams.find(t => t.id === champ.winnerTeamId);

            return (
              <div
                key={champ.id}
                onClick={() => onSelectChampionship(champ.id)}
                className="group bg-slate-900/80 hover:bg-slate-850 border border-slate-800 hover:border-purple-500/50 rounded-2xl p-6 transition-all duration-300 shadow-xl hover:shadow-2xl hover:shadow-purple-500/10 cursor-pointer flex flex-col justify-between relative overflow-hidden"
              >
                {/* Top highlight bar */}
                <div
                  className={`absolute top-0 left-0 w-full h-1 ${
                    champ.status === 'ongoing'
                      ? 'bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-600'
                      : champ.status === 'finished'
                      ? 'bg-gradient-to-r from-purple-500 via-indigo-500 to-purple-600'
                      : 'bg-gradient-to-r from-amber-500 via-orange-400 to-amber-600'
                  }`}
                ></div>

                <div>
                  {/* Status & Format tags */}
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <span
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                        champ.status === 'ongoing'
                          ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                          : champ.status === 'finished'
                          ? 'bg-slate-800 text-slate-300 border border-slate-700'
                          : 'bg-amber-500/10 text-amber-400 border border-amber-500/30'
                      }`}
                    >
                      {champ.status === 'ongoing' && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>}
                      {champ.status === 'ongoing' ? 'Em Andamento' : champ.status === 'finished' ? 'Finalizado' : 'Em Breve'}
                    </span>

                    <span className="px-2.5 py-0.5 rounded-md bg-purple-950/60 border border-purple-500/30 text-purple-300 text-[10px] font-mono font-bold uppercase">
                      {champ.defaultFormat || 'MD3'}
                    </span>
                  </div>

                  <h3 className="text-xl font-gaming font-bold text-white group-hover:text-purple-300 transition-colors line-clamp-1 mb-2">
                    {champ.name}
                  </h3>

                  <p className="text-xs text-slate-400 line-clamp-2 mb-6">
                    {champ.description || 'Campeonato oficial da comunidade X5 dos Amigos.'}
                  </p>

                  {/* Winner banner if finished */}
                  {champ.status === 'finished' && winnerTeam && (() => {
                    const winnerLogo = winnerTeam.logoUrl || teams.find(
                      t => (t.tag || '').trim().toUpperCase() === (winnerTeam.tag || '').trim().toUpperCase() && Boolean(t.logoUrl)
                    )?.logoUrl;
                    return (
                      <div className="mb-5 bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-transparent border border-amber-500/20 p-3 rounded-xl flex items-center gap-3">
                        {winnerLogo ? (
                          <div className="w-8 h-8 rounded-lg bg-slate-950 border border-amber-500/30 overflow-hidden flex-shrink-0">
                            <img src={winnerLogo} alt={winnerTeam.name} className="w-full h-full object-cover" />
                          </div>
                        ) : (
                          <div className="w-8 h-8 rounded-lg bg-amber-500/20 flex items-center justify-center text-amber-400 flex-shrink-0 text-sm">
                            🏆
                          </div>
                        )}
                        <div className="overflow-hidden">
                          <span className="text-[9px] text-amber-400/80 font-bold uppercase tracking-wider block">Campeão</span>
                          <span className="text-sm font-bold text-slate-100 truncate block">{winnerTeam.name}</span>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Live match indicator */}
                  {liveMatches.length > 0 && (
                    <div className="mb-4 bg-emerald-950/30 border border-emerald-500/30 p-2.5 rounded-xl flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
                        <span className="text-emerald-300 font-bold">Confronto AO VIVO</span>
                      </div>
                      <span className="text-[10px] text-emerald-400 font-bold uppercase">Acompanhar</span>
                    </div>
                  )}
                </div>

                <div>
                  {/* Stats Footer */}
                  <div className="grid grid-cols-2 gap-2 py-3 border-t border-slate-800 text-xs text-slate-400 mb-4">
                    <div className="flex items-center gap-2">
                      <svg className="w-4 h-4 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z"></path>
                      </svg>
                      <span><strong className="text-slate-200">{champTeams.length}</strong> times inscritos</span>
                    </div>
                    <div className="flex items-center gap-2 justify-end">
                      <svg className="w-4 h-4 text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"></path>
                      </svg>
                      <span><strong className="text-slate-200">{finishedMatches.length}</strong>/{champMatches.length} partidas</span>
                    </div>
                  </div>

                  {/* CTA button */}
                  <div className="flex items-center justify-between text-xs font-bold text-purple-400 group-hover:text-purple-300 pt-2 border-t border-slate-800/60">
                    <span>Acessar Campeonato</span>
                    <span className="transform group-hover:translate-x-1 transition-transform">→</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default ChampionshipsHub;
