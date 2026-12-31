import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  Player, 
  Championship, 
  ChampionshipTeam, 
  ChampionshipMatch, 
  MatchMapGame, 
  PlayerStats, 
  ViewType, 
  ExtractedMatchData, 
  MatchFormat, 
  ChampionshipStatus,
  PlayerTransfer
} from '../types';
import { db, SYSTEM_DATABASE_SCHEMA_SQL } from '../services/databaseService';
import { extractMatchDataFromImage } from '../services/geminiService';
import { getPlayerAvatar } from '../utils';

interface AdminPanelProps {
  players: Player[];
  championships: Championship[];
  teams: ChampionshipTeam[];
  matches: ChampionshipMatch[];
  stats: PlayerStats[];
  selectedChampionshipId: string;
  setSelectedChampionshipId: (id: string) => void;
  onAddPlayer: (nick: string, steamUrl?: string, avatarUrl?: string) => void;
  onEditPlayer: (id: string, newNick: string, steamUrl?: string, avatarUrl?: string) => void;
  onDeletePlayer: (id: string) => void;
  onAddChampionship: (champ: Omit<Championship, 'id'>) => void;
  onEditChampionship: (id: string, champ: Partial<Championship>) => void;
  onDeleteChampionship: (id: string) => void;
  onAddTeam: (team: Omit<ChampionshipTeam, 'id'>) => void;
  onEditTeam?: (id: string, updatedData: Partial<ChampionshipTeam>) => void;
  onDeleteTeam: (id: string) => void;
  onAddPlayerToTeam: (teamId: string, playerId: string) => void;
  onRemovePlayerFromTeam: (teamId: string, playerId: string) => void;
  transfers?: PlayerTransfer[];
  onTransferPlayer?: (playerId: string, fromTeamId: string | null, toTeamId: string | null, reason?: string, date?: string) => void;
  onDeleteTransfer?: (transferId: string) => void;
  onAddMatch: (match: ChampionshipMatch) => void;
  onAddMatches?: (matches: ChampionshipMatch[]) => void | Promise<void>;
  onClearMatches?: (championshipId: string, onlyUnfinished?: boolean) => void | Promise<void>;
  onUpdateMatchMap: (matchId: string, mapGame: MatchMapGame) => void;
  onDeleteMatch: (id: string) => void;
  onUpdateStats: (entry: Omit<PlayerStats, 'id'>) => void;
  onOverwriteStats: (entry: Omit<PlayerStats, 'id'>) => void;
  onResetData: () => void;
  onSetView: (view: ViewType) => void;
  onPublish: () => void;
  initialFeedMatchId?: string;
  initialFeedMapNumber?: number;
}

type AdminTab = 'championships' | 'teams' | 'matches' | 'feed_print' | 'players' | 'cloud';

export const AdminPanel: React.FC<AdminPanelProps> = ({
  players,
  championships,
  teams,
  matches,
  stats,
  transfers = [],
  selectedChampionshipId,
  setSelectedChampionshipId,
  onAddPlayer,
  onEditPlayer,
  onDeletePlayer,
  onAddChampionship,
  onEditChampionship,
  onDeleteChampionship,
  onAddTeam,
  onEditTeam,
  onDeleteTeam,
  onAddPlayerToTeam,
  onRemovePlayerFromTeam,
  onTransferPlayer,
  onDeleteTransfer,
  onAddMatch,
  onAddMatches,
  onClearMatches,
  onUpdateMatchMap,
  onDeleteMatch,
  onUpdateStats,
  onOverwriteStats,
  onResetData,
  onSetView,
  onPublish,
  initialFeedMatchId,
  initialFeedMapNumber
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>(initialFeedMatchId ? 'feed_print' : 'championships');

  // --- Estado: Modal de Transferência de Jogadores ---
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [transferPlayerId, setTransferPlayerId] = useState('');
  const [transferFromTeamId, setTransferFromTeamId] = useState<string>('');
  const [transferToTeamId, setTransferToTeamId] = useState<string>('');
  const [transferDate, setTransferDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [transferReason, setTransferReason] = useState('');
  const [transferSuccessMsg, setTransferSuccessMsg] = useState('');

  // --- Estado: Novo Campeonato ---
  const [newChampName, setNewChampName] = useState('');
  const [newChampDesc, setNewChampDesc] = useState('');
  const [newChampFormat, setNewChampFormat] = useState<MatchFormat>('MD3');
  const [newChampStatus, setNewChampStatus] = useState<ChampionshipStatus>('ongoing');

  // --- Estado: Times & Elencos (Globais e por Campeonato) ---
  const [newTeamName, setNewTeamName] = useState('');
  const [newTeamTag, setNewTeamTag] = useState('');
  const [newTeamColor, setNewTeamColor] = useState('#3b82f6');
  const [newTeamLogoUrl, setNewTeamLogoUrl] = useState('');
  const [newTeamCoach, setNewTeamCoach] = useState('');
  const [newTeamIsGlobal, setNewTeamIsGlobal] = useState<boolean>(!selectedChampionshipId);
  const [newTeamChampId, setNewTeamChampId] = useState<string>(selectedChampionshipId || '');
  const [editingTeamId, setEditingTeamId] = useState<string | null>(null);
  const [teamFilterScope, setTeamFilterScope] = useState<'all' | 'champ' | 'global'>('all');
  const [teamSearchTerm, setTeamSearchTerm] = useState('');
  const [selectedTeamForRoster, setSelectedTeamForRoster] = useState<string>('');
  const [playerToAddId, setPlayerToAddId] = useState<string>('');

  // --- Estado: Nova Partida / Confronto Manual ---
  const [matchTeam1Id, setMatchTeam1Id] = useState('');
  const [matchTeam2Id, setMatchTeam2Id] = useState('');
  const [matchStage, setMatchStage] = useState('Fase de Grupos');
  const [matchFormat, setMatchFormat] = useState<MatchFormat>('MD3');

  // --- Estado: Geração Automática de Confrontos ---
  const [autoGenType, setAutoGenType] = useState<'round_robin' | 'playoffs' | 'random_draw'>('round_robin');
  const [autoGenFormat, setAutoGenFormat] = useState<MatchFormat>('MD1');
  const [autoGenIncludeReturn, setAutoGenIncludeReturn] = useState<boolean>(false);
  const [autoGenReplaceUnfinished, setAutoGenReplaceUnfinished] = useState<boolean>(true);
  const [autoGenStagePrefix, setAutoGenStagePrefix] = useState<string>('Fase de Grupos');
  const [isGeneratingMatches, setIsGeneratingMatches] = useState<boolean>(false);
  const [autoGenSuccessMessage, setAutoGenSuccessMessage] = useState<string | null>(null);
  const [autoGenShuffleSeed, setAutoGenShuffleSeed] = useState<number>(0);
  const [showManualMatchForm, setShowManualMatchForm] = useState<boolean>(false);
  const [matchStageFilter, setMatchStageFilter] = useState<string>('all');
  const [matchSearchQuery, setMatchSearchQuery] = useState<string>('');

  // --- Estado: Alimentar com Imagem (IA) ---
  const [feedMatchId, setFeedMatchId] = useState<string>(initialFeedMatchId || '');
  const [feedMapNumber, setFeedMapNumber] = useState<number>(initialFeedMapNumber || 1);
  const [isExtracting, setIsExtracting] = useState(false);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [extractedData, setExtractedData] = useState<ExtractedMatchData | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [feedSuccess, setFeedSuccess] = useState(false);

  // --- Estado: Jogador Global ---
  const [newPlayerNick, setNewPlayerNick] = useState('');
  const [newPlayerSteamUrl, setNewPlayerSteamUrl] = useState('');
  const [newPlayerAvatarUrl, setNewPlayerAvatarUrl] = useState('');
  const [editingPlayerId, setEditingPlayerId] = useState<string | null>(null);
  const [isPlayerSaving, setIsPlayerSaving] = useState(false);

  // --- Estado: Nuvem / Configuração & Tabelas SQL ---
  const [manualUrl, setManualUrl] = useState('');
  const [manualKey, setManualKey] = useState('');
  const [isConnected, setIsConnected] = useState(db.isCloudEnabled());
  const [tableHealthStatus, setTableHealthStatus] = useState<Record<string, { exists: boolean; count?: number; error?: string }> | null>(null);
  const [isCheckingTables, setIsCheckingTables] = useState(false);
  const [isSeedingTables, setIsSeedingTables] = useState(false);
  const [copiedSqlSuccess, setCopiedSqlSuccess] = useState(false);
  const [cloudActionMessage, setCloudActionMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [showSqlCode, setShowSqlCode] = useState(false);
  const [isSyncingCloud, setIsSyncingCloud] = useState(false);
  const [syncSuccessRecently, setSyncSuccessRecently] = useState(false);
  const [syncToast, setSyncToast] = useState<{ type: 'success' | 'error'; title: string; message: string } | null>(null);

  // --- Estado: Modal de Confirmação de Exclusão ---
  const [deleteConfirm, setDeleteConfirm] = useState<{ 
    type: 'championship' | 'team' | 'match' | 'player' | 'reset'; 
    id?: string; 
    name: string; 
  } | null>(null);

  const executeConfirmedDelete = () => {
    if (!deleteConfirm) return;
    if (deleteConfirm.type === 'championship' && deleteConfirm.id) {
      onDeleteChampionship(deleteConfirm.id);
    } else if (deleteConfirm.type === 'team' && deleteConfirm.id) {
      onDeleteTeam(deleteConfirm.id);
    } else if (deleteConfirm.type === 'match' && deleteConfirm.id) {
      onDeleteMatch(deleteConfirm.id);
    } else if (deleteConfirm.type === 'player' && deleteConfirm.id) {
      onDeletePlayer(deleteConfirm.id);
    } else if (deleteConfirm.type === 'reset') {
      onResetData();
    }
    setDeleteConfirm(null);
  };

  useEffect(() => {
    setManualUrl(localStorage.getItem('supabase_url') || '');
    setManualKey(localStorage.getItem('supabase_anon_key') || '');
    setIsConnected(db.isCloudEnabled());
  }, []);

  useEffect(() => {
    if (initialFeedMatchId) {
      setFeedMatchId(initialFeedMatchId);
      setActiveTab('feed_print');
      if (initialFeedMapNumber) setFeedMapNumber(initialFeedMapNumber);
    }
  }, [initialFeedMatchId, initialFeedMapNumber]);

  // Times do campeonato selecionado
  const currentChampTeams = teams.filter(t => t.championshipId === selectedChampionshipId);
  const currentChampMatches = matches.filter(m => m.championshipId === selectedChampionshipId);
  const currentChamp = championships.find(c => c.id === selectedChampionshipId);

  // Sincroniza formato padrão de partida com o campeonato selecionado
  useEffect(() => {
    if (currentChamp) {
      setAutoGenFormat(currentChamp.defaultFormat || 'MD1');
      setMatchFormat(currentChamp.defaultFormat || 'MD3');
    }
  }, [currentChamp?.id, currentChamp?.defaultFormat]);

  // IDs de todos os jogadores já vinculados a qualquer time deste campeonato selecionado
  const assignedPlayerIdsInCurrentChamp = useMemo(() => {
    return new Set(currentChampTeams.flatMap(t => t.playerIds || []));
  }, [currentChampTeams]);

  // Criação de Campeonato
  const handleCreateChampionship = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChampName.trim()) return;

    onAddChampionship({
      name: newChampName.trim(),
      description: newChampDesc.trim(),
      defaultFormat: newChampFormat,
      status: newChampStatus,
      startDate: new Date().toISOString().split('T')[0]
    });

    setNewChampName('');
    setNewChampDesc('');
    alert('Campeonato criado com sucesso! Agora cadastre os times participantes.');
  };

  // Times Globais: cadastrados no sistema (com isGlobal ou sem vínculo restrito)
  const globalTeams = useMemo(() => {
    return teams.filter(t => !t.championshipId || t.isGlobal);
  }, [teams]);

  // Times para exibição de acordo com o filtro selecionado
  const displayedTeams = useMemo(() => {
    let list = teams;
    if (teamFilterScope === 'champ') {
      list = selectedChampionshipId ? teams.filter(t => t.championshipId === selectedChampionshipId) : [];
    } else if (teamFilterScope === 'global') {
      list = globalTeams;
    }

    if (teamSearchTerm.trim()) {
      const q = teamSearchTerm.toLowerCase().trim();
      list = list.filter(t => 
        t.name.toLowerCase().includes(q) || 
        t.tag.toLowerCase().includes(q) ||
        (t.playerIds || []).some(pid => {
          const p = players.find(pl => pl.id === pid);
          return p?.nick.toLowerCase().includes(q);
        })
      );
    }

    return list;
  }, [teams, teamFilterScope, selectedChampionshipId, globalTeams, teamSearchTerm, players]);

  // Criação ou Edição de Time
  const handleCreateOrUpdateTeam = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTeamName.trim()) return;

    const tag = (newTeamTag.trim() || newTeamName.slice(0, 3)).toUpperCase();
    const effectiveChampId = newTeamIsGlobal ? undefined : (newTeamChampId || selectedChampionshipId || undefined);

    if (editingTeamId) {
      if (onEditTeam) {
        onEditTeam(editingTeamId, {
          name: newTeamName.trim(),
          tag,
          color: newTeamColor,
          logoUrl: newTeamLogoUrl.trim() || undefined,
          championshipId: effectiveChampId,
          isGlobal: newTeamIsGlobal,
          coach: newTeamCoach.trim() || undefined
        });
      }
      setEditingTeamId(null);
    } else {
      onAddTeam({
        name: newTeamName.trim(),
        tag,
        color: newTeamColor,
        logoUrl: newTeamLogoUrl.trim() || undefined,
        championshipId: effectiveChampId,
        isGlobal: newTeamIsGlobal,
        playerIds: [],
        coach: newTeamCoach.trim() || undefined
      });
    }

    setNewTeamName('');
    setNewTeamTag('');
    setNewTeamLogoUrl('');
    setNewTeamColor('#3b82f6');
    setNewTeamCoach('');
    setNewTeamIsGlobal(!selectedChampionshipId);
  };

  const startEditingTeam = (team: ChampionshipTeam) => {
    setEditingTeamId(team.id);
    setNewTeamName(team.name);
    setNewTeamTag(team.tag);
    setNewTeamColor(team.color || '#3b82f6');
    setNewTeamLogoUrl(team.logoUrl || '');
    setNewTeamCoach(team.coach || '');
    setNewTeamIsGlobal(!team.championshipId || Boolean(team.isGlobal));
    setNewTeamChampId(team.championshipId || selectedChampionshipId || '');
  };

  const cancelEditingTeam = () => {
    setEditingTeamId(null);
    setNewTeamName('');
    setNewTeamTag('');
    setNewTeamLogoUrl('');
    setNewTeamColor('#3b82f6');
    setNewTeamCoach('');
    setNewTeamIsGlobal(!selectedChampionshipId);
  };

  // Importar / Vincular Time Global ao Campeonato Atual
  const handleImportGlobalTeamToChamp = (globalTeam: ChampionshipTeam) => {
    if (!selectedChampionshipId) {
      alert('Selecione um campeonato primeiro.');
      return;
    }
    const alreadyExists = teams.some(
      t => t.championshipId === selectedChampionshipId && 
      (t.tag.toUpperCase() === globalTeam.tag.toUpperCase() || t.name.toLowerCase() === globalTeam.name.toLowerCase())
    );
    if (alreadyExists) {
      alert(`O time "${globalTeam.name}" [${globalTeam.tag}] já está participando deste campeonato.`);
      return;
    }

    // Copia os jogadores do time global que ainda não estão em outros times deste campeonato
    const availableRoster = (globalTeam.playerIds || []).filter(pid => !assignedPlayerIdsInCurrentChamp.has(pid));

    const importedIgl = globalTeam.iglPlayerId && availableRoster.includes(globalTeam.iglPlayerId)
      ? globalTeam.iglPlayerId
      : globalTeam.iglPlayerId === '' ? '' : undefined;

    onAddTeam({
      name: globalTeam.name,
      tag: globalTeam.tag,
      color: globalTeam.color || '#3b82f6',
      logoUrl: globalTeam.logoUrl,
      championshipId: selectedChampionshipId,
      playerIds: availableRoster,
      coach: globalTeam.coach,
      iglPlayerId: importedIgl,
      customTrophies: globalTeam.customTrophies
    });
  };

  // Adicionar Jogador ao Time (executa transferência caso o jogador já pertença a outro time)
  const handleAddPlayerRoster = (teamId: string, playerId: string) => {
    if (!teamId || !playerId) return;
    const targetTeam = teams.find(t => t.id === teamId);
    if (!targetTeam) return;

    onAddPlayerToTeam(teamId, playerId);
    setPlayerToAddId('');
  };

  // ----------------------------------------------------
  // GERAÇÃO AUTOMÁTICA DE CONFRONTOS
  // ----------------------------------------------------
  // Embaralhamento Fisher-Yates para sorteios aleatórios uniformes
  const shuffleArray = <T,>(items: T[]): T[] => {
    const arr = [...items];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  };

  // Constrói a lista de confrontos com ordem aleatória a cada chamada
  const buildAutoMatches = (
    teamsList: ChampionshipTeam[],
    type: 'round_robin' | 'playoffs' | 'random_draw',
    format: MatchFormat,
    includeReturn: boolean,
    stagePrefix: string,
    randomizeOrder: boolean
  ): { stage: string; team1: ChampionshipTeam; team2: ChampionshipTeam; format: MatchFormat }[] => {
    if (teamsList.length < 2) return [];
    const list = randomizeOrder ? shuffleArray(teamsList) : [...teamsList];

    if (type === 'round_robin') {
      const isOdd = list.length % 2 !== 0;
      const dummyId = '__bye__';
      const rotation: ChampionshipTeam[] = isOdd
        ? [...list, { id: dummyId, name: 'Folga', tag: 'BYE', championshipId: selectedChampionshipId, playerIds: [] }]
        : [...list];
      const n = rotation.length;
      const totalRounds = n - 1;
      const matchesPerRound = n / 2;

      const rounds: { team1: ChampionshipTeam; team2: ChampionshipTeam }[][] = [];

      for (let r = 0; r < totalRounds; r++) {
        const roundMatches: { team1: ChampionshipTeam; team2: ChampionshipTeam }[] = [];
        for (let i = 0; i < matchesPerRound; i++) {
          const home = rotation[i];
          const away = rotation[n - 1 - i];
          if (home.id !== dummyId && away.id !== dummyId) {
            const shouldSwap = randomizeOrder ? Math.random() < 0.5 : (r % 2 === 1 && i === 0);
            roundMatches.push({
              team1: shouldSwap ? away : home,
              team2: shouldSwap ? home : away
            });
          }
        }
        rounds.push(randomizeOrder ? shuffleArray(roundMatches) : roundMatches);
        // Giro de round-robin mantendo o primeiro elemento fixo
        const last = rotation.pop()!;
        rotation.splice(1, 0, last);
      }

      const orderedRounds = randomizeOrder ? shuffleArray(rounds) : rounds;
      const generated: { stage: string; team1: ChampionshipTeam; team2: ChampionshipTeam; format: MatchFormat }[] = [];

      orderedRounds.forEach((roundMatches, rIdx) => {
        const stageName = `${stagePrefix.trim() || 'Fase de Grupos'} - Rodada ${rIdx + 1}`;
        roundMatches.forEach(pair => {
          generated.push({
            stage: stageName,
            team1: pair.team1,
            team2: pair.team2,
            format
          });
        });
      });

      if (includeReturn) {
        const returnRounds = randomizeOrder ? shuffleArray(orderedRounds) : orderedRounds;
        returnRounds.forEach((roundMatches, rIdx) => {
          const stageName = `${stagePrefix.trim() || 'Fase de Grupos'} - Returno R${totalRounds + rIdx + 1}`;
          const pairs = randomizeOrder ? shuffleArray(roundMatches) : roundMatches;
          pairs.forEach(pair => {
            generated.push({
              stage: stageName,
              team1: pair.team2,
              team2: pair.team1,
              format
            });
          });
        });
      }

      return generated;
    }

    if (type === 'playoffs') {
      const generated: { stage: string; team1: ChampionshipTeam; team2: ChampionshipTeam; format: MatchFormat }[] = [];

      if (list.length === 2) {
        generated.push({
          stage: 'Grande Final',
          team1: list[0],
          team2: list[1],
          format
        });
      } else if (list.length === 3) {
        generated.push({
          stage: 'Playoffs - Semifinal',
          team1: list[1],
          team2: list[2],
          format
        });
        generated.push({
          stage: 'Playoffs - Grande Final',
          team1: list[0],
          team2: list[1],
          format
        });
      } else if (list.length <= 4) {
        generated.push({
          stage: 'Playoffs - Semifinal 1',
          team1: list[0],
          team2: list[list.length - 1],
          format
        });
        generated.push({
          stage: 'Playoffs - Semifinal 2',
          team1: list[1],
          team2: list[2],
          format
        });
        generated.push({
          stage: 'Playoffs - Disputa 3º Lugar',
          team1: list[list.length - 1],
          team2: list[2],
          format
        });
        generated.push({
          stage: 'Playoffs - Grande Final',
          team1: list[0],
          team2: list[1],
          format
        });
      } else {
        // 5 a 8+ times: Quartas de final
        const half = Math.floor(list.length / 2);
        for (let i = 0; i < half; i++) {
          generated.push({
            stage: `Playoffs - Quartas ${i + 1}`,
            team1: list[i],
            team2: list[list.length - 1 - i],
            format
          });
        }
        generated.push({
          stage: 'Playoffs - Semifinal 1',
          team1: list[0],
          team2: list[Math.min(3, list.length - 1)],
          format
        });
        generated.push({
          stage: 'Playoffs - Semifinal 2',
          team1: list[1],
          team2: list[Math.min(2, list.length - 1)],
          format
        });
        generated.push({
          stage: 'Playoffs - Grande Final',
          team1: list[0],
          team2: list[1],
          format
        });
      }
      return generated;
    }

    if (type === 'random_draw') {
      const generated: { stage: string; team1: ChampionshipTeam; team2: ChampionshipTeam; format: MatchFormat }[] = [];
      for (let i = 0; i < list.length - 1; i += 2) {
        const swap = Math.random() < 0.5;
        generated.push({
          stage: stagePrefix.trim() || 'Rodada Inicial',
          team1: swap ? list[i + 1] : list[i],
          team2: swap ? list[i] : list[i + 1],
          format
        });
      }
      return generated;
    }

    return [];
  };

  const computedAutoMatches = useMemo(() => {
    return buildAutoMatches(
      currentChampTeams,
      autoGenType,
      autoGenFormat,
      autoGenIncludeReturn,
      autoGenStagePrefix,
      true
    );
  }, [currentChampTeams, autoGenType, autoGenFormat, autoGenIncludeReturn, autoGenStagePrefix, selectedChampionshipId, autoGenShuffleSeed]);

  // Executar Geração Automática (sempre sorteia novos confrontos aleatórios ao clicar)
  const handleExecuteAutoGeneration = async (overrideType?: 'round_robin' | 'playoffs' | 'random_draw', overrideFormat?: MatchFormat) => {
    if (!selectedChampionshipId) {
      alert('Selecione um campeonato primeiro.');
      return;
    }

    if (currentChampTeams.length < 2) {
      alert('São necessários pelo menos 2 times cadastrados neste campeonato para gerar confrontos.');
      return;
    }

    const effectiveType = overrideType || autoGenType;
    const formatToUse = overrideFormat || autoGenFormat;

    if (overrideType && overrideType !== autoGenType) {
      setAutoGenType(overrideType);
    }
    if (overrideFormat && overrideFormat !== autoGenFormat) {
      setAutoGenFormat(overrideFormat);
    }

    // Sempre gera uma nova combinação aleatória de confrontos e rodadas ao clicar
    const matchesList = buildAutoMatches(
      currentChampTeams,
      effectiveType,
      formatToUse,
      autoGenIncludeReturn,
      autoGenStagePrefix,
      true
    );

    if (matchesList.length === 0) {
      alert('Nenhum confronto pôde ser calculado para os times cadastrados.');
      return;
    }

    setIsGeneratingMatches(true);

    try {
      if (autoGenReplaceUnfinished && onClearMatches) {
        await onClearMatches(selectedChampionshipId, true);
      }

      const now = Date.now();
      const newMatches: ChampionshipMatch[] = matchesList.map((item, index) => ({
        id: `cm_${now}_${index}_${Math.random().toString(36).substr(2, 6)}`,
        championshipId: selectedChampionshipId,
        stage: item.stage,
        format: item.format,
        team1Id: item.team1.id,
        team2Id: item.team2.id,
        team1Score: 0,
        team2Score: 0,
        status: 'scheduled',
        date: new Date(now + index * 3600000).toISOString(),
        maps: []
      }));

      if (onAddMatches) {
        await onAddMatches(newMatches);
      } else {
        for (const m of newMatches) {
          onAddMatch(m);
        }
      }

      setAutoGenShuffleSeed(prev => prev + 1);
      setAutoGenSuccessMessage(`✓ Sucesso! ${newMatches.length} novos confrontos sorteados e gerados aleatoriamente.`);
      setTimeout(() => setAutoGenSuccessMessage(null), 6000);
    } catch (err: any) {
      alert(err?.message || 'Erro ao gerar confrontos.');
    } finally {
      setIsGeneratingMatches(false);
    }
  };

  // Limpar Partidas Agendadas (não jogadas)
  const handleClearScheduledMatches = () => {
    const unfinishedMatches = currentChampMatches.filter(m => m.status !== 'finished' && (!m.maps || m.maps.length === 0));
    if (unfinishedMatches.length === 0) {
      alert('Não há partidas agendadas sem resultado registradas para este campeonato.');
      return;
    }

    if (window.confirm(`Deseja remover as ${unfinishedMatches.length} partidas agendadas (sem placar)? Partidas já finalizadas serão mantidas.`)) {
      if (onClearMatches) {
        onClearMatches(selectedChampionshipId, true);
      } else {
        unfinishedMatches.forEach(m => onDeleteMatch(m.id));
      }
    }
  };

  // Criação de Partida Manual (Avulsa)
  const handleCreateMatch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!matchTeam1Id || !matchTeam2Id || matchTeam1Id === matchTeam2Id || !selectedChampionshipId) {
      alert('Selecione dois times diferentes para o confronto.');
      return;
    }

    const newMatch: ChampionshipMatch = {
      id: `cm_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
      championshipId: selectedChampionshipId,
      stage: matchStage.trim() || 'Fase de Grupos',
      format: matchFormat,
      team1Id: matchTeam1Id,
      team2Id: matchTeam2Id,
      team1Score: 0,
      team2Score: 0,
      status: 'scheduled',
      date: new Date().toISOString(),
      maps: []
    };

    onAddMatch(newMatch);
    setMatchTeam1Id('');
    setMatchTeam2Id('');
    alert('Partida criada com sucesso! Você pode alimentá-la com o print do placar.');
  };

  // Upload e Análise da Imagem do Placar
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsExtracting(true);
    setExtractedData(null);

    const reader = new FileReader();
    reader.onloadend = async () => {
      const base64String = reader.result as string;
      setImagePreview(base64String);

      const base64Data = base64String.split(',')[1];
      try {
        const data = await extractMatchDataFromImage(base64Data, file.type);
        setExtractedData(data);
      } catch (error: any) {
        alert(error.message || 'Erro ao processar imagem.');
        setImagePreview(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
      } finally {
        setIsExtracting(false);
      }
    };
    reader.readAsDataURL(file);
  };

  // Salvar Estatísticas Extraídas na Partida
  const handleSaveExtractedMatch = async () => {
    if (!extractedData || !feedMatchId) {
      alert('Selecione uma partida e carregue os dados do print.');
      return;
    }

    const targetMatch = matches.find(m => m.id === feedMatchId);
    if (!targetMatch) {
      alert('Partida não encontrada.');
      return;
    }

    setIsSaving(true);

    const winningTeam = extractedData.team1Score >= extractedData.team2Score ? 'team1' : 'team2';

    // Formata jogadores do mapa
    const mapPlayers = extractedData.players.map(p => {
      const matched = players.find(pl => pl.nick.toLowerCase() === p.nick.toLowerCase());
      return {
        playerId: matched ? matched.id : `p_${p.nick.toLowerCase().replace(/\s+/g, '')}`,
        nick: p.nick,
        team: p.team || 'team1',
        kills: p.kills || 0,
        deaths: p.deaths || 0,
        assists: p.assists || 0,
        damage: p.damage || 0,
        hsPercent: p.hsPercent || 0
      };
    });

    const newMapGame: MatchMapGame = {
      mapNumber: feedMapNumber,
      mapName: extractedData.map || 'Mirage',
      team1Score: extractedData.team1Score,
      team2Score: extractedData.team2Score,
      winningTeam,
      date: new Date().toISOString(),
      players: mapPlayers
    };

    onUpdateMatchMap(feedMatchId, newMapGame);

    setIsSaving(false);
    setFeedSuccess(true);
    setExtractedData(null);
    setImagePreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';

    setTimeout(() => setFeedSuccess(false), 4000);
  };

  const handleEditExtractedStat = (index: number, field: string, value: any) => {
    if (!extractedData) return;
    const newData = { ...extractedData };
    newData.players[index] = { ...newData.players[index], [field]: value };
    setExtractedData(newData);
  };

  // Gerenciamento de Jogador Global
  const handleAddPlayerSubmit = () => {
    if (newPlayerNick.trim()) {
      setIsPlayerSaving(true);
      onAddPlayer(newPlayerNick.trim(), newPlayerSteamUrl.trim() || undefined, newPlayerAvatarUrl.trim() || undefined);
      setNewPlayerNick('');
      setNewPlayerSteamUrl('');
      setNewPlayerAvatarUrl('');
      setIsPlayerSaving(false);
    }
  };

  const handleSavePlayerEdit = () => {
    if (editingPlayerId && newPlayerNick.trim()) {
      setIsPlayerSaving(true);
      onEditPlayer(editingPlayerId, newPlayerNick.trim(), newPlayerSteamUrl.trim() || undefined, newPlayerAvatarUrl.trim() || undefined);
      setEditingPlayerId(null);
      setNewPlayerNick('');
      setNewPlayerSteamUrl('');
      setNewPlayerAvatarUrl('');
      setIsPlayerSaving(false);
    }
  };

  const startEditingPlayer = (player: Player) => {
    setEditingPlayerId(player.id);
    setNewPlayerNick(player.nick);
    setNewPlayerSteamUrl(player.steamUrl || '');
    setNewPlayerAvatarUrl(player.avatarUrl || '');
  };

  const saveManualConfig = () => {
    if (manualUrl && manualKey) {
      db.setCloudKeys(manualUrl.trim(), manualKey.trim());
      alert('Configurações salvas!');
      window.location.reload();
    } else {
      alert('Preencha URL e Chave.');
    }
  };

  const clearManualConfig = () => {
    db.clearCloudKeys();
    setManualUrl('');
    setManualKey('');
    window.location.reload();
  };

  // --- Funções: Diagnóstico e Criação de Tabelas do Banco de Dados ---
  const handleCheckTables = async () => {
    setIsCheckingTables(true);
    setCloudActionMessage(null);
    try {
      const results = await db.checkTablesStatus();
      setTableHealthStatus(results);
      const allExist = Object.values(results).every(r => r.exists);
      if (allExist) {
        setCloudActionMessage({ text: 'Excelente! Todas as 7 tabelas do sistema estão criadas e respondendo no banco de dados.', type: 'success' });
      } else {
        const missingCount = Object.values(results).filter(r => !r.exists).length;
        setCloudActionMessage({ text: `${missingCount} tabela(s) ainda não foram encontradas. Copie o script SQL abaixo e execute no SQL Editor do Supabase.`, type: 'error' });
      }
    } catch (e: any) {
      setCloudActionMessage({ text: 'Erro ao verificar tabelas: ' + e?.message, type: 'error' });
    } finally {
      setIsCheckingTables(false);
    }
  };

  const handleCopySqlScript = () => {
    try {
      navigator.clipboard.writeText(SYSTEM_DATABASE_SCHEMA_SQL);
      setCopiedSqlSuccess(true);
      setTimeout(() => setCopiedSqlSuccess(false), 3500);
    } catch (e) {
      alert('Script copiado para a área de transferência!');
    }
  };

  const handleSeedCloudTables = async () => {
    setIsSeedingTables(true);
    setCloudActionMessage(null);
    try {
      const res = await db.seedAllTablesToCloud();
      if (res.success) {
        setCloudActionMessage({ text: res.message, type: 'success' });
        await handleCheckTables();
      } else {
        setCloudActionMessage({ text: res.message, type: 'error' });
      }
    } catch (e: any) {
      setCloudActionMessage({ text: 'Erro ao popular tabelas: ' + e?.message, type: 'error' });
    } finally {
      setIsSeedingTables(false);
    }
  };

  // --- Função: Sincronizar Nuvem com Feedback Visual Imediato ---
  const handleTriggerCloudSync = async () => {
    setIsSyncingCloud(true);
    setSyncToast(null);

    try {
      const res = onPublish
        ? await onPublish()
        : await db.syncDatabase(players, championships, stats, teams, matches, []);

      if (res && res.success) {
        setSyncSuccessRecently(true);
        setTimeout(() => setSyncSuccessRecently(false), 5000);
        setSyncToast({
          type: 'success',
          title: 'Nuvem Sincronizada com Sucesso!',
          message: res.message || 'Todos os dados foram salvos e sincronizados com a nuvem Supabase.'
        });
      } else {
        setSyncToast({
          type: 'error',
          title: 'Atenção na Sincronização',
          message: res?.message || 'Aviso durante a sincronização com o banco de dados.'
        });
      }
    } catch (err: any) {
      setSyncToast({
        type: 'error',
        title: 'Erro ao Conectar com a Nuvem',
        message: err?.message || 'Falha de comunicação com o servidor Supabase. Verifique sua conexão e credenciais.'
      });
    } finally {
      setIsSyncingCloud(false);
    }
  };


  // --- Função: Criar Todas as Tabelas do Campeonato (Fase de Grupos + Playoffs) ---
  const handleCreateAllTournamentTables = async () => {
    if (currentChampTeams.length < 2 || !selectedChampionshipId) {
      alert('É necessário ter no mínimo 2 times cadastrados no campeonato.');
      return;
    }

    setIsGeneratingMatches(true);
    try {
      const list = [...currentChampTeams];
      const allMatchesToCreate: ChampionshipMatch[] = [];
      const baseDate = new Date();

      // 1. Tabela da Fase de Grupos (Todos contra Todos MD1)
      const isOdd = list.length % 2 !== 0;
      const dummyId = '__bye__';
      const rotation: ChampionshipTeam[] = isOdd
        ? [...list, { id: dummyId, name: 'Folga', tag: 'BYE', championshipId: selectedChampionshipId, playerIds: [] }]
        : [...list];
      const n = rotation.length;
      const totalRounds = n - 1;
      const matchesPerRound = n / 2;

      let matchCounter = 1;
      for (let r = 0; r < totalRounds; r++) {
        const roundNum = r + 1;
        const stageName = `Fase de Grupos - Rodada ${roundNum}`;
        for (let i = 0; i < matchesPerRound; i++) {
          const home = rotation[i];
          const away = rotation[n - 1 - i];
          if (home.id !== dummyId && away.id !== dummyId) {
            const isSwap = (r % 2 === 1 && i === 0);
            const t1 = isSwap ? away : home;
            const t2 = isSwap ? home : away;
            const matchDate = new Date(baseDate.getTime() + (matchCounter * 3600000 * 2));
            allMatchesToCreate.push({
              id: `cm_${Date.now()}_grp_${matchCounter}_${Math.random().toString(36).substr(2, 4)}`,
              championshipId: selectedChampionshipId,
              stage: stageName,
              format: 'MD1',
              team1Id: t1.id,
              team2Id: t2.id,
              team1Score: 0,
              team2Score: 0,
              status: 'scheduled',
              date: matchDate.toISOString(),
              maps: []
            });
            matchCounter++;
          }
        }
        const last = rotation.pop()!;
        rotation.splice(1, 0, last);
      }

      // 2. Tabela de Playoffs / Mata-Mata
      const playoffDayOffset = totalRounds + 1;
      if (list.length >= 4) {
        allMatchesToCreate.push({
          id: `cm_${Date.now()}_playoff_sf1`,
          championshipId: selectedChampionshipId,
          stage: 'Playoffs - Semifinal 1',
          format: 'MD3',
          team1Id: list[0].id,
          team2Id: list[list.length - 1].id,
          team1Score: 0,
          team2Score: 0,
          status: 'scheduled',
          date: new Date(baseDate.getTime() + playoffDayOffset * 86400000).toISOString(),
          maps: []
        });
        allMatchesToCreate.push({
          id: `cm_${Date.now()}_playoff_sf2`,
          championshipId: selectedChampionshipId,
          stage: 'Playoffs - Semifinal 2',
          format: 'MD3',
          team1Id: list[1].id,
          team2Id: list[2].id,
          team1Score: 0,
          team2Score: 0,
          status: 'scheduled',
          date: new Date(baseDate.getTime() + (playoffDayOffset * 86400000) + 7200000).toISOString(),
          maps: []
        });
        allMatchesToCreate.push({
          id: `cm_${Date.now()}_playoff_3rd`,
          championshipId: selectedChampionshipId,
          stage: 'Playoffs - Disputa 3º Lugar',
          format: 'MD3',
          team1Id: list[list.length - 1].id,
          team2Id: list[2].id,
          team1Score: 0,
          team2Score: 0,
          status: 'scheduled',
          date: new Date(baseDate.getTime() + (playoffDayOffset + 1) * 86400000).toISOString(),
          maps: []
        });
        allMatchesToCreate.push({
          id: `cm_${Date.now()}_playoff_final`,
          championshipId: selectedChampionshipId,
          stage: 'Playoffs - Grande Final',
          format: currentChamp?.defaultFormat === 'MD5' ? 'MD5' : 'MD3',
          team1Id: list[0].id,
          team2Id: list[1].id,
          team1Score: 0,
          team2Score: 0,
          status: 'scheduled',
          date: new Date(baseDate.getTime() + (playoffDayOffset + 1) * 86400000 + 14400000).toISOString(),
          maps: []
        });
      } else {
        allMatchesToCreate.push({
          id: `cm_${Date.now()}_playoff_final`,
          championshipId: selectedChampionshipId,
          stage: 'Playoffs - Grande Final',
          format: currentChamp?.defaultFormat || 'MD3',
          team1Id: list[0].id,
          team2Id: list[1].id,
          team1Score: 0,
          team2Score: 0,
          status: 'scheduled',
          date: new Date(baseDate.getTime() + playoffDayOffset * 86400000).toISOString(),
          maps: []
        });
      }

      if (autoGenReplaceUnfinished && onClearMatches) {
        await onClearMatches(selectedChampionshipId, true);
      }

      if (onAddMatches) {
        await onAddMatches(allMatchesToCreate);
      } else {
        for (const m of allMatchesToCreate) {
          onAddMatch(m);
        }
      }

      setAutoGenSuccessMessage(`✓ Sucesso! Todas as tabelas do campeonato foram criadas: ${allMatchesToCreate.length} confrontos distribuídos entre Fase de Grupos e Playoffs.`);
      setTimeout(() => setAutoGenSuccessMessage(null), 7000);
    } catch (err: any) {
      alert(err?.message || 'Erro ao gerar todas as tabelas.');
    } finally {
      setIsGeneratingMatches(false);
    }
  };

  return (
    <div className="space-y-6 animate-in slide-in-from-right-8 duration-500">
      {/* Toast de Sincronização com a Nuvem */}
      {syncToast && (
        <div className={`p-4 md:p-5 rounded-2xl border flex items-start justify-between shadow-2xl animate-in slide-in-from-top-4 duration-300 ${
          syncToast.type === 'success'
            ? 'bg-emerald-950/90 border-emerald-500/50 text-emerald-200'
            : 'bg-rose-950/90 border-rose-500/50 text-rose-200'
        }`}>
          <div className="flex items-start gap-3.5">
            <span className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm flex-shrink-0 mt-0.5 ${
              syncToast.type === 'success' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'
            }`}>
              {syncToast.type === 'success' ? '✓' : '⚠️'}
            </span>
            <div>
              <h4 className="font-gaming font-bold text-sm tracking-wide mb-0.5">
                {syncToast.title}
              </h4>
              <p className="text-xs opacity-90 leading-relaxed">{syncToast.message}</p>
            </div>
          </div>
          <button
            onClick={() => setSyncToast(null)}
            className="text-xs opacity-75 hover:opacity-100 font-bold p-1 rounded-lg hover:bg-white/10 transition-colors ml-3"
            title="Fechar"
          >
            ✕
          </button>
        </div>
      )}

      {/* Top Banner & Championship Selector */}
      <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-500/10 border border-purple-500/30 text-purple-400 text-xs font-bold uppercase tracking-widest mb-2">
            ⚙️ Painel de Controle Master
          </div>
          <h2 className="text-2xl md:text-3xl font-gaming font-bold text-white">
            Gerenciamento de Campeonatos
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Cadastre campeonatos, times, jogadores e alimente os confrontos com prints do placar.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-3">
          <div className="w-full sm:w-64">
            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1 block">Campeonato Ativo</label>
            <select
              value={selectedChampionshipId}
              onChange={(e) => setSelectedChampionshipId(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-xs text-slate-200 font-bold outline-none focus:border-purple-500 shadow-inner"
            >
              {championships.map(c => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.defaultFormat})
                </option>
              ))}
              {championships.length === 0 && <option value="">Nenhum campeonato criado</option>}
            </select>
          </div>

          <button
            type="button"
            disabled={isSyncingCloud}
            onClick={handleTriggerCloudSync}
            className={`w-full sm:w-auto text-white text-xs font-bold px-5 py-3 rounded-xl transition-all shadow-lg flex items-center justify-center gap-2 mt-4 sm:mt-5 ${
              isSyncingCloud
                ? 'bg-purple-700/80 cursor-wait opacity-90 shadow-purple-600/30 ring-2 ring-purple-400/50'
                : syncSuccessRecently
                ? 'bg-emerald-500 shadow-emerald-500/30 ring-2 ring-emerald-400/50'
                : 'bg-emerald-600 hover:bg-emerald-500 shadow-emerald-600/20 active:scale-95'
            }`}
            title="Salva e sincroniza todos os dados do sistema com o banco de dados Supabase na nuvem"
          >
            {isSyncingCloud ? (
              <>
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                <span>Sincronizando Nuvem...</span>
              </>
            ) : syncSuccessRecently ? (
              <>
                <span className="text-sm font-black">✓</span>
                <span>Nuvem Sincronizada!</span>
              </>
            ) : (
              <>
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"></path>
                </svg>
                <span>Sincronizar Nuvem</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Admin Tab Switcher */}
      <div className="flex items-center gap-2 bg-slate-900/90 p-1.5 rounded-2xl border border-slate-800 overflow-x-auto">
        <button
          onClick={() => setActiveTab('championships')}
          className={`px-4 py-2.5 rounded-xl font-bold text-xs transition-all whitespace-nowrap flex items-center gap-2 ${
            activeTab === 'championships' ? 'bg-purple-600 text-white shadow-lg' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          🏆 1. Campeonatos
        </button>

        <button
          onClick={() => setActiveTab('teams')}
          className={`px-4 py-2.5 rounded-xl font-bold text-xs transition-all whitespace-nowrap flex items-center gap-2 ${
            activeTab === 'teams' ? 'bg-purple-600 text-white shadow-lg' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          🛡️ 2. Times & Elencos ({teams.length})
        </button>

        <button
          onClick={() => setActiveTab('matches')}
          className={`px-4 py-2.5 rounded-xl font-bold text-xs transition-all whitespace-nowrap flex items-center gap-2 ${
            activeTab === 'matches' ? 'bg-purple-600 text-white shadow-lg' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          ⚔️ 3. Partidas MD1/MD3/MD5 ({currentChampMatches.length})
        </button>

        <button
          onClick={() => setActiveTab('feed_print')}
          className={`px-4 py-2.5 rounded-xl font-bold text-xs transition-all whitespace-nowrap flex items-center gap-2 ${
            activeTab === 'feed_print' ? 'bg-emerald-600 text-white shadow-lg animate-pulse' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          📸 4. Alimentar com Print (IA)
        </button>

        <button
          onClick={() => setActiveTab('players')}
          className={`px-4 py-2.5 rounded-xl font-bold text-xs transition-all whitespace-nowrap flex items-center gap-2 ${
            activeTab === 'players' ? 'bg-purple-600 text-white shadow-lg' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          👥 Jogadores Globais ({players.length})
        </button>

        <button
          onClick={() => setActiveTab('cloud')}
          className={`px-4 py-2.5 rounded-xl font-bold text-xs transition-all whitespace-nowrap flex items-center gap-2 ${
            activeTab === 'cloud' ? 'bg-slate-700 text-white shadow-lg' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          ☁️ Conexão Nuvem
        </button>
      </div>

      {/* ---------------------------------------------------- */}
      {/* TAB 1: CAMPEONATOS */}
      {/* ---------------------------------------------------- */}
      {activeTab === 'championships' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Form: Criar Campeonato */}
          <section className="bg-slate-900 border border-slate-800 p-6 md:p-8 rounded-3xl shadow-xl">
            <h3 className="text-xl font-gaming font-bold text-purple-400 mb-6 flex items-center gap-2">
              <span className="w-2 h-6 bg-purple-500 rounded-full"></span>
              Criar Novo Campeonato
            </h3>

            <form onSubmit={handleCreateChampionship} className="space-y-4">
              <div>
                <label className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block mb-1">
                  Nome do Campeonato
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Major X5 dos Amigos 2026, Copa de Inverno..."
                  value={newChampName}
                  onChange={(e) => setNewChampName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-sm text-slate-100 outline-none focus:border-purple-500 shadow-inner"
                />
              </div>

              <div>
                <label className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block mb-1">
                  Descrição / Regulamento
                </label>
                <textarea
                  rows={3}
                  placeholder="Descreva o formato do campeonato, premiação, regras..."
                  value={newChampDesc}
                  onChange={(e) => setNewChampDesc(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-2.5 text-xs text-slate-200 outline-none focus:border-purple-500 shadow-inner"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block mb-1">
                    Modelo de Partidas Padrão
                  </label>
                  <select
                    value={newChampFormat}
                    onChange={(e) => setNewChampFormat(e.target.value as MatchFormat)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-xs text-slate-200 outline-none focus:border-purple-500"
                  >
                    <option value="MD1">MD1 (Melhor de 1)</option>
                    <option value="MD3">MD3 (Melhor de 3)</option>
                    <option value="MD5">MD5 (Melhor de 5)</option>
                  </select>
                </div>

                <div>
                  <label className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block mb-1">
                    Status Inicial
                  </label>
                  <select
                    value={newChampStatus}
                    onChange={(e) => setNewChampStatus(e.target.value as ChampionshipStatus)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-xs text-slate-200 outline-none focus:border-purple-500"
                  >
                    <option value="ongoing">Em Andamento</option>
                    <option value="upcoming">Em Breve</option>
                    <option value="finished">Finalizado</option>
                  </select>
                </div>
              </div>

              <button
                type="submit"
                className="w-full bg-purple-600 hover:bg-purple-500 text-white font-bold py-3.5 rounded-xl shadow-lg shadow-purple-600/20 transition-all text-sm mt-4"
              >
                Cadastrar Campeonato
              </button>
            </form>
          </section>

          {/* Lista de Campeonatos */}
          <section className="bg-slate-900 border border-slate-800 p-6 md:p-8 rounded-3xl shadow-xl flex flex-col justify-between">
            <div>
              <h3 className="text-xl font-gaming font-bold text-slate-200 mb-6 flex items-center justify-between">
                <span>Campeonatos Cadastrados</span>
                <span className="text-xs text-purple-400 font-mono">Total: {championships.length}</span>
              </h3>

              <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                {championships.map(c => (
                  <div
                    key={c.id}
                    className={`p-4 rounded-2xl border transition-all ${
                      c.id === selectedChampionshipId
                        ? 'bg-purple-950/40 border-purple-500'
                        : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <h4 className="font-bold text-white text-base truncate">{c.name}</h4>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-mono font-bold bg-slate-800 px-2 py-0.5 rounded text-purple-300">
                          {c.defaultFormat}
                        </span>
                        <span
                          className={`text-[9px] font-bold uppercase px-2 py-0.5 rounded ${
                            c.status === 'ongoing' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {c.status === 'ongoing' ? 'Ativo' : c.status === 'finished' ? 'Fim' : 'Breve'}
                        </span>
                      </div>
                    </div>

                    <p className="text-xs text-slate-400 line-clamp-1 mb-3">
                      {c.description || 'Sem descrição.'}
                    </p>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-800/80 text-xs">
                      <button
                        onClick={() => setSelectedChampionshipId(c.id)}
                        className={`text-xs font-bold ${c.id === selectedChampionshipId ? 'text-purple-400' : 'text-slate-400 hover:text-white'}`}
                      >
                        {c.id === selectedChampionshipId ? '✓ Selecionado para Edição' : 'Selecionar'}
                      </button>

                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => {
                            const newStatus: ChampionshipStatus = c.status === 'ongoing' ? 'finished' : 'ongoing';
                            onEditChampionship(c.id, { status: newStatus });
                          }}
                          className="text-[10px] text-slate-400 hover:text-white underline"
                        >
                          Mudar Status
                        </button>
                        <button
                          onClick={() => setDeleteConfirm({ type: 'championship', id: c.id, name: c.name })}
                          className="text-rose-400 hover:text-rose-300 text-xs p-1"
                          title="Excluir Campeonato"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path>
                          </svg>
                        </button>
                      </div>
                    </div>

                    {/* Time Campeão Selector */}
                    <div className="mt-3 pt-3 border-t border-slate-800/60 flex items-center justify-between gap-2">
                      <span className="text-[10px] text-amber-400 font-bold uppercase tracking-wider flex items-center gap-1">
                        <span>🏆</span> Campeão:
                      </span>
                      <select
                        value={c.winnerTeamId || ''}
                        onChange={(e) => {
                          const val = e.target.value || undefined;
                          onEditChampionship(c.id, { 
                            winnerTeamId: val,
                            status: val ? 'finished' : c.status
                          });
                        }}
                        className="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-amber-200 outline-none focus:border-amber-500 font-bold max-w-[200px]"
                      >
                        <option value="">Nenhum campeão definido</option>
                        {teams
                          .filter(t => !t.championshipId || t.championshipId === c.id)
                          .map(t => (
                            <option key={t.id} value={t.id}>
                              {t.name} [{t.tag}]
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* ---------------------------------------------------- */}
      {/* TAB 2: TIMES & ELENCOS */}
      {/* ---------------------------------------------------- */}
      {/* ---------------------------------------------------- */}
      {/* TAB 2: TIMES & ELENCOS (GLOBAIS E CAMPEONATOS) */}
      {/* ---------------------------------------------------- */}
      {activeTab === 'teams' && (
        <div className="space-y-8">
          {/* Barra de Filtro e Busca de Times */}
          <div className="bg-slate-900 border border-slate-800 p-4 md:p-6 rounded-3xl shadow-xl flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
              <span className="text-xs font-bold text-slate-400 mr-1 uppercase tracking-wider">Visualizar:</span>
              <button
                type="button"
                onClick={() => setTeamFilterScope('all')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  teamFilterScope === 'all'
                    ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/30'
                    : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
                }`}
              >
                🌐 Todos os Times ({teams.length})
              </button>
              <button
                type="button"
                onClick={() => setTeamFilterScope('global')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  teamFilterScope === 'global'
                    ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-600/30'
                    : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
                }`}
              >
                ⭐ Times Globais ({globalTeams.length})
              </button>
              {selectedChampionshipId && (
                <button
                  type="button"
                  onClick={() => setTeamFilterScope('champ')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    teamFilterScope === 'champ'
                      ? 'bg-purple-600 text-white shadow-lg shadow-purple-600/30'
                      : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
                  }`}
                >
                  🏆 {currentChamp?.name || 'Camp. Atual'} ({currentChampTeams.length})
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
              <button
                type="button"
                onClick={() => {
                  setIsTransferModalOpen(true);
                  if (players.length > 0) {
                    const defaultPId = transferPlayerId || players[0].id;
                    setTransferPlayerId(defaultPId);
                    const curTeam = teams.find(t => t.playerIds?.includes(defaultPId));
                    setTransferFromTeamId(curTeam?.id || '');
                  }
                }}
                className="px-4 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-purple-600/30 flex items-center gap-1.5 transition-all whitespace-nowrap"
              >
                <span>🔁</span>
                <span>Transferir / Negociar Jogador</span>
              </button>

              <div className="w-full md:w-64">
                <input
                  type="text"
                  placeholder="Buscar time, tag ou jogador..."
                  value={teamSearchTerm}
                  onChange={(e) => setTeamSearchTerm(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-2 text-xs text-slate-200 outline-none focus:border-blue-500 placeholder:text-slate-500"
                />
              </div>
            </div>
          </div>

          {/* Formulário: Criar ou Editar Time */}
          <div className={`border p-6 md:p-8 rounded-3xl shadow-xl transition-all ${
            editingTeamId ? 'bg-amber-950/20 border-amber-500/50' : 'bg-slate-900 border border-slate-800'
          }`}>
            <div className="flex items-center justify-between mb-6">
              <h3 className={`text-xl font-gaming font-bold flex items-center gap-2 ${
                editingTeamId ? 'text-amber-400' : 'text-blue-400'
              }`}>
                <span className={`w-2 h-6 rounded-full ${editingTeamId ? 'bg-amber-500' : 'bg-blue-500'}`}></span>
                {editingTeamId ? `Editar Time: ${newTeamName || 'Em Edição'}` : 'Cadastrar Novo Time'}
              </h3>

              {editingTeamId && (
                <button
                  type="button"
                  onClick={cancelEditingTeam}
                  className="text-xs bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold px-3 py-1.5 rounded-xl transition-all"
                >
                  Cancelar Edição
                </button>
              )}
            </div>

            <form onSubmit={handleCreateOrUpdateTeam} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="md:col-span-2">
                  <label className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block mb-1">
                    Nome do Time
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: FURIA, MIBR, Imperial, paiN Gaming..."
                    value={newTeamName}
                    onChange={(e) => setNewTeamName(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-xs text-slate-100 outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block mb-1">
                    Sigla / Tag (3 a 5 letras)
                  </label>
                  <input
                    type="text"
                    maxLength={5}
                    placeholder="Ex: FUR, MIB, IMP"
                    value={newTeamTag}
                    onChange={(e) => setNewTeamTag(e.target.value.toUpperCase())}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-xs text-slate-100 font-mono outline-none focus:border-blue-500 uppercase"
                  />
                </div>

                <div>
                  <label className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block mb-1">
                    Cor Principal do Time
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={newTeamColor}
                      onChange={(e) => setNewTeamColor(e.target.value)}
                      className="w-12 h-10 rounded-xl bg-slate-950 border border-slate-700 cursor-pointer p-1"
                    />
                    <input
                      type="text"
                      value={newTeamColor}
                      onChange={(e) => setNewTeamColor(e.target.value)}
                      className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-300 font-mono uppercase"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Logo URL */}
                <div>
                  <label className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block mb-1">
                    URL da Logo / Escudo (Opcional)
                  </label>
                  <div className="flex items-center gap-3">
                    <input
                      type="url"
                      placeholder="https://exemplo.com/logo.png"
                      value={newTeamLogoUrl}
                      onChange={(e) => setNewTeamLogoUrl(e.target.value)}
                      className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-4 py-2.5 text-xs text-slate-100 outline-none focus:border-blue-500"
                    />
                    {newTeamLogoUrl && (
                      <div className="w-10 h-10 rounded-xl bg-slate-950 border border-slate-700 p-1 flex items-center justify-center flex-shrink-0 overflow-hidden">
                        <img
                          src={newTeamLogoUrl}
                          alt="Preview Logo"
                          className="w-full h-full object-contain"
                          onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                        />
                      </div>
                    )}
                  </div>
                </div>

                {/* Coach / Treinador */}
                <div>
                  <label className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block mb-1">
                    Coach / Treinador (Opcional)
                  </label>
                  <input
                    type="text"
                    placeholder="Ex: zews, Guerri, FalleN, Apoka..."
                    value={newTeamCoach}
                    onChange={(e) => setNewTeamCoach(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-2.5 text-xs text-slate-100 outline-none focus:border-blue-500 font-bold"
                  />
                </div>

                {/* Destino: Time Global vs Campeonato */}
                <div className="md:col-span-2">
                  <label className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block mb-1">
                    Tipo do Time / Vínculo
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setNewTeamIsGlobal(true)}
                      className={`p-2.5 rounded-xl text-xs font-bold border transition-all text-left flex items-center gap-2 ${
                        newTeamIsGlobal
                          ? 'bg-emerald-950/60 border-emerald-500 text-emerald-300'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                      }`}
                    >
                      <span className="text-base">🌐</span>
                      <div>
                        <div className="font-bold">Time Global</div>
                        <div className="text-[9px] opacity-70">Disponível em todo o sistema</div>
                      </div>
                    </button>

                    <button
                      type="button"
                      disabled={!selectedChampionshipId}
                      onClick={() => {
                        setNewTeamIsGlobal(false);
                        if (selectedChampionshipId) setNewTeamChampId(selectedChampionshipId);
                      }}
                      className={`p-2.5 rounded-xl text-xs font-bold border transition-all text-left flex items-center gap-2 ${
                        !newTeamIsGlobal && selectedChampionshipId
                          ? 'bg-purple-950/60 border-purple-500 text-purple-300'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700 disabled:opacity-40 disabled:cursor-not-allowed'
                      }`}
                    >
                      <span className="text-base">🏆</span>
                      <div className="truncate">
                        <div className="font-bold">Campeonato Atual</div>
                        <div className="text-[9px] opacity-70 truncate">
                          {currentChamp?.name || 'Selecione um camp.'}
                        </div>
                      </div>
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                {editingTeamId ? (
                  <>
                    <button
                      type="button"
                      onClick={cancelEditingTeam}
                      className="px-5 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="px-6 py-3 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs shadow-lg shadow-amber-600/20"
                    >
                      Salvar Alterações do Time
                    </button>
                  </>
                ) : (
                  <button
                    type="submit"
                    className="w-full md:w-auto px-8 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-lg shadow-blue-600/20"
                  >
                    {newTeamIsGlobal ? '➕ Cadastrar Time Global' : '➕ Cadastrar Time no Campeonato'}
                  </button>
                )}
              </div>
            </form>
          </div>

          {/* Quick Linking: Se estiver com campeonato ativo e houver times globais que não estão nele */}
          {selectedChampionshipId && (
            (() => {
              const availableGlobalsToImport = globalTeams.filter(gt => {
                const alreadyInChamp = currentChampTeams.some(
                  ct => ct.tag.toUpperCase() === gt.tag.toUpperCase() || ct.name.toLowerCase() === gt.name.toLowerCase()
                );
                return !alreadyInChamp;
              });

              if (availableGlobalsToImport.length === 0) return null;

              return (
                <div className="bg-gradient-to-r from-purple-950/40 via-slate-900 to-slate-900 border border-purple-500/30 p-4 md:p-6 rounded-3xl shadow-xl">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-4">
                    <div>
                      <h4 className="text-sm font-gaming font-bold text-purple-300 flex items-center gap-2">
                        <span>⚡</span> Vincular Time Global a este Campeonato ({currentChamp?.name})
                      </h4>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Adicione um time já cadastrado globalmente no sistema com 1 clique, mantendo cores, tag e elenco base.
                      </p>
                    </div>
                    <span className="text-xs text-purple-400 font-mono font-bold bg-purple-500/10 px-2.5 py-1 rounded-xl border border-purple-500/20">
                      {availableGlobalsToImport.length} disponível{availableGlobalsToImport.length !== 1 ? 'is' : ''}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2.5">
                    {availableGlobalsToImport.map(gt => (
                      <button
                        key={gt.id}
                        type="button"
                        onClick={() => handleImportGlobalTeamToChamp(gt)}
                        className="bg-slate-950 hover:bg-purple-950/60 border border-slate-800 hover:border-purple-500/60 px-3 py-2 rounded-2xl flex items-center gap-2.5 transition-all text-xs group"
                      >
                        <div
                          className="w-5 h-5 rounded-lg flex items-center justify-center font-gaming text-[10px] font-bold text-white shadow-inner flex-shrink-0"
                          style={{ backgroundColor: gt.color || '#3b82f6' }}
                        >
                          {gt.tag.slice(0, 2)}
                        </div>
                        <span className="font-bold text-slate-200 group-hover:text-white">{gt.name}</span>
                        <span className="text-[10px] text-slate-500 font-mono">[{gt.tag}]</span>
                        <span className="text-[10px] text-purple-400 font-bold bg-purple-500/10 px-1.5 py-0.5 rounded-lg">
                          + Adicionar
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()
          )}

          {/* Gerenciar Escalação de Jogadores nos Times (Cards) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {displayedTeams.length === 0 ? (
              <div className="col-span-2 bg-slate-900/50 border border-slate-800 rounded-3xl p-12 text-center text-slate-500">
                <div className="w-16 h-16 mx-auto mb-3 rounded-2xl bg-blue-500/10 flex items-center justify-center text-blue-400 text-2xl">
                  🛡️
                </div>
                <h4 className="text-base font-bold text-slate-300">Nenhum time encontrado neste filtro</h4>
                <p className="text-xs text-slate-500 mt-1">
                  {teamFilterScope === 'global'
                    ? 'Nenhum time global cadastrado. Utilize o formulário acima selecionando "Time Global".'
                    : teamFilterScope === 'champ'
                    ? 'Nenhum time participa deste campeonato ainda. Cadastre um novo time ou vincule um time global.'
                    : 'Cadastre o primeiro time do sistema utilizando o formulário acima.'}
                </p>
              </div>
            ) : (
              displayedTeams.map(team => {
                const isGlobalTeam = !team.championshipId || Boolean(team.isGlobal);
                const champOfTeam = championships.find(c => c.id === team.championshipId);
                const roster = (team.playerIds || []).map(pid => players.find(p => p.id === pid)).filter(Boolean) as Player[];

                // Jogadores disponíveis para adicionar a este time: qualquer jogador cadastrado que ainda não esteja nesta line-up
                // Caso pertença a outro time, ao ser selecionado ele será transferido automaticamente e removido do time anterior.
                const availablePlayers = players
                  .filter(p => !(team.playerIds || []).includes(p.id))
                  .sort((a, b) => a.nick.localeCompare(b.nick, undefined, { sensitivity: 'base' }));

                const canLinkToCurrentChamp = isGlobalTeam && selectedChampionshipId && !currentChampTeams.some(
                  ct => ct.tag.toUpperCase() === team.tag.toUpperCase() || ct.name.toLowerCase() === team.name.toLowerCase()
                );

                return (
                  <div
                    key={team.id}
                    className={`bg-slate-900 border rounded-3xl p-6 shadow-xl relative overflow-hidden flex flex-col justify-between transition-all ${
                      editingTeamId === team.id
                        ? 'border-amber-500/70 ring-2 ring-amber-500/20'
                        : 'border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="absolute top-0 left-0 w-full h-1.5" style={{ backgroundColor: team.color || '#3b82f6' }}></div>

                    <div>
                      {/* Cabeçalho do Card */}
                      <div className="flex items-start justify-between gap-3 mb-4">
                        <div className="flex items-center gap-3">
                          {team.logoUrl ? (
                            <div className="w-11 h-11 rounded-2xl bg-slate-950 border border-slate-800 p-1 flex items-center justify-center flex-shrink-0 overflow-hidden shadow-inner">
                              <img src={team.logoUrl} alt={team.name} className="w-full h-full object-contain" />
                            </div>
                          ) : (
                            <div
                              className="w-11 h-11 rounded-2xl flex items-center justify-center font-gaming font-bold text-white shadow-inner flex-shrink-0 text-base"
                              style={{ backgroundColor: team.color || '#3b82f6' }}
                            >
                              {team.tag.slice(0, 3)}
                            </div>
                          )}

                          <div>
                            <div className="flex items-center gap-2">
                              <h4 className="text-lg font-gaming font-bold text-white">{team.name}</h4>
                              <span className="text-[11px] text-slate-400 font-mono">[{team.tag}]</span>
                            </div>

                            <div className="flex items-center gap-2 mt-1">
                              {isGlobalTeam ? (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                                  <span>🌐</span> Time Global
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-md bg-purple-500/10 text-purple-300 border border-purple-500/30 truncate max-w-[180px]">
                                  <span>🏆</span> {champOfTeam?.name || 'Campeonato'}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Botões de Ação do Time */}
                        <div className="flex items-center gap-1">
                          {canLinkToCurrentChamp && (
                            <button
                              type="button"
                              onClick={() => handleImportGlobalTeamToChamp(team)}
                              className="text-[10px] font-bold bg-purple-600/20 hover:bg-purple-600/30 text-purple-300 border border-purple-500/30 px-2.5 py-1.5 rounded-xl transition-all"
                              title="Adicionar este time ao campeonato selecionado"
                            >
                              + No Camp
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => startEditingTeam(team)}
                            className="p-1.5 text-blue-400 hover:text-blue-300 hover:bg-blue-500/10 rounded-xl transition-colors"
                            title="Editar Time (Nome, Tag, Cor, Logo)"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"></path>
                            </svg>
                          </button>

                          <button
                            type="button"
                            onClick={() => setDeleteConfirm({ type: 'team', id: team.id, name: team.name })}
                            className="p-1.5 text-rose-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-xl transition-colors"
                            title="Excluir Time"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path>
                            </svg>
                          </button>
                        </div>
                      </div>

                      {/* Dropdown para adicionar jogador */}
                      <div className="bg-slate-950 p-3 rounded-2xl border border-slate-800 mb-4">
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                            Adicionar Jogador Cadastrado ao Time:
                          </label>
                          <span className="text-[10px] text-slate-500 font-mono font-medium">
                            {availablePlayers.length} disponível{availablePlayers.length !== 1 ? 'is' : ''}
                          </span>
                        </div>
                        <div className="flex gap-2">
                          <select
                            defaultValue=""
                            disabled={availablePlayers.length === 0}
                            onChange={(e) => {
                              if (e.target.value) {
                                handleAddPlayerRoster(team.id, e.target.value);
                                e.target.value = '';
                              }
                            }}
                            className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-200 outline-none focus:border-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            <option value="">
                              {availablePlayers.length === 0
                                ? (players.length === 0 
                                    ? 'Nenhum jogador cadastrado no sistema' 
                                    : 'Todos os jogadores cadastrados já estão neste time')
                                : `Selecione um jogador (${availablePlayers.length} disponíveis)...`}
                            </option>
                            {availablePlayers.map(p => {
                              const curTeam = teams.find(t => t.id !== team.id && (t.playerIds || []).includes(p.id));
                              return (
                                <option key={p.id} value={p.id}>
                                  {p.nick} {curTeam ? `➔ Transferir de ${curTeam.name} [${curTeam.tag}]` : '• Livre'}
                                </option>
                              );
                            })}
                          </select>
                        </div>
                      </div>

                      {/* Jogadores Escalados */}
                      <div className="space-y-2">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                          Jogadores Escalados ({roster.length}):
                        </span>

                        {roster.length === 0 ? (
                          <p className="text-xs text-slate-600 italic py-2">Nenhum jogador escalado para este time.</p>
                        ) : (
                          <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                            {roster.map((p, pIdx) => {
                              const effectiveIglId = team.iglPlayerId === ''
                                ? ''
                                : (team.iglPlayerId && roster.some(rp => rp.id === team.iglPlayerId)
                                    ? team.iglPlayerId
                                    : (roster[0]?.id || ''));
                              const isIgl = Boolean(effectiveIglId && effectiveIglId === p.id);

                              return (
                                <div
                                  key={p.id}
                                  className="flex items-center justify-between p-2 rounded-xl bg-slate-950/70 border border-slate-800 text-xs"
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <div className="w-6 h-6 rounded-full overflow-hidden bg-slate-800 flex-shrink-0">
                                      <img src={getPlayerAvatar(p.avatarUrl)} alt={p.nick} className="w-full h-full object-cover" />
                                    </div>
                                    <span className="font-bold text-slate-200 truncate">{p.nick}</span>
                                    {isIgl && (
                                      <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300 border border-blue-500/30 flex-shrink-0">
                                        👑 IGL
                                      </span>
                                    )}
                                  </div>

                                  <div className="flex items-center gap-1.5 flex-shrink-0">
                                    {onEditTeam && (
                                      <button
                                        type="button"
                                        onClick={() => onEditTeam(team.id, { iglPlayerId: isIgl ? '' : p.id })}
                                        className={`text-[10px] px-2 py-0.5 rounded font-bold transition-colors ${
                                          isIgl
                                            ? 'bg-blue-600/30 text-blue-300 border border-blue-500/40 hover:bg-blue-600/40'
                                            : 'bg-slate-800 text-slate-400 hover:text-blue-300 hover:bg-blue-500/10'
                                        }`}
                                        title={isIgl ? 'Remover cargo de IGL' : 'Definir como IGL (Capitão)'}
                                      >
                                        {isIgl ? 'IGL ✓' : 'Definir IGL'}
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => onRemovePlayerFromTeam(team.id, p.id)}
                                      className="text-rose-400 hover:text-rose-300 text-[10px] px-2 py-0.5 rounded bg-rose-500/10 hover:bg-rose-500/20 font-bold"
                                    >
                                      Remover
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Seção: Histórico Recente de Transferências no Painel Admin */}
          <div className="bg-slate-900 border border-slate-800 p-6 md:p-8 rounded-3xl shadow-xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 pb-4 border-b border-slate-800/80">
              <div>
                <h3 className="text-lg font-gaming font-bold text-white flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-purple-500"></span>
                  Registro do Mercado de Transferências ({transfers.length})
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Todas as chegadas, saídas e trocas de jogadores registradas no sistema.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setIsTransferModalOpen(true);
                  if (players.length > 0) {
                    const defaultPId = transferPlayerId || players[0].id;
                    setTransferPlayerId(defaultPId);
                    const curTeam = teams.find(t => t.playerIds?.includes(defaultPId));
                    setTransferFromTeamId(curTeam?.id || '');
                  }
                }}
                className="px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs rounded-xl shadow-lg transition-all flex items-center gap-1.5 self-start sm:self-auto"
              >
                <span>+</span>
                <span>Nova Transferência</span>
              </button>
            </div>

            {transfers.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500 italic bg-slate-950/40 rounded-2xl border border-slate-800/60">
                Nenhuma transferência registrada no histórico.
              </div>
            ) : (
              <div className="divide-y divide-slate-800/60 max-h-96 overflow-y-auto pr-1">
                {transfers.map(tr => {
                  const p = players.find(player => player.id === tr.playerId || player.nick.toLowerCase() === tr.playerNick?.toLowerCase());

                  return (
                    <div key={tr.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs hover:bg-slate-800/30 px-3 rounded-xl transition-colors">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full overflow-hidden bg-slate-800 border border-slate-700 flex-shrink-0">
                          <img src={getPlayerAvatar(p?.avatarUrl || tr.playerAvatarUrl)} alt={p?.nick || tr.playerNick} className="w-full h-full object-cover" />
                        </div>

                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-gaming font-bold text-white text-sm">
                              {p?.nick || tr.playerNick}
                            </span>
                            <span className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded ${
                              tr.type === 'joined' ? 'bg-emerald-500/20 text-emerald-300' :
                              tr.type === 'left' ? 'bg-rose-500/20 text-rose-300' :
                              'bg-purple-500/20 text-purple-300'
                            }`}>
                              {tr.type === 'joined' ? 'Entrada' : tr.type === 'left' ? 'Saída' : 'Transferência'}
                            </span>
                          </div>

                          <div className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-1.5 flex-wrap">
                            <span className="text-slate-500">De:</span>
                            <span className="text-slate-200 font-bold">{tr.fromTeamName || 'Agente Livre'}</span>
                            <span className="text-purple-400 font-bold">➔</span>
                            <span className="text-slate-500">Para:</span>
                            <span className="text-emerald-300 font-bold">{tr.toTeamName || 'Agente Livre'}</span>
                            {tr.reason && <span className="text-slate-500 italic ml-1">&bull; &ldquo;{tr.reason}&rdquo;</span>}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 self-end sm:self-auto">
                        <span className="text-[11px] text-slate-500 font-mono">
                          {tr.date ? new Date(tr.date).toLocaleDateString('pt-BR') : ''}
                        </span>

                        {onDeleteTransfer && (
                          <button
                            type="button"
                            onClick={() => onDeleteTransfer(tr.id)}
                            className="p-1 text-slate-500 hover:text-rose-400 rounded-lg hover:bg-rose-500/10 transition-colors"
                            title="Excluir Registro de Transferência"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path>
                            </svg>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Modal de Transferência / Negociação de Jogador */}
          {isTransferModalOpen && (
            <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
              <div className="bg-slate-900 border border-slate-700 w-full max-w-lg rounded-3xl p-6 md:p-8 shadow-2xl space-y-5 animate-in zoom-in-95">
                <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                  <h3 className="text-xl font-gaming font-bold text-white flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-purple-500"></span>
                    Transferir / Negociar Jogador
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setIsTransferModalOpen(false);
                      setTransferSuccessMsg('');
                    }}
                    className="p-1.5 text-slate-400 hover:text-white rounded-xl hover:bg-slate-800 transition-colors"
                  >
                    ✕
                  </button>
                </div>

                {transferSuccessMsg && (
                  <div className="p-3 bg-emerald-950/80 border border-emerald-500/50 text-emerald-300 rounded-xl text-xs font-bold flex items-center gap-2">
                    <span>✓</span>
                    <span>{transferSuccessMsg}</span>
                  </div>
                )}

                <div className="space-y-4 text-xs">
                  {/* Seleção do Jogador */}
                  <div>
                    <label className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block mb-1">
                      Jogador a Transferir *
                    </label>
                    <select
                      value={transferPlayerId}
                      onChange={(e) => {
                        const pid = e.target.value;
                        setTransferPlayerId(pid);
                        const cur = teams.find(t => t.playerIds?.includes(pid));
                        setTransferFromTeamId(cur?.id || '');
                      }}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-slate-200 font-bold outline-none focus:border-purple-500"
                    >
                      {players.map(p => {
                        const curTeam = teams.find(t => t.playerIds?.includes(p.id));
                        return (
                          <option key={p.id} value={p.id}>
                            {p.nick} {curTeam ? `(${curTeam.name} [${curTeam.tag}])` : '(Sem time / Agente Livre)'}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  {/* Time de Origem */}
                  <div>
                    <label className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block mb-1">
                      Time de Origem (De onde sai)
                    </label>
                    <select
                      value={transferFromTeamId}
                      onChange={(e) => setTransferFromTeamId(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-slate-200 font-bold outline-none focus:border-purple-500"
                    >
                      <option value="">Sem time (Agente Livre)</option>
                      {teams.map(t => (
                        <option key={t.id} value={t.id}>
                          {t.name} [{t.tag}] {t.championshipId ? `(Camp: ${championships.find(c => c.id === t.championshipId)?.name || 'Camp'})` : '(Global)'}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Time de Destino */}
                  <div>
                    <label className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block mb-1">
                      Time de Destino (Para onde vai)
                    </label>
                    <select
                      value={transferToTeamId}
                      onChange={(e) => setTransferToTeamId(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-slate-200 font-bold outline-none focus:border-purple-500"
                    >
                      <option value="">Sem time (Dispensar para Agente Livre)</option>
                      {teams.map(t => (
                        <option key={t.id} value={t.id}>
                          {t.name} [{t.tag}] {t.championshipId ? `(Camp: ${championships.find(c => c.id === t.championshipId)?.name || 'Camp'})` : '(Global)'}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Data e Motivo */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block mb-1">
                        Data da Transferência
                      </label>
                      <input
                        type="date"
                        value={transferDate}
                        onChange={(e) => setTransferDate(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-slate-200 font-mono outline-none focus:border-purple-500"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] text-slate-400 uppercase font-bold tracking-wider block mb-1">
                        Motivo / Observação
                      </label>
                      <input
                        type="text"
                        placeholder="Ex: Contratação principal, Troca de AWP"
                        value={transferReason}
                        onChange={(e) => setTransferReason(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-slate-200 outline-none focus:border-purple-500"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setIsTransferModalOpen(false);
                      setTransferSuccessMsg('');
                    }}
                    className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs transition-colors"
                  >
                    Cancelar
                  </button>

                  <button
                    type="button"
                    disabled={!transferPlayerId || (transferFromTeamId === transferToTeamId && transferToTeamId !== '')}
                    onClick={() => {
                      if (!transferPlayerId) return;
                      if (onTransferPlayer) {
                        onTransferPlayer(
                          transferPlayerId,
                          transferFromTeamId || null,
                          transferToTeamId || null,
                          transferReason,
                          transferDate
                        );
                        setTransferSuccessMsg('Transferência registrada e elencos atualizados com sucesso!');
                        setTimeout(() => {
                          setIsTransferModalOpen(false);
                          setTransferSuccessMsg('');
                        }, 1200);
                      }
                    }}
                    className="px-6 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white font-bold text-xs shadow-lg shadow-purple-600/30 transition-all flex items-center gap-1.5"
                  >
                    <span>Confirmar Transferência</span>
                    <span>✓</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ---------------------------------------------------- */}
      {/* TAB 3: PARTIDAS MD1 / MD3 / MD5 (GERAÇÃO AUTOMÁTICA) */}
      {/* ---------------------------------------------------- */}
      {activeTab === 'matches' && (
        <div className="space-y-8">
          {/* Alerta de Sucesso */}
          {autoGenSuccessMessage && (
            <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 flex items-center justify-between animate-in zoom-in-95">
              <div className="flex items-center gap-3">
                <span className="w-8 h-8 rounded-full bg-emerald-500/20 text-emerald-400 font-bold flex items-center justify-center">✓</span>
                <span className="font-bold text-sm">{autoGenSuccessMessage}</span>
              </div>
              <button
                onClick={() => setAutoGenSuccessMessage(null)}
                className="text-emerald-400/80 hover:text-emerald-300 text-xs font-bold px-2 py-1"
              >
                Fechar
              </button>
            </div>
          )}

          {/* Banner de Informações do Campeonato Ativo */}
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-purple-600/20 border border-purple-500/30 flex items-center justify-center text-2xl">
                ⚔️
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-xl font-gaming font-bold text-white">
                    {currentChamp?.name || 'Campeonato Selecionado'}
                  </h3>
                  <span className="text-[10px] font-mono font-bold bg-purple-950/80 text-purple-300 border border-purple-800 px-2 py-0.5 rounded">
                    {currentChamp?.defaultFormat || 'MD3'} Padrão
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  🛡️ <strong className="text-slate-200">{currentChampTeams.length} times cadastrados</strong> &bull;{' '}
                  ⚔️ <strong className="text-purple-300">{currentChampMatches.length} partidas no total</strong> (
                  {currentChampMatches.filter(m => m.status === 'finished').length} finalizadas,{' '}
                  {currentChampMatches.filter(m => m.status !== 'finished').length} agendadas)
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => onSetView('championship_detail')}
                className="bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold px-4 py-2.5 rounded-xl border border-slate-700 transition-all flex items-center gap-2"
              >
                <span>🏆</span> Ver no Campeonato
              </button>
            </div>
          </div>

          {/* CASO: Menos de 2 times cadastrados */}
          {currentChampTeams.length < 2 ? (
            <div className="bg-slate-900 border border-amber-500/30 p-8 rounded-3xl text-center space-y-4 shadow-xl">
              <div className="w-16 h-16 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 text-3xl flex items-center justify-center mx-auto">
                ⚠️
              </div>
              <h3 className="text-xl font-gaming font-bold text-slate-100">
                Times Insuficientes para Gerar Confrontos
              </h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Para que o sistema possa gerar os confrontos do campeonato automaticamente, é necessário cadastrar no mínimo <strong>2 times</strong>. Atualmente há <strong>{currentChampTeams.length}</strong> time cadastrado.
              </p>
              <button
                onClick={() => setActiveTab('teams')}
                className="bg-purple-600 hover:bg-purple-500 text-white font-bold px-6 py-3 rounded-xl text-xs shadow-lg shadow-purple-600/25 transition-all inline-flex items-center gap-2"
              >
                <span>🛡️</span> Ir para a Aba 2. Times & Elencos
              </button>
            </div>
          ) : (
            /* GERADOR AUTOMÁTICO DE CONFRONTOS */
            <div className="bg-slate-900 border border-slate-800 p-6 md:p-8 rounded-3xl shadow-xl space-y-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-800">
                <div>
                  <div className="flex items-center gap-2.5 mb-1">
                    <span className="w-2.5 h-6 bg-purple-500 rounded-full"></span>
                    <h3 className="text-xl font-gaming font-bold text-white flex items-center gap-2">
                      Gerador Automático de Confrontos
                      <span className="bg-purple-500/20 text-purple-300 border border-purple-500/40 text-[10px] font-mono px-2 py-0.5 rounded-full uppercase tracking-wider font-bold">
                        ⚡ Automático
                      </span>
                    </h3>
                  </div>
                  <p className="text-xs text-slate-400">
                    Gere instantaneamente toda a tabela de confrontos entre os <strong>{currentChampTeams.length} times</strong> com 1 clique.
                  </p>
                </div>

                {/* Atalhos Rápidos com 1 Clique */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={handleCreateAllTournamentTables}
                    disabled={isGeneratingMatches}
                    className="bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold px-4 py-2 rounded-xl text-xs shadow-lg shadow-purple-600/30 transition-all flex items-center gap-1.5"
                    title="Cria automaticamente a Tabela da Fase de Grupos + Tabela dos Playoffs / Mata-mata"
                  >
                    <span>⚡</span> 1-Click: Criar Todas as Tabelas (Grupos + Playoffs)
                  </button>
                  <button
                    onClick={() => handleExecuteAutoGeneration('round_robin', 'MD1')}
                    disabled={isGeneratingMatches}
                    className="bg-slate-800 hover:bg-purple-600 hover:text-white text-purple-300 border border-purple-500/30 px-3 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow"
                  >
                    <span>🌐</span> Grupos MD1
                  </button>
                  <button
                    onClick={() => handleExecuteAutoGeneration('round_robin', 'MD3')}
                    disabled={isGeneratingMatches}
                    className="bg-slate-800 hover:bg-purple-600 hover:text-white text-purple-300 border border-purple-500/30 px-3 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow"
                  >
                    <span>🌐</span> Grupos MD3
                  </button>
                  <button
                    onClick={() => handleExecuteAutoGeneration('playoffs', 'MD3')}
                    disabled={isGeneratingMatches}
                    className="bg-slate-800 hover:bg-purple-600 hover:text-white text-purple-300 border border-purple-500/30 px-3 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow"
                  >
                    <span>🏆</span> Mata-Mata
                  </button>
                </div>
              </div>

              {/* Opções e Configurações da Geração */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* 1. Formato da Partida */}
                <div className="space-y-2">
                  <label className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">
                    1. Formato dos Confrontos
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['MD1', 'MD3', 'MD5'] as MatchFormat[]).map(fmt => (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => setAutoGenFormat(fmt)}
                        className={`py-3 px-2 rounded-xl text-xs font-bold transition-all border ${
                          autoGenFormat === fmt
                            ? 'bg-purple-600 text-white border-purple-400 shadow-lg shadow-purple-600/30'
                            : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white hover:border-slate-700'
                        }`}
                      >
                        {fmt}
                        <span className="block text-[9px] font-normal opacity-80 mt-0.5">
                          {fmt === 'MD1' ? '1 Mapa' : fmt === 'MD3' ? 'Melhor de 3' : 'Melhor de 5'}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* 2. Tipo de Estrutura */}
                <div className="space-y-2">
                  <label className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">
                    2. Estrutura do Torneio
                  </label>
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => {
                        setAutoGenType('round_robin');
                        setAutoGenStagePrefix('Fase de Grupos');
                      }}
                      className={`w-full text-left p-3 rounded-xl border text-xs transition-all flex items-center justify-between ${
                        autoGenType === 'round_robin'
                          ? 'bg-purple-950/40 border-purple-500 text-white'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <div>
                        <strong className="block font-bold">🌐 Todos contra Todos (Round-Robin)</strong>
                        <span className="text-[10px] opacity-75">Todos os times se enfrentam em rodadas</span>
                      </div>
                      <span className="text-[10px] font-mono font-bold bg-slate-800 px-2 py-0.5 rounded text-purple-300">
                        Grupos
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setAutoGenType('playoffs');
                        setAutoGenStagePrefix('Playoffs');
                      }}
                      className={`w-full text-left p-3 rounded-xl border text-xs transition-all flex items-center justify-between ${
                        autoGenType === 'playoffs'
                          ? 'bg-purple-950/40 border-purple-500 text-white'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <div>
                        <strong className="block font-bold">🏆 Chave Eliminatória (Mata-Mata)</strong>
                        <span className="text-[10px] opacity-75">Semifinais, Grande Final e Disputa 3º Lugar</span>
                      </div>
                      <span className="text-[10px] font-mono font-bold bg-slate-800 px-2 py-0.5 rounded text-purple-300">
                        Playoffs
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setAutoGenType('random_draw');
                        setAutoGenStagePrefix('Rodada 1');
                      }}
                      className={`w-full text-left p-3 rounded-xl border text-xs transition-all flex items-center justify-between ${
                        autoGenType === 'random_draw'
                          ? 'bg-purple-950/40 border-purple-500 text-white'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <div>
                        <strong className="block font-bold">🎲 Sorteio Rápido de Rodada (1x1)</strong>
                        <span className="text-[10px] opacity-75">Emparelhamento aleatório entre os times</span>
                      </div>
                      <span className="text-[10px] font-mono font-bold bg-slate-800 px-2 py-0.5 rounded text-purple-300">
                        Sorteio
                      </span>
                    </button>
                  </div>
                </div>

                {/* 3. Opções Avançadas e Nome da Fase */}
                <div className="space-y-4">
                  <label className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">
                    3. Detalhes da Geração
                  </label>

                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1">Prefixo / Nome da Etapa:</label>
                    <input
                      type="text"
                      value={autoGenStagePrefix}
                      onChange={(e) => setAutoGenStagePrefix(e.target.value)}
                      placeholder="Ex: Fase de Grupos, Classificatória..."
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-200 outline-none focus:border-purple-500"
                    />
                  </div>

                  {autoGenType === 'round_robin' && (
                    <label className="flex items-center gap-2 cursor-pointer bg-slate-950/60 p-2.5 rounded-xl border border-slate-800">
                      <input
                        type="checkbox"
                        checked={autoGenIncludeReturn}
                        onChange={(e) => setAutoGenIncludeReturn(e.target.checked)}
                        className="rounded border-slate-700 text-purple-600 focus:ring-0 w-4 h-4"
                      />
                      <span className="text-xs text-slate-300">
                        Incluir Turno e Returno (Jogos de Ida e Volta)
                      </span>
                    </label>
                  )}

                  <label className="flex items-start gap-2 cursor-pointer bg-slate-950/60 p-2.5 rounded-xl border border-slate-800">
                    <input
                      type="checkbox"
                      checked={autoGenReplaceUnfinished}
                      onChange={(e) => setAutoGenReplaceUnfinished(e.target.checked)}
                      className="rounded border-slate-700 text-purple-600 focus:ring-0 w-4 h-4 mt-0.5"
                    />
                    <div>
                      <span className="text-xs text-slate-300 font-bold block">
                        Substituir confrontos agendados anteriores
                      </span>
                      <span className="text-[10px] text-slate-500 block">
                        Evita duplicações. Partidas já finalizadas com placar NUNCA são apagadas.
                      </span>
                    </div>
                  </label>
                </div>
              </div>

              {/* Prévia dos Confrontos Calculados */}
              <div className="pt-4 border-t border-slate-800/80">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-300 uppercase tracking-wider">
                      Prévia dos Confrontos Calculados:
                    </span>
                    <span className="bg-purple-600/20 text-purple-300 font-mono text-xs px-2.5 py-0.5 rounded-full font-bold">
                      {computedAutoMatches.length} partidas geradas
                    </span>
                  </div>

                  <span className="text-[11px] text-slate-500">
                    {currentChampTeams.length} times envolvidos
                  </span>
                </div>

                {computedAutoMatches.length === 0 ? (
                  <p className="text-xs text-slate-500 italic py-4 text-center">
                    Nenhum confronto pôde ser calculado para os parâmetros selecionados.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-60 overflow-y-auto pr-1">
                    {computedAutoMatches.map((m, idx) => (
                      <div
                        key={idx}
                        className="bg-slate-950/80 border border-slate-800 p-3 rounded-2xl flex items-center justify-between text-xs hover:border-slate-700 transition-all"
                      >
                        <div className="flex-1 min-w-0 pr-2">
                          <div className="flex items-center gap-1.5 mb-1">
                            <span className="text-[9px] font-mono text-slate-400 font-bold bg-slate-900 px-1.5 py-0.5 rounded">
                              #{idx + 1}
                            </span>
                            <span className="text-[10px] text-purple-300 font-semibold truncate">
                              {m.stage}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 font-bold text-slate-200">
                            <span className="text-purple-400">[{m.team1.tag}]</span>
                            <span className="truncate">{m.team1.name}</span>
                            <span className="text-slate-600 font-normal mx-0.5">x</span>
                            <span className="text-purple-400">[{m.team2.tag}]</span>
                            <span className="truncate">{m.team2.name}</span>
                          </div>
                        </div>

                        <span className="bg-purple-950/80 border border-purple-800 text-purple-300 font-mono text-[10px] font-bold px-2 py-0.5 rounded whitespace-nowrap">
                          {m.format}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Botão Principal de Confirmação */}
              <div className="pt-2 flex flex-col sm:flex-row items-center gap-4">
                <button
                  type="button"
                  onClick={() => handleExecuteAutoGeneration()}
                  disabled={isGeneratingMatches || computedAutoMatches.length === 0}
                  className="w-full sm:w-auto flex-1 bg-gradient-to-r from-purple-600 via-indigo-600 to-purple-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold py-4 px-8 rounded-2xl text-sm shadow-xl shadow-purple-600/30 transition-all flex items-center justify-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {isGeneratingMatches ? (
                    <>
                      <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                      <span>Gerando Confrontos Automaticamente...</span>
                    </>
                  ) : (
                    <>
                      <span className="text-lg">⚡</span>
                      <span>Criar Todos os {computedAutoMatches.length} Confrontos Automaticamente ({autoGenFormat})</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setShowManualMatchForm(!showManualMatchForm)}
                  className="text-xs text-slate-400 hover:text-white px-3 py-2 font-bold underline transition-colors"
                >
                  {showManualMatchForm ? 'Ocultar Criação Manual' : '➕ Criar Confronto Manualmente (Avulso)'}
                </button>
              </div>
            </div>
          )}

          {/* FORMULÁRIO MANUAL RETRÁTIL (Opcional para criar confronto avulso) */}
          {showManualMatchForm && (
            <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl shadow-xl animate-in slide-in-from-top-4">
              <h4 className="text-sm font-gaming font-bold text-slate-200 mb-4 flex items-center gap-2">
                <span className="w-2 h-4 bg-purple-500 rounded-full"></span>
                Criar Confronto Avulso Manualmente
              </h4>

              <form onSubmit={handleCreateMatch} className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
                <div>
                  <label className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block mb-1">
                    Time 1
                  </label>
                  <select
                    required
                    value={matchTeam1Id}
                    onChange={(e) => setMatchTeam1Id(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-xs text-slate-200 outline-none focus:border-purple-500"
                  >
                    <option value="">Selecione o Time 1...</option>
                    {currentChampTeams.map(t => (
                      <option key={t.id} value={t.id}>{t.name} [{t.tag}]</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block mb-1">
                    Time 2
                  </label>
                  <select
                    required
                    value={matchTeam2Id}
                    onChange={(e) => setMatchTeam2Id(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-xs text-slate-200 outline-none focus:border-purple-500"
                  >
                    <option value="">Selecione o Time 2...</option>
                    {currentChampTeams
                      .filter(t => t.id !== matchTeam1Id)
                      .map(t => (
                        <option key={t.id} value={t.id}>{t.name} [{t.tag}]</option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block mb-1">
                    Modelo da Partida
                  </label>
                  <select
                    value={matchFormat}
                    onChange={(e) => setMatchFormat(e.target.value as MatchFormat)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-xs text-slate-200 font-bold outline-none focus:border-purple-500"
                  >
                    <option value="MD1">MD1 (Melhor de 1)</option>
                    <option value="MD3">MD3 (Melhor de 3)</option>
                    <option value="MD5">MD5 (Melhor de 5)</option>
                  </select>
                </div>

                <div>
                  <label className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block mb-1">
                    Etapa / Fase
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Ex: Grande Final, Semifinal..."
                      value={matchStage}
                      onChange={(e) => setMatchStage(e.target.value)}
                      className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-xs text-slate-200 outline-none focus:border-purple-500"
                    />
                    <button
                      type="submit"
                      className="bg-purple-600 hover:bg-purple-500 text-white font-bold px-4 py-2.5 rounded-xl text-xs shadow-lg shadow-purple-600/20 whitespace-nowrap"
                    >
                      Criar
                    </button>
                  </div>
                </div>
              </form>
            </div>
          )}

          {/* LISTA DE PARTIDAS CADASTRADAS NO CAMPEONATO */}
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 md:p-8 shadow-xl">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
              <div>
                <h3 className="text-xl font-gaming font-bold text-white flex items-center gap-2">
                  <span>Partidas Cadastradas no Campeonato</span>
                  <span className="text-xs text-purple-400 font-mono font-bold bg-slate-800 px-2 py-0.5 rounded">
                    Total: {currentChampMatches.length}
                  </span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Partidas disponíveis para receberem prints de placar da IA ou consulta.
                </p>
              </div>

              {/* Ações e Filtros */}
              <div className="flex flex-wrap items-center gap-2">
                {/* Filtro por Etapa */}
                {Array.from(new Set(currentChampMatches.map(m => m.stage || 'Geral'))).length > 1 && (
                  <select
                    value={matchStageFilter}
                    onChange={(e) => setMatchStageFilter(e.target.value)}
                    className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-200 outline-none focus:border-purple-500 font-bold"
                  >
                    <option value="all">Todas as Fases</option>
                    {Array.from(new Set(currentChampMatches.map(m => m.stage || 'Geral'))).map(stg => (
                      <option key={stg} value={stg}>{stg}</option>
                    ))}
                  </select>
                )}

                {/* Busca rápida */}
                <input
                  type="text"
                  placeholder="Buscar time ou fase..."
                  value={matchSearchQuery}
                  onChange={(e) => setMatchSearchQuery(e.target.value)}
                  className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-200 outline-none focus:border-purple-500 w-44"
                />

                {/* Limpar Partidas Agendadas */}
                {currentChampMatches.some(m => m.status !== 'finished' && (!m.maps || m.maps.length === 0)) && (
                  <button
                    onClick={handleClearScheduledMatches}
                    className="bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 text-xs font-bold px-3 py-2 rounded-xl transition-all flex items-center gap-1.5"
                    title="Excluir apenas partidas que ainda não possuem resultados computados"
                  >
                    <span>🗑️</span> Limpar Agendadas ({currentChampMatches.filter(m => m.status !== 'finished' && (!m.maps || m.maps.length === 0)).length})
                  </button>
                )}
              </div>
            </div>

            {/* Listagem das Partidas */}
            <div className="space-y-3">
              {currentChampMatches.length === 0 ? (
                <div className="text-center py-12 bg-slate-950/40 rounded-2xl border border-dashed border-slate-800">
                  <span className="text-3xl block mb-2">⚔️</span>
                  <p className="text-xs text-slate-400 font-bold">
                    Nenhuma partida cadastrada neste campeonato ainda.
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Use o Gerador Automático acima para criar todos os confrontos em segundos.
                  </p>
                </div>
              ) : (
                currentChampMatches
                  .filter(m => {
                    if (matchStageFilter !== 'all' && (m.stage || 'Geral') !== matchStageFilter) return false;
                    if (matchSearchQuery.trim()) {
                      const q = matchSearchQuery.toLowerCase();
                      const t1 = currentChampTeams.find(t => t.id === m.team1Id);
                      const t2 = currentChampTeams.find(t => t.id === m.team2Id);
                      const t1Match = t1 && (t1.name.toLowerCase().includes(q) || t1.tag.toLowerCase().includes(q));
                      const t2Match = t2 && (t2.name.toLowerCase().includes(q) || t2.tag.toLowerCase().includes(q));
                      const stageMatch = m.stage?.toLowerCase().includes(q);
                      if (!t1Match && !t2Match && !stageMatch) return false;
                    }
                    return true;
                  })
                  .map(m => {
                    const t1 = currentChampTeams.find(t => t.id === m.team1Id);
                    const t2 = currentChampTeams.find(t => t.id === m.team2Id);
                    const isFinished = m.status === 'finished' || (m.maps && m.maps.length > 0);

                    return (
                      <div
                        key={m.id}
                        className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:border-slate-700 transition-all"
                      >
                        <div className="flex items-center gap-3 flex-wrap">
                          <span className="px-2.5 py-1 rounded bg-slate-800 text-[10px] font-bold text-slate-300 uppercase">
                            {m.stage}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-purple-950/80 text-purple-300 text-[10px] font-mono font-bold border border-purple-800/60">
                            {m.format}
                          </span>
                          <span
                            className={`text-[9px] font-bold uppercase px-2 py-0.5 rounded ${
                              isFinished ? 'bg-emerald-500/20 text-emerald-400' : 'bg-slate-800 text-slate-400'
                            }`}
                          >
                            {isFinished ? 'Finalizada' : 'Agendada'}
                          </span>

                          <div className="text-sm font-bold text-white flex items-center gap-2">
                            <span className="text-purple-400 text-xs">[{t1?.tag || 'T1'}]</span>
                            <span>{t1?.name || 'Time 1'}</span>
                            <span className="bg-slate-900 border border-slate-800 px-2 py-0.5 rounded text-xs text-slate-300 font-mono">
                              {m.team1Score}
                            </span>
                            <span className="text-slate-600 text-xs mx-1">X</span>
                            <span className="bg-slate-900 border border-slate-800 px-2 py-0.5 rounded text-xs text-slate-300 font-mono">
                              {m.team2Score}
                            </span>
                            <span className="text-purple-400 text-xs">[{t2?.tag || 'T2'}]</span>
                            <span>{t2?.name || 'Time 2'}</span>
                          </div>

                          {m.maps && m.maps.length > 0 && (
                            <span className="text-[10px] text-slate-400 bg-slate-900 px-2 py-0.5 rounded border border-slate-800">
                              {m.maps.length} {m.maps.length === 1 ? 'mapa jogado' : 'mapas jogados'}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 self-end md:self-auto">
                          <button
                            onClick={() => {
                              setFeedMatchId(m.id);
                              setFeedMapNumber(m.maps ? m.maps.length + 1 : 1);
                              setActiveTab('feed_print');
                            }}
                            className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold px-3 py-1.5 rounded-xl flex items-center gap-1.5 shadow transition-all"
                          >
                            <span>📸</span> Alimentar com Print
                          </button>

                          <button
                            onClick={() => setDeleteConfirm({ 
                              type: 'match', 
                              id: m.id, 
                              name: `${t1?.name || 'Time 1'} vs ${t2?.name || 'Time 2'} (${m.stage})` 
                            })}
                            className="text-rose-500 hover:text-rose-400 p-2 rounded-xl hover:bg-rose-500/10 transition-colors"
                            title="Excluir Partida"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path>
                            </svg>
                          </button>
                        </div>
                      </div>
                    );
                  })
              )}
            </div>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------- */}
      {/* TAB 4: ALIMENTAR COM PRINT (IA) */}
      {/* ---------------------------------------------------- */}
      {activeTab === 'feed_print' && (
        <div className="space-y-8">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 md:p-8 shadow-2xl relative overflow-hidden">
            {feedSuccess && (
              <div className="mb-6 p-4 rounded-2xl bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 flex items-center justify-between animate-in zoom-in-95">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-emerald-500/20 flex items-center justify-center text-emerald-400 font-bold">✓</div>
                  <div>
                    <h4 className="font-bold text-sm">Partida atualizada com sucesso!</h4>
                    <p className="text-xs text-emerald-400/80">O mapa foi computado na série e as estatísticas dos jogadores atualizadas.</p>
                  </div>
                </div>
                <button
                  onClick={() => onSetView('championship_detail')}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs px-4 py-2 rounded-xl"
                >
                  Ver no Campeonato
                </button>
              </div>
            )}

            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
              <div>
                <h3 className="text-xl font-gaming font-bold text-emerald-400 flex items-center gap-2">
                  <span className="w-2 h-6 bg-emerald-500 rounded-full"></span>
                  Alimentar Partida via Imagem (Print do Placar)
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Envie a captura de tela do placar final de CS (Mirage, Inferno, Nuke, etc.) para que a IA extraia os dados e alimente a partida.
                </p>
              </div>

              {/* Seletor de Partida */}
              <div className="flex items-center gap-3">
                <div>
                  <label className="text-[10px] text-slate-400 font-bold uppercase block mb-1">Partida Destino</label>
                  <select
                    value={feedMatchId}
                    onChange={(e) => {
                      setFeedMatchId(e.target.value);
                      const m = matches.find(item => item.id === e.target.value);
                      if (m) setFeedMapNumber(m.maps.length + 1);
                    }}
                    className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-200 outline-none focus:border-emerald-500 font-bold"
                  >
                    <option value="">Selecione a partida...</option>
                    {currentChampMatches.map(m => {
                      const t1 = currentChampTeams.find(t => t.id === m.team1Id);
                      const t2 = currentChampTeams.find(t => t.id === m.team2Id);
                      return (
                        <option key={m.id} value={m.id}>
                          {m.stage}: {t1?.name} vs {t2?.name} ({m.format})
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label className="text-[10px] text-slate-400 font-bold uppercase block mb-1">Número do Mapa</label>
                  <select
                    value={feedMapNumber}
                    onChange={(e) => setFeedMapNumber(parseInt(e.target.value) || 1)}
                    className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-200 outline-none focus:border-emerald-500 font-bold"
                  >
                    <option value={1}>Mapa 1</option>
                    <option value={2}>Mapa 2</option>
                    <option value={3}>Mapa 3</option>
                    <option value={4}>Mapa 4</option>
                    <option value={5}>Mapa 5</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Upload Area */}
            <div className="border-2 border-dashed border-slate-700 rounded-2xl p-8 text-center hover:bg-slate-800/40 transition-colors cursor-pointer relative mb-6">
              <input
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                ref={fileInputRef}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
              />

              {isExtracting ? (
                <div className="flex flex-col items-center">
                  <div className="w-10 h-10 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mb-3"></div>
                  <p className="text-emerald-400 font-bold text-sm">Analisando imagem com IA do Gemini...</p>
                  <p className="text-slate-500 text-xs mt-1">Extraindo mapa, placar dos times e estatísticas de cada jogador...</p>
                </div>
              ) : imagePreview ? (
                <div className="flex flex-col items-center">
                  <img src={imagePreview} alt="Preview do Placar" className="max-h-56 rounded-xl mb-3 shadow-lg" />
                  <p className="text-slate-400 text-xs">Clique para trocar a imagem</p>
                </div>
              ) : (
                <div className="flex flex-col items-center">
                  <svg className="w-12 h-12 text-slate-500 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"></path>
                  </svg>
                  <p className="text-slate-200 font-bold text-sm mb-1">Arraste ou clique para enviar o print do placar</p>
                  <p className="text-slate-500 text-xs">A imagem será analisada automaticamente pelo Gemini</p>
                </div>
              )}
            </div>

            {/* Extracted Data Review */}
            {extractedData && (
              <div className="bg-slate-950 border border-emerald-500/30 rounded-2xl p-6 space-y-6 animate-in slide-in-from-bottom-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-4">
                  <div>
                    <h4 className="text-base font-bold text-emerald-400">Dados Extraídos pela IA</h4>
                    <p className="text-xs text-slate-500">Revise os valores antes de salvar.</p>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-slate-500 uppercase font-bold">Mapa:</span>
                      <input
                        type="text"
                        value={extractedData.map}
                        onChange={(e) => setExtractedData({ ...extractedData, map: e.target.value })}
                        className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-xs text-purple-300 font-bold outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* Scoreboard Preview */}
                <div className="flex items-center justify-center gap-4 bg-slate-900 p-4 rounded-xl border border-slate-800">
                  <div className="text-right">
                    <span className="text-xs font-bold text-slate-300 block mb-1">{extractedData.team1Name || 'Time 1'}</span>
                    <input
                      type="number"
                      value={extractedData.team1Score}
                      onChange={(e) => setExtractedData({ ...extractedData, team1Score: parseInt(e.target.value) || 0 })}
                      className="w-16 bg-slate-950 border border-slate-700 rounded-lg p-2 text-center text-xl font-gaming font-bold text-emerald-400 outline-none"
                    />
                  </div>

                  <span className="text-slate-600 font-bold text-xl">X</span>

                  <div className="text-left">
                    <span className="text-xs font-bold text-slate-300 block mb-1">{extractedData.team2Name || 'Time 2'}</span>
                    <input
                      type="number"
                      value={extractedData.team2Score}
                      onChange={(e) => setExtractedData({ ...extractedData, team2Score: parseInt(e.target.value) || 0 })}
                      className="w-16 bg-slate-950 border border-slate-700 rounded-lg p-2 text-center text-xl font-gaming font-bold text-rose-400 outline-none"
                    />
                  </div>
                </div>

                {/* Players Table */}
                <div className="space-y-2">
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">Jogadores Identificados:</span>
                  <div className="space-y-2">
                    {extractedData.players.map((p, i) => (
                      <div key={i} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900 p-3 rounded-xl border border-slate-800 text-xs">
                        <div className="flex items-center gap-3">
                          <span className="font-bold text-slate-200">{p.nick}</span>
                          <select
                            value={p.team}
                            onChange={(e) => handleEditExtractedStat(i, 'team', e.target.value)}
                            className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-[10px] text-slate-300 outline-none"
                          >
                            <option value="team1">Time 1</option>
                            <option value="team2">Time 2</option>
                          </select>
                        </div>

                        <div className="flex items-center gap-2 font-mono">
                          <div className="flex flex-col items-center">
                            <span className="text-[8px] text-slate-500">K</span>
                            <input
                              type="number"
                              value={p.kills}
                              onChange={(e) => handleEditExtractedStat(i, 'kills', parseInt(e.target.value) || 0)}
                              className="w-10 bg-slate-950 border border-slate-700 rounded text-center text-emerald-400 py-1"
                            />
                          </div>
                          <div className="flex flex-col items-center">
                            <span className="text-[8px] text-slate-500">D</span>
                            <input
                              type="number"
                              value={p.deaths}
                              onChange={(e) => handleEditExtractedStat(i, 'deaths', parseInt(e.target.value) || 0)}
                              className="w-10 bg-slate-950 border border-slate-700 rounded text-center text-rose-400 py-1"
                            />
                          </div>
                          <div className="flex flex-col items-center">
                            <span className="text-[8px] text-slate-500">A</span>
                            <input
                              type="number"
                              value={p.assists}
                              onChange={(e) => handleEditExtractedStat(i, 'assists', parseInt(e.target.value) || 0)}
                              className="w-10 bg-slate-950 border border-slate-700 rounded text-center text-sky-400 py-1"
                            />
                          </div>
                          <div className="flex flex-col items-center">
                            <span className="text-[8px] text-slate-500">DMG</span>
                            <input
                              type="number"
                              value={p.damage}
                              onChange={(e) => handleEditExtractedStat(i, 'damage', parseInt(e.target.value) || 0)}
                              className="w-14 bg-slate-950 border border-slate-700 rounded text-center text-amber-400 py-1"
                            />
                          </div>
                          <div className="flex flex-col items-center">
                            <span className="text-[8px] text-slate-500">%HS</span>
                            <input
                              type="number"
                              value={p.hsPercent}
                              onChange={(e) => handleEditExtractedStat(i, 'hsPercent', parseInt(e.target.value) || 0)}
                              className="w-10 bg-slate-950 border border-slate-700 rounded text-center text-purple-400 py-1"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Save Button */}
                <div className="flex justify-end gap-3 pt-4 border-t border-slate-800">
                  <button
                    onClick={() => {
                      setExtractedData(null);
                      setImagePreview(null);
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    className="px-5 py-2.5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-300"
                  >
                    Descartar
                  </button>

                  <button
                    onClick={handleSaveExtractedMatch}
                    disabled={isSaving || !feedMatchId}
                    className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs px-6 py-2.5 rounded-xl shadow-lg shadow-emerald-600/20 flex items-center gap-2"
                  >
                    {isSaving ? 'Salvando...' : '✓ Salvar e Atualizar Partida'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ---------------------------------------------------- */}
      {/* TAB 5: JOGADORES GLOBAIS */}
      {/* ---------------------------------------------------- */}
      {activeTab === 'players' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <section className="bg-slate-900 border border-slate-800 p-6 md:p-8 rounded-3xl shadow-xl">
            <h3 className="text-xl font-gaming font-bold text-blue-400 mb-6 flex items-center gap-2">
              <span className="w-2 h-6 bg-blue-500 rounded-full"></span>
              {editingPlayerId ? '✏️ Editar Jogador' : '➕ Cadastrar Jogador no Sistema'}
            </h3>

            <div className="space-y-4">
              <div>
                <label className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block mb-1">
                  Nick do Jogador
                </label>
                <input
                  type="text"
                  placeholder="Nick do jogador..."
                  value={newPlayerNick}
                  onChange={(e) => setNewPlayerNick(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-sm text-slate-100 outline-none focus:border-blue-500 shadow-inner"
                />
              </div>

              <div>
                <label className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block mb-1">
                  Link do Perfil Steam (Opcional)
                </label>
                <input
                  type="text"
                  placeholder="https://steamcommunity.com/id/exemplo"
                  value={newPlayerSteamUrl}
                  onChange={(e) => setNewPlayerSteamUrl(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-2.5 text-xs text-slate-300 outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block mb-1">
                  URL da Foto de Perfil (Opcional)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="https://exemplo.com/foto.jpg"
                    value={newPlayerAvatarUrl}
                    onChange={(e) => setNewPlayerAvatarUrl(e.target.value)}
                    className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-4 py-2.5 text-xs text-slate-300 outline-none focus:border-blue-500"
                  />
                  {newPlayerAvatarUrl && (
                    <div className="w-10 h-10 rounded-full overflow-hidden bg-slate-800 border border-slate-700 flex-shrink-0">
                      <img src={newPlayerAvatarUrl} alt="Preview" className="w-full h-full object-cover" />
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-2">
                {editingPlayerId ? (
                  <div className="flex gap-2">
                    <button
                      onClick={handleSavePlayerEdit}
                      disabled={isPlayerSaving || !newPlayerNick.trim()}
                      className="flex-1 bg-amber-600 hover:bg-amber-500 text-white font-bold py-3 rounded-xl text-xs shadow-lg"
                    >
                      Salvar Alterações
                    </button>
                    <button
                      onClick={() => {
                        setEditingPlayerId(null);
                        setNewPlayerNick('');
                        setNewPlayerSteamUrl('');
                        setNewPlayerAvatarUrl('');
                      }}
                      className="bg-slate-800 text-slate-300 px-4 py-3 rounded-xl text-xs font-bold"
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={handleAddPlayerSubmit}
                    disabled={isPlayerSaving || !newPlayerNick.trim()}
                    className="w-full bg-blue-600 hover:bg-blue-500 text-white font-bold py-3 rounded-xl text-xs shadow-lg shadow-blue-600/20"
                  >
                    Adicionar Jogador
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Lista de Jogadores */}
          <section className="bg-slate-900 border border-slate-800 p-6 md:p-8 rounded-3xl shadow-xl">
            <h3 className="text-xl font-gaming font-bold text-white mb-6">
              Jogadores no Sistema ({players.length})
            </h3>

            <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
              {players.map(p => (
                <div
                  key={p.id}
                  className="flex items-center justify-between p-3 rounded-xl bg-slate-950/70 border border-slate-800"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full overflow-hidden bg-slate-800 border border-slate-700 flex-shrink-0">
                      <img src={getPlayerAvatar(p.avatarUrl)} alt={p.nick} className="w-full h-full object-cover" />
                    </div>
                    <div>
                      <span className="font-bold text-slate-200 text-sm block">{p.nick}</span>
                      {p.steamUrl && (
                        <span className="text-[10px] text-slate-500 font-mono truncate block max-w-xs">{p.steamUrl}</span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => startEditingPlayer(p)}
                      className="p-1.5 text-blue-400 hover:bg-blue-500/10 rounded-lg"
                      title="Editar"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"></path>
                      </svg>
                    </button>
                    <button
                      onClick={() => setDeleteConfirm({ type: 'player', id: p.id, name: p.nick })}
                      className="p-1.5 text-rose-400 hover:bg-rose-500/10 rounded-lg"
                      title="Excluir Jogador"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path>
                      </svg>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* ---------------------------------------------------- */}
      {/* TAB 6: CONEXÃO NUVEM & CRIAÇÃO DE TODAS AS TABELAS */}
      {/* ---------------------------------------------------- */}
      {activeTab === 'cloud' && (
        <div className="max-w-4xl mx-auto space-y-8 animate-in fade-in duration-300">
          {/* Mensagem de Feedback de Ações na Nuvem */}
          {cloudActionMessage && (
            <div className={`p-4 rounded-2xl border flex items-center justify-between animate-in zoom-in-95 ${
              cloudActionMessage.type === 'success'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
            }`}>
              <div className="flex items-center gap-3">
                <span className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm ${
                  cloudActionMessage.type === 'success' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'
                }`}>
                  {cloudActionMessage.type === 'success' ? '✓' : '⚠️'}
                </span>
                <span className="text-xs font-bold">{cloudActionMessage.text}</span>
              </div>
              <button
                onClick={() => setCloudActionMessage(null)}
                className="text-xs opacity-75 hover:opacity-100 font-bold px-2 py-1"
              >
                ✕
              </button>
            </div>
          )}

          {/* Banner Principal de Criação de Tabelas */}
          <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-purple-950/40 border border-purple-500/30 rounded-3xl p-6 md:p-8 shadow-2xl relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-purple-500 via-blue-500 to-emerald-500"></div>

            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-6">
              <div>
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-500/10 border border-purple-500/30 text-purple-400 text-xs font-bold uppercase tracking-wider mb-2">
                  <span>🛠️</span> Banco de Dados & Tabelas do Sistema
                </div>
                <h3 className="text-2xl font-gaming font-bold text-white flex items-center gap-3">
                  Criar Todas as Tabelas no Banco de Dados
                </h3>
                <p className="text-xs text-slate-300 mt-1 max-w-2xl leading-relaxed">
                  Para sincronizar jogadores, times, campeonatos e confrontos na nuvem, o Supabase precisa conter as <strong>7 tabelas oficiais</strong> do sistema com suas respectivas colunas, tipos e regras de permissão.
                </p>
              </div>

              {/* Botão Copiar SQL Principal */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopySqlScript}
                  className={`px-5 py-3 rounded-2xl font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-lg ${
                    copiedSqlSuccess
                      ? 'bg-emerald-600 text-white shadow-emerald-600/30'
                      : 'bg-purple-600 hover:bg-purple-500 text-white shadow-purple-600/30'
                  }`}
                >
                  <span>{copiedSqlSuccess ? '✓' : '📋'}</span>
                  <span>{copiedSqlSuccess ? 'Script SQL Copiado!' : 'Copiar Script de Todas as Tabelas'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleCheckTables}
                  disabled={isCheckingTables}
                  className="px-4 py-3 rounded-2xl font-bold text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 flex items-center justify-center gap-2 transition-all"
                >
                  <span>{isCheckingTables ? '⏳' : '🔍'}</span>
                  <span>{isCheckingTables ? 'Verificando...' : 'Testar Conexão das Tabelas'}</span>
                </button>
              </div>
            </div>

            {/* Passo a Passo Rápido */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
              <div className="bg-slate-950/70 border border-slate-800/80 p-4 rounded-2xl">
                <div className="flex items-center gap-2 text-purple-400 font-bold text-xs mb-1">
                  <span className="w-5 h-5 rounded-full bg-purple-500/20 flex items-center justify-center text-[10px]">1</span>
                  Copie o Script SQL
                </div>
                <p className="text-[11px] text-slate-400 leading-normal">
                  Clique no botão roxo acima para copiar o script completo que cria as 7 tabelas com políticas RLS.
                </p>
              </div>

              <div className="bg-slate-950/70 border border-slate-800/80 p-4 rounded-2xl">
                <div className="flex items-center gap-2 text-blue-400 font-bold text-xs mb-1">
                  <span className="w-5 h-5 rounded-full bg-blue-500/20 flex items-center justify-center text-[10px]">2</span>
                  Abra o SQL Editor no Supabase
                </div>
                <p className="text-[11px] text-slate-400 leading-normal">
                  Acesse seu painel no Supabase, clique em <strong>SQL Editor</strong> no menu lateral e crie uma <strong>New Query</strong>.
                </p>
              </div>

              <div className="bg-slate-950/70 border border-slate-800/80 p-4 rounded-2xl">
                <div className="flex items-center gap-2 text-emerald-400 font-bold text-xs mb-1">
                  <span className="w-5 h-5 rounded-full bg-emerald-500/20 flex items-center justify-center text-[10px]">3</span>
                  Cole e Clique em RUN
                </div>
                <p className="text-[11px] text-slate-400 leading-normal">
                  Cole o código e execute. Todas as tabelas serão criadas instantaneamente em menos de 2 segundos!
                </p>
              </div>
            </div>

            {/* Painel de Status das 7 Tabelas */}
            <div className="bg-slate-950/90 border border-slate-800 p-5 rounded-2xl">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                <div>
                  <h4 className="text-xs font-bold text-slate-200 uppercase tracking-wider flex items-center gap-2">
                    <span>📊</span> Status das 7 Tabelas do Sistema no Supabase:
                  </h4>
                  <span className="text-[11px] text-slate-500">
                    {tableHealthStatus
                      ? 'Diagnóstico em tempo real via API Supabase REST'
                      : 'Clique em "Testar Conexão das Tabelas" para verificar cada uma.'}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSeedCloudTables}
                    disabled={isSeedingTables}
                    className="bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5"
                  >
                    <span>{isSeedingTables ? '⏳' : '🚀'}</span>
                    <span>{isSeedingTables ? 'Povoando...' : 'Povoar Tabelas com Dados Atuais'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowSqlCode(!showSqlCode)}
                    className="text-xs text-slate-400 hover:text-slate-200 px-2 py-1 rounded-lg bg-slate-900 border border-slate-800"
                  >
                    {showSqlCode ? 'Ocultar SQL' : 'Visualizar SQL'}
                  </button>
                </div>
              </div>

              {/* Cards das 7 Tabelas */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                {[
                  { name: 'players', label: '1. Jogadores', desc: 'Perfis e Steam' },
                  { name: 'championships', label: '2. Campeonatos', desc: 'Torneios e Edições' },
                  { name: 'teams', label: '3. Times & Elencos', desc: 'Equipes e Lineups' },
                  { name: 'championship_matches', label: '4. Partidas & Mapas', desc: 'Confrontos MD1/3/5' },
                  { name: 'stats', label: '5. Estatísticas', desc: 'K/D, Dano e HS%' },
                  { name: 'matches', label: '6. Histórico', desc: 'Histórico de Mapas' },
                  { name: 'seasons', label: '7. Temporadas', desc: 'Compatibilidade' }
                ].map(tbl => {
                  const status = tableHealthStatus ? tableHealthStatus[tbl.name] : null;
                  const exists = status?.exists;
                  return (
                    <div
                      key={tbl.name}
                      className={`p-3 rounded-xl border transition-all ${
                        tableHealthStatus
                          ? exists
                            ? 'bg-emerald-950/20 border-emerald-500/40 text-emerald-200'
                            : 'bg-rose-950/20 border-rose-500/40 text-rose-200'
                          : 'bg-slate-900 border-slate-800 text-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-bold text-xs truncate">{tbl.label}</span>
                        {tableHealthStatus && (
                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                            exists ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'
                          }`}>
                            {exists ? '✓ Criada' : '✕ Ausente'}
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-500 font-mono truncate">{tbl.name}</div>
                      <div className="text-[9px] text-slate-400 mt-1 truncate">{tbl.desc}</div>
                    </div>
                  );
                })}
              </div>

              {/* Código SQL Visualizável */}
              {showSqlCode && (
                <div className="mt-4 pt-4 border-t border-slate-800 animate-in fade-in">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                      Código SQL (database_schema.sql)
                    </span>
                    <button
                      type="button"
                      onClick={handleCopySqlScript}
                      className="text-xs text-purple-400 hover:underline font-bold"
                    >
                      {copiedSqlSuccess ? '✓ Copiado!' : 'Copiar'}
                    </button>
                  </div>
                  <pre className="bg-slate-950 text-slate-300 p-4 rounded-xl text-[11px] font-mono max-h-72 overflow-y-auto border border-slate-800 selection:bg-purple-600">
                    {SYSTEM_DATABASE_SCHEMA_SQL}
                  </pre>
                </div>
              )}
            </div>
          </div>

          {/* Configuração de Chaves do Supabase */}
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 md:p-8 shadow-xl space-y-6">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-gaming font-bold text-white flex items-center gap-2">
                <span className={`w-2.5 h-2.5 rounded-full ${isConnected ? 'bg-emerald-500' : 'bg-rose-500'}`}></span>
                Conexão Supabase: {isConnected ? 'Ativa' : 'Modo Offline / Local'}
              </h3>
              <span className="text-xs text-slate-500 font-mono">
                {isConnected ? 'PostgREST v1' : 'Armazenamento em cache'}
              </span>
            </div>

            <p className="text-xs text-slate-400 leading-relaxed">
              O aplicativo salva automaticamente em cache no navegador e sincroniza com a nuvem quando a URL e Chave Anon estiverem preenchidas:
            </p>

            <div className="space-y-4 bg-slate-950 p-5 rounded-2xl border border-slate-800">
              <div>
                <label className="text-[10px] text-slate-400 font-bold uppercase block mb-1">
                  Supabase URL
                </label>
                <input
                  type="text"
                  placeholder="https://seu-projeto.supabase.co"
                  value={manualUrl}
                  onChange={(e) => setManualUrl(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-2.5 text-xs text-slate-200 outline-none focus:border-purple-500 font-mono"
                />
              </div>

              <div>
                <label className="text-[10px] text-slate-400 font-bold uppercase block mb-1">
                  Supabase Anon Key (Public Key)
                </label>
                <input
                  type="password"
                  placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
                  value={manualKey}
                  onChange={(e) => setManualKey(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-2.5 text-xs text-slate-200 outline-none focus:border-purple-500 font-mono"
                />
              </div>

              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  onClick={saveManualConfig}
                  className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2.5 rounded-xl text-xs shadow-lg transition-all"
                >
                  Salvar Chaves e Reconectar
                </button>
                <button
                  type="button"
                  onClick={clearManualConfig}
                  className="bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold px-4 py-2.5 rounded-xl text-xs transition-all"
                >
                  Limpar Chaves
                </button>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-800 flex justify-between items-center">
              <span className="text-xs text-rose-400 font-bold">Zona de Perigo</span>
              <button
                type="button"
                onClick={() => setDeleteConfirm({ type: 'reset', name: 'TODOS os dados do sistema' })}
                className="bg-rose-900/30 hover:bg-rose-900/50 text-rose-400 border border-rose-800/40 text-xs font-bold px-4 py-2 rounded-xl transition-all"
              >
                Resetar Todos os Dados
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Confirmação de Exclusão */}
      {deleteConfirm && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl p-6 md:p-8 max-w-md w-full shadow-2xl relative overflow-hidden animate-in zoom-in-95">
            <div className="absolute top-0 left-0 w-full h-1.5 bg-rose-500"></div>
            
            <div className="flex items-center gap-4 mb-4">
              <div className="w-12 h-12 rounded-2xl bg-rose-500/20 text-rose-400 flex items-center justify-center text-2xl flex-shrink-0">
                ⚠️
              </div>
              <div>
                <h4 className="text-lg font-bold text-white">Confirmar Exclusão</h4>
                <p className="text-xs text-slate-400">Esta ação é irreversível.</p>
              </div>
            </div>

            <p className="text-sm text-slate-300 mb-6 bg-slate-950 p-4 rounded-xl border border-slate-800">
              Tem certeza que deseja excluir <strong className="text-rose-400">{deleteConfirm.name}</strong>?
            </p>

            <div className="flex gap-3">
              <button
                onClick={() => setDeleteConfirm(null)}
                className="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold py-3 rounded-xl text-xs transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={executeConfirmedDelete}
                className="flex-1 bg-rose-600 hover:bg-rose-500 text-white font-bold py-3 rounded-xl text-xs shadow-lg shadow-rose-600/30 transition-colors"
              >
                Sim, Excluir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminPanel;
