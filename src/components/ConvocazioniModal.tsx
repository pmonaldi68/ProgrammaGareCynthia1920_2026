import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  X,
  Lock,
  Send,
  Copy,
  Check,
  Share2,
  Users,
  Calendar,
  Clock,
  FileSpreadsheet,
  RefreshCw,
  Info,
  UserPlus,
  Trash2,
  HelpCircle,
  AlertTriangle,
  Clipboard,
  RotateCcw,
  FileText,
  Printer,
  Download,
  CheckCircle2,
  Eye,
  CheckSquare,
  Square,
  Upload,
  Save,
  ExternalLink,
  Search,
  ChevronDown,
  ChevronUp,
  Settings2,
} from 'lucide-react';
import { Partita, GiocatoreConvocato, ConvocazioneConfig } from '../types';
import { isDonBoscoGenzanoMatch } from '../utils/donBoscoUtils';
import { parseCSV } from '../services/sheetService';
import { useGoogleAuth } from '../context/GoogleAuthContext';
import { GoogleDrivePickerModal } from './GoogleDrivePickerModal';
import { createGoogleSpreadsheet } from '../services/googleSheetsService';
import { createConvocazioniGoogleDoc } from '../services/googleDocsService';
import { ConvocazioniPdfPreviewModal } from './ConvocazioniPdfPreviewModal';
import {
  DEFAULT_CONVOCAZIONI_SHEET_ID,
  DEFAULT_CONVOCAZIONI_SHEET_URL,
  loadConvocazioniConfig,
  saveConvocazioniConfig,
  loadCachedGiocatori,
  saveCachedGiocatori,
  loadCachedStaff,
  saveCachedStaff,
  loadSavedConvocatiForMatch,
  saveConvocatiForMatch,
  clearConvocatiForMatch,
  getConvocazioniHistoryStats,
  fetchGiocatoriFromSheet,
  parseCsvConvocazioni,
  deduplicateGiocatori,
  findMatchingCategory,
  isCategoryMatch,
  buildWhatsAppConvocazioniMessage,
  calculateRitrovoTimeOnly,
  extractTimeFromRitrovo,
  detectCynthiaClub,
  resolveMisterForMatch,
  saveMisterForMatch,
  isInventedMisterName,
  ConvocazioniDraft,
  saveDraftForMatch,
  loadDraftForMatch,
  clearDraftForMatch,
  downloadConvocatiCsv,
} from '../services/convocazioniService';
import {
  downloadConvocazioniPdf,
  printConvocazioniPdf,
  shareConvocazioniPdf,
  ConvocazioniPdfOptions,
} from '../utils/pdfGenerator';

interface ConvocazioniModalProps {
  isOpen: boolean;
  onClose: () => void;
  partite: Partita[];
}

type RosterViewFilter = 'all' | 'selected' | 'history';
type RightPaneTab = 'whatsapp' | 'export';
type MobileWorkspaceTab = 'roster' | 'output';

export const ConvocazioniModal: React.FC<ConvocazioniModalProps> = ({
  isOpen,
  onClose,
  partite,
}) => {
  const MAX_CONVOCATI_LIMIT = 25;

  // Sorgente Foglio Google Rose
  const [config, setConfig] = useState<ConvocazioneConfig>(loadConvocazioniConfig);
  const [isFetchingSheet, setIsFetchingSheet] = useState<boolean>(false);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [sheetSuccess, setSheetSuccess] = useState<string | null>(null);
  const [showSourceDrawer, setShowSourceDrawer] = useState<boolean>(false);
  const [showSheetGuide, setShowSheetGuide] = useState<boolean>(false);

  // Partita attiva
  const [selectedPartitaId, setSelectedPartitaId] = useState<string>(() => {
    return partite.length > 0 ? partite[0].id : '';
  });

  // Giocatori e Staff
  const [giocatori, setGiocatori] = useState<GiocatoreConvocato[]>(() => {
    const cached = loadCachedGiocatori();
    if (!cached || cached.length === 0) return [];
    const cleanList = deduplicateGiocatori(cached);
    const initialMatchId = partite.length > 0 ? partite[0].id : '';
    const initialDraft = initialMatchId ? loadDraftForMatch(initialMatchId) : null;
    const savedIds = initialDraft
      ? initialDraft.selectedPlayerIds
      : initialMatchId
      ? loadSavedConvocatiForMatch(initialMatchId)
      : null;
    if (savedIds !== null) {
      const idSet = new Set(savedIds);
      return cleanList.map((g) => ({ ...g, selezionato: idSet.has(g.id) }));
    }
    return cleanList.map((g) => ({ ...g, selezionato: false }));
  });

  const [staffMap, setStaffMap] = useState<Record<string, string>>(() => loadCachedStaff());

  // Dettagli gara e convocazione
  const [categoriaCustom, setCategoriaCustom] = useState<string>('');
  const [squadraCasaCustom, setSquadraCasaCustom] = useState<string>('');
  const [squadraOspiteCustom, setSquadraOspiteCustom] = useState<string>('');
  const [dataGaraCustom, setDataGaraCustom] = useState<string>('');
  const [oraGaraCustom, setOraGaraCustom] = useState<string>('');
  const [oraRitrovo, setOraRitrovo] = useState<string>('14:00 PRESSO IL CAMPO DI GIUOCO');
  const [ritrovoTimeByPartita, setRitrovoTimeByPartita] = useState<Record<string, string>>({});
  const [ritrovoLuogo, setRitrovoLuogo] = useState<string>('PRESSO IL CAMPO DI GIUOCO');
  const [campoCustom, setCampoCustom] = useState<string>('');
  const [indirizzoCustom, setIndirizzoCustom] = useState<string>('');
  const [linkMapsCustom, setLinkMapsCustom] = useState<string>('');
  const [noteMister, setNoteMister] = useState<string>('');
  const [misterName, setMisterName] = useState<string>('');

  // Filtri elenco giocatori
  const [searchPlayer, setSearchPlayer] = useState<string>('');
  const [filterRuolo, setFilterRuolo] = useState<string>('ALL');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('AUTO');
  const [selectedClubFilter, setSelectedClubFilter] = useState<string>('ALL');
  const [rosterViewFilter, setRosterViewFilter] = useState<RosterViewFilter>('all');
  const [convocatiLimitWarning, setConvocatiLimitWarning] = useState<string | null>(null);

  // Pannelli UI compatti
  const [isAddingPlayer, setIsAddingPlayer] = useState<boolean>(false);
  const [showNotesField, setShowNotesField] = useState<boolean>(false);
  const [rightTab, setRightTab] = useState<RightPaneTab>('whatsapp');
  const [mobileTab, setMobileTab] = useState<MobileWorkspaceTab>('roster');

  // Form nuovo atleta manuale
  const [newPlayerName, setNewPlayerName] = useState<string>('');
  const [newPlayerAnnoNascita, setNewPlayerAnnoNascita] = useState<string>('');
  const [newPlayerRuolo, setNewPlayerRuolo] = useState<string>('');
  const [newPlayerNumero, setNewPlayerNumero] = useState<string>('');
  const [newPlayerCategoria, setNewPlayerCategoria] = useState<string>('');
  const [newPlayerSquadra, setNewPlayerSquadra] = useState<string>('CYNTHIA 1920');

  // Bozza locale
  const [hasCurrentMatchDraft, setHasCurrentMatchDraft] = useState<boolean>(false);
  const [currentMatchDraftSavedAt, setCurrentMatchDraftSavedAt] = useState<string | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    message: string;
    type: 'success' | 'info' | 'error';
    linkUrl?: string;
    linkLabel?: string;
  } | null>(null);

  // Google Workspace
  const {
    user: googleUser,
    accessToken,
    isAuthenticated: isGoogleAuthenticated,
    login: googleLogin,
  } = useGoogleAuth();
  const [isDrivePickerOpenForConvocazioni, setIsDrivePickerOpenForConvocazioni] = useState<boolean>(false);
  const [isExportingGoogleSheet, setIsExportingGoogleSheet] = useState<boolean>(false);
  const [showGoogleSheetConfirmModal, setShowGoogleSheetConfirmModal] = useState<boolean>(false);
  const [isExportingGoogleDoc, setIsExportingGoogleDoc] = useState<boolean>(false);
  const [showGoogleDocConfirmModal, setShowGoogleDocConfirmModal] = useState<boolean>(false);

  // WhatsApp & PDF
  const [copied, setCopied] = useState<boolean>(false);
  const [editedWhatsAppText, setEditedWhatsAppText] = useState<string | null>(null);
  const [pdfModalita, setPdfModalita] = useState<'tutta_la_rosa' | 'solo_convocati'>('tutta_la_rosa');
  const [isGeneratingPdf, setIsGeneratingPdf] = useState<boolean>(false);
  const [showPdfPreviewModal, setShowPdfPreviewModal] = useState<boolean>(false);

  // Ref per preservare posizione scroll dell'elenco giocatori
  const rosterScrollRef = useRef<HTMLDivElement>(null);

  const showNotice = useCallback(
    (
      message: string,
      type: 'success' | 'info' | 'error' = 'success',
      linkUrl?: string,
      linkLabel?: string,
      duration = 4500
    ) => {
      setFeedbackBanner({ message, type, linkUrl, linkLabel });
      if (duration > 0) {
        setTimeout(() => {
          setFeedbackBanner((prev) => (prev?.message === message ? null : prev));
        }, duration);
      }
    },
    []
  );

  // Blocco scroll body + chiusura con ESC
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === 'Escape' &&
        !showPdfPreviewModal &&
        !isDrivePickerOpenForConvocazioni &&
        !showGoogleSheetConfirmModal &&
        !showGoogleDocConfirmModal
      ) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [
    isOpen,
    onClose,
    showPdfPreviewModal,
    isDrivePickerOpenForConvocazioni,
    showGoogleSheetConfirmModal,
    showGoogleDocConfirmModal,
  ]);

  // Categorie uniche stabili
  const categoriesKey = useMemo(() => {
    const set = new Set<string>();
    giocatori.forEach((g) => {
      if (g.categoria && g.categoria.trim()) {
        set.add(g.categoria.trim());
      }
    });
    return Array.from(set).sort().join(':::');
  }, [giocatori]);

  const availableCategories = useMemo(() => {
    return categoriesKey ? categoriesKey.split(':::') : [];
  }, [categoriesKey]);

  const currentPartita = useMemo(() => {
    return partite.find((m) => m.id === selectedPartitaId) || null;
  }, [partite, selectedPartitaId]);

  const matchedCategory = useMemo(() => {
    const campionato = currentPartita?.campionato || categoriaCustom;
    return findMatchingCategory(campionato, availableCategories);
  }, [currentPartita, categoriaCustom, availableCategories]);

  const detectedClub = useMemo(() => {
    if (currentPartita?.societa) return currentPartita.societa;
    return detectCynthiaClub(currentPartita);
  }, [currentPartita]);

  const isPlayerInClub = useCallback((player: GiocatoreConvocato, targetClub: string): boolean => {
    if (!targetClub) return false;
    const club = (player.societa || player.squadra || '').toUpperCase().trim();
    const target = targetClub.toUpperCase().trim();
    if (target === 'CYNTHIA 1920') {
      return club.includes('CYNTHIA') && !club.includes('ACADEMY') && !club.includes('ALBA');
    }
    if (target === 'ACADEMY CYNTHIA GENZANO' || target.includes('ACADEMY')) {
      return club.includes('ACADEMY');
    }
    if (target === 'ALBACYNTHIA' || target.includes('ALBA')) {
      return club.includes('ALBA');
    }
    if (target.includes('DON BOSCO') || target.includes('PGS')) {
      return club.includes('DON BOSCO') || club.includes('PGS');
    }
    return club === target || club.includes(target) || target.includes(club);
  }, []);

  const detectedSocietaList = useMemo(() => {
    const list: string[] = [];
    const seen = new Set<string>();
    giocatori.forEach((g) => {
      const s = (g.societa || g.squadra || '').trim();
      if (s && !seen.has(s.toUpperCase())) {
        seen.add(s.toUpperCase());
        list.push(s);
      }
    });
    if (list.length === 0) {
      list.push('CYNTHIA 1920', 'ACADEMY CYNTHIA GENZANO', 'ALBACYNTHIA');
    }
    return list;
  }, [giocatori]);

  const syncedPartitaIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (partite.length > 0) {
      if (!selectedPartitaId || !partite.some((m) => m.id === selectedPartitaId)) {
        setSelectedPartitaId(partite[0].id);
      }
    }
  }, [partite, selectedPartitaId]);

  useEffect(() => {
    if (!isOpen || !selectedPartitaId) return;
    const p = partite.find((m) => m.id === selectedPartitaId);
    if (!p) return;

    setCategoriaCustom(p.campionato || '');
    setSquadraCasaCustom(p.squadraCasa || '');
    setSquadraOspiteCustom(p.squadraOspite || '');
    setDataGaraCustom(p.data || '');
    setOraGaraCustom(p.ora || '');
    setCampoCustom(`${p.campo || ''}${p.tipo ? ` (${p.tipo})` : ''}`.trim());
    setIndirizzoCustom([p.indirizzo, p.comune].filter(Boolean).join(', '));
    setLinkMapsCustom(p.lnkMaps !== '#' ? p.lnkMaps || '' : '');

    const savedTime = ritrovoTimeByPartita[p.id];
    const targetTime = savedTime || (p.ora ? calculateRitrovoTimeOnly(p.ora, 90) : '14:00');
    setOraRitrovo(`${targetTime} ${ritrovoLuogo.trim()}`);

    const currentStaff = staffMap && Object.keys(staffMap).length > 0 ? staffMap : loadCachedStaff();
    const correctMister = resolveMisterForMatch(p, p.campionato, currentStaff);
    if (correctMister) {
      setMisterName(correctMister);
    }

    setEditedWhatsAppText(null);
  }, [selectedPartitaId, isOpen, partite, staffMap, ritrovoLuogo, ritrovoTimeByPartita]);

  useEffect(() => {
    if (!isOpen || !selectedPartitaId) {
      syncedPartitaIdRef.current = null;
      return;
    }

    if (syncedPartitaIdRef.current === selectedPartitaId) {
      return;
    }
    syncedPartitaIdRef.current = selectedPartitaId;

    const p = partite.find((m) => m.id === selectedPartitaId);
    if (!p) return;

    const savedDraft = loadDraftForMatch(p.id);
    const savedSelectedIds = savedDraft
      ? savedDraft.selectedPlayerIds
      : loadSavedConvocatiForMatch(p.id);
    const savedIdSet = savedSelectedIds !== null ? new Set(savedSelectedIds) : null;

    if (savedDraft) {
      setHasCurrentMatchDraft(true);
      setCurrentMatchDraftSavedAt(savedDraft.displayDate || savedDraft.savedAt);
      if (savedDraft.misterName) setMisterName(savedDraft.misterName);
      if (savedDraft.noteMister !== undefined) {
        setNoteMister(savedDraft.noteMister);
        if (savedDraft.noteMister.trim()) setShowNotesField(true);
      }
      if (savedDraft.oraRitrovo) setOraRitrovo(savedDraft.oraRitrovo);
      if (savedDraft.editedWhatsAppText) setEditedWhatsAppText(savedDraft.editedWhatsAppText);
    } else {
      setHasCurrentMatchDraft(false);
      setCurrentMatchDraftSavedAt(null);
    }

    setGiocatori((prev) => {
      const cleanList = deduplicateGiocatori(prev);
      const availableCats = Array.from(
        new Set(cleanList.map((g) => g.categoria).filter(Boolean))
      ) as string[];
      const matchCat = findMatchingCategory(p.campionato, availableCats);

      if (matchCat) {
        setSelectedCategoryFilter(matchCat);
      } else {
        setSelectedCategoryFilter(p.campionato || 'AUTO');
      }

      const matchClub = p.societa || detectCynthiaClub(p);
      if (matchClub) {
        const hasPlayersForClub = cleanList.some((g) => isPlayerInClub(g, matchClub));
        setSelectedClubFilter(hasPlayersForClub ? matchClub : 'ALL');
        setNewPlayerSquadra(matchClub);
      }

      const updated = cleanList.map((g) => ({
        ...g,
        selezionato: savedIdSet ? savedIdSet.has(g.id) : false,
      }));
      saveCachedGiocatori(updated);
      return updated;
    });

    if (rosterScrollRef.current) {
      rosterScrollRef.current.scrollTop = 0;
    }
  }, [selectedPartitaId, isOpen, partite, isPlayerInClub]);

  const handleMisterChange = (name: string) => {
    setMisterName(name);
    if (selectedPartitaId) {
      saveMisterForMatch(selectedPartitaId, name);
    }
    if (matchedCategory) {
      const updated = { ...staffMap, [matchedCategory]: name };
      setStaffMap(updated);
      saveCachedStaff(updated);
    }
    setEditedWhatsAppText(null);
  };

  const handleResetOfficialMister = () => {
    if (!currentPartita) return;
    try {
      const raw = localStorage.getItem('cynthia_mister_by_match_v1');
      if (raw) {
        const map = JSON.parse(raw);
        delete map[currentPartita.id];
        localStorage.setItem('cynthia_mister_by_match_v1', JSON.stringify(map));
      }
    } catch (e) {
      console.warn('Errore reset mister per gara', e);
    }
    const defaultMister = resolveMisterForMatch(
      { ...currentPartita, id: '' },
      currentPartita.campionato
    );
    setMisterName(defaultMister);
    if (matchedCategory) {
      const updated = { ...staffMap, [matchedCategory]: defaultMister };
      setStaffMap(updated);
      saveCachedStaff(updated);
    }
    setEditedWhatsAppText(null);
  };

  // Caricamento da Google Sheet
  const handleFetchSheet = async (overrideUrl?: string, overrideTab?: string) => {
    const rawUrl =
      overrideUrl !== undefined ? overrideUrl : config.sheetUrl || DEFAULT_CONVOCAZIONI_SHEET_URL;
    const urlToUse = rawUrl.trim();
    const tabToUse = overrideTab !== undefined ? overrideTab : config.tabName;

    if (!urlToUse) {
      setSheetError("Inserisci l'URL o l'ID del foglio Google dei giocatori.");
      return;
    }

    setIsFetchingSheet(true);
    setSheetError(null);
    setSheetSuccess(null);

    try {
      const parsed = await fetchGiocatoriFromSheet(urlToUse, tabToUse);
      if (!parsed.giocatori || parsed.giocatori.length === 0) {
        setGiocatori([]);
        saveCachedGiocatori([]);
        setSheetSuccess('Nessun giocatore o squadra presente nel file delle rose.');
        return;
      }

      const matchIdToUse = selectedPartitaId || 'custom_match';
      const savedMatchIds = loadSavedConvocatiForMatch(matchIdToUse);
      const savedSet = savedMatchIds !== null ? new Set(savedMatchIds) : null;
      const cleanList = deduplicateGiocatori(parsed.giocatori);
      const playersWithPreserved = cleanList.map((g) => ({
        ...g,
        selezionato: savedSet ? savedSet.has(g.id) : false,
      }));

      setGiocatori(playersWithPreserved);
      saveCachedGiocatori(playersWithPreserved);

      if (Object.keys(parsed.staffByCategoria).length > 0) {
        const cleanStaff: Record<string, string> = {};
        for (const [cat, mister] of Object.entries(parsed.staffByCategoria)) {
          if (mister && !isInventedMisterName(mister)) {
            cleanStaff[cat] = mister.trim();
          }
        }
        setStaffMap(cleanStaff);
        saveCachedStaff(cleanStaff);

        const newMister = resolveMisterForMatch(
          currentPartita,
          currentPartita?.campionato || categoriaCustom,
          cleanStaff
        );
        setMisterName(newMister);
      }

      const updatedConfig: ConvocazioneConfig = {
        sheetUrl: urlToUse.trim(),
        tabName: tabToUse.trim(),
        lastUpdated: new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }),
        staffByCategoria: parsed.staffByCategoria,
      };
      setConfig(updatedConfig);
      saveConvocazioniConfig(updatedConfig);

      setSheetSuccess(
        `Caricati ${cleanList.length} atleti e ${parsed.availableCategories.length} squadre dal foglio.`
      );
    } catch (err: unknown) {
      console.error('Errore importazione convocati:', err);
      const msg = err instanceof Error ? err.message : 'Impossibile scaricare il foglio Google.';
      setSheetError(msg);
    } finally {
      setIsFetchingSheet(false);
    }
  };

  // Caricamento da file CSV locale
  const handleUploadLocalCsv = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        if (!text || !text.trim()) {
          setGiocatori([]);
          saveCachedGiocatori([]);
          setSheetSuccess('Il file selezionato è vuoto.');
          setSheetError(null);
          return;
        }

        const rows = parseCSV(text);
        const parsed = parseCsvConvocazioni(rows);
        if (!parsed.giocatori || parsed.giocatori.length === 0) {
          setGiocatori([]);
          saveCachedGiocatori([]);
          setSheetSuccess('Nessun giocatore trovato nel file CSV.');
          setSheetError(null);
          return;
        }

        const cleanList = deduplicateGiocatori(parsed.giocatori);
        const matchIdToUse = selectedPartitaId || 'custom_match';
        const savedMatchIds = loadSavedConvocatiForMatch(matchIdToUse);
        const savedSet = savedMatchIds !== null ? new Set(savedMatchIds) : null;
        const playersWithPreserved = cleanList.map((g) => ({
          ...g,
          selezionato: savedSet ? savedSet.has(g.id) : false,
        }));

        setGiocatori(playersWithPreserved);
        saveCachedGiocatori(playersWithPreserved);

        if (Object.keys(parsed.staffByCategoria).length > 0) {
          const cleanStaff: Record<string, string> = {};
          for (const [cat, mister] of Object.entries(parsed.staffByCategoria)) {
            if (mister && !isInventedMisterName(mister)) {
              cleanStaff[cat] = mister.trim();
            }
          }
          setStaffMap(cleanStaff);
          saveCachedStaff(cleanStaff);

          const newMister = resolveMisterForMatch(
            currentPartita,
            currentPartita?.campionato || categoriaCustom,
            cleanStaff
          );
          setMisterName(newMister);
        }

        setSheetSuccess(`Caricati ${cleanList.length} atleti dal file "${file.name}".`);
        setSheetError(null);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Errore lettura file CSV.';
        setSheetError(msg);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const hasAutoFetchedRef = useRef(false);

  useEffect(() => {
    if (isOpen && !hasAutoFetchedRef.current) {
      hasAutoFetchedRef.current = true;
      const targetUrl = config.sheetUrl || DEFAULT_CONVOCAZIONI_SHEET_URL;
      if (targetUrl) {
        handleFetchSheet(targetUrl, config.tabName);
      }
    } else if (!isOpen) {
      hasAutoFetchedRef.current = false;
    }
  }, [isOpen]);

  const persistCurrentMatchConvocati = (players: GiocatoreConvocato[]) => {
    const matchIdToSave = selectedPartitaId || 'custom_match';
    const selectedIds = players.filter((g) => g.selezionato).map((g) => g.id);
    saveConvocatiForMatch(matchIdToSave, selectedIds);
  };

  // Toggle singolo giocatore senza spostare la riga dalla sua posizione
  const togglePlayer = (id: string) => {
    setGiocatori((prev) => {
      const target = prev.find((g) => g.id === id);
      if (!target) return prev;

      if (!target.selezionato) {
        if (!isPlayerInClub(target, detectedClub)) {
          const clubAtleta = target.societa || target.squadra || 'altra società';
          setConvocatiLimitWarning(
            `Non convocabile: ${target.nome} appartiene a "${clubAtleta}", mentre la gara è "${detectedClub}".`
          );
          setTimeout(() => setConvocatiLimitWarning(null), 5000);
          return prev;
        }

        const currentlySelectedCount = prev.filter((g) => g.selezionato).length;
        if (currentlySelectedCount >= MAX_CONVOCATI_LIMIT) {
          setConvocatiLimitWarning(
            `Limite massimo di ${MAX_CONVOCATI_LIMIT} convocati raggiunto per la distinta.`
          );
          setTimeout(() => setConvocatiLimitWarning(null), 4500);
          return prev;
        }
      }

      setConvocatiLimitWarning(null);
      const updated = prev.map((g) => (g.id === id ? { ...g, selezionato: !g.selezionato } : g));
      saveCachedGiocatori(updated);
      persistCurrentMatchConvocati(updated);
      return updated;
    });
  };

  // Storico convocazioni salvate in localStorage
  const historicalConvocazioniStats = useMemo(() => {
    return getConvocazioniHistoryStats(selectedPartitaId);
  }, [selectedPartitaId, giocatori, isOpen]);

  const convocati = useMemo(() => giocatori.filter((g) => g.selezionato), [giocatori]);
  const convocatiCount = convocati.length;

  const convocatiAggregati = useMemo(() => {
    if (!matchedCategory) return [];
    return convocati.filter(
      (g) => g.categoria && !isCategoryMatch(g.categoria, matchedCategory)
    );
  }, [convocati, matchedCategory]);

  // Elenco giocatori filtrato e ORDINATO IN MODO STABILE (non sposta mai in cima al click!)
  const filteredGiocatori = useMemo(() => {
    const query = searchPlayer.trim().toLowerCase();

    const list = giocatori.filter((g) => {
      // Se l'utente ha scelto il filtro tab "Selezionati", mostra tutti i convocati attuali (inclusi aggregati)
      if (rosterViewFilter === 'selected') {
        if (!g.selezionato) return false;
      } else {
        // 1. Categoria
        if (selectedCategoryFilter !== 'ALL') {
          const cat = g.categoria || '';
          const targetCat =
            selectedCategoryFilter === 'AUTO'
              ? matchedCategory || currentPartita?.campionato || categoriaCustom
              : selectedCategoryFilter;

          if (targetCat) {
            if (!isCategoryMatch(cat, targetCat)) return false;
          } else {
            return false;
          }
        }

        // 2. Società
        if (selectedClubFilter !== 'ALL') {
          if (!isPlayerInClub(g, selectedClubFilter)) return false;
        }

        // 3. Filtro Storico
        if (rosterViewFilter === 'history' && (historicalConvocazioniStats[g.id] || 0) === 0) {
          return false;
        }
      }

      // 4. Ricerca testuale
      const matchSearch =
        !query ||
        g.nome.toLowerCase().includes(query) ||
        (g.ruolo && g.ruolo.toLowerCase().includes(query)) ||
        (g.numero && g.numero.includes(query)) ||
        (g.categoria && g.categoria.toLowerCase().includes(query)) ||
        (g.squadra && g.squadra.toLowerCase().includes(query)) ||
        (g.societa && g.societa.toLowerCase().includes(query));

      // 5. Ruolo
      const matchRuolo =
        filterRuolo === 'ALL' || (g.ruolo && g.ruolo.toUpperCase() === filterRuolo.toUpperCase());

      return matchSearch && matchRuolo;
    });

    // Ordinamento STABILE: priorità alla società della gara, poi rigorosamente alfabetico.
    // Non dipende MAI da g.selezionato, così selezionando un atleta la lista resta ferma.
    return [...list].sort((a, b) => {
      const aInMatchClub = isPlayerInClub(a, detectedClub);
      const bInMatchClub = isPlayerInClub(b, detectedClub);
      if (aInMatchClub && !bInMatchClub) return -1;
      if (!aInMatchClub && bInMatchClub) return 1;
      return a.nome.localeCompare(b.nome, 'it');
    });
  }, [
    giocatori,
    rosterViewFilter,
    selectedCategoryFilter,
    selectedClubFilter,
    matchedCategory,
    currentPartita,
    categoriaCustom,
    searchPlayer,
    filterRuolo,
    historicalConvocazioniStats,
    detectedClub,
    isPlayerInClub,
  ]);

  const playersWithHistoryCount = useMemo(() => {
    return giocatori.filter((g) => {
      if (selectedCategoryFilter !== 'ALL') {
        const targetCat =
          selectedCategoryFilter === 'AUTO'
            ? matchedCategory || currentPartita?.campionato || categoriaCustom
            : selectedCategoryFilter;
        if (!targetCat || !isCategoryMatch(g.categoria || '', targetCat)) return false;
      }
      if (selectedClubFilter !== 'ALL' && !isPlayerInClub(g, selectedClubFilter)) return false;
      return (historicalConvocazioniStats[g.id] || 0) > 0;
    }).length;
  }, [
    giocatori,
    selectedCategoryFilter,
    selectedClubFilter,
    matchedCategory,
    currentPartita,
    categoriaCustom,
    historicalConvocazioniStats,
    isPlayerInClub,
  ]);

  // Seleziona tutti i visibili
  const handleSelectAll = () => {
    setGiocatori((prev) => {
      const visible = filteredGiocatori;
      const sameClubVisible = visible.filter((g) => isPlayerInClub(g, detectedClub));

      if (sameClubVisible.length === 0 && visible.length > 0) {
        setConvocatiLimitWarning(
          `Nessun atleta selezionabile: gli atleti visibili non appartengono a "${detectedClub}".`
        );
        setTimeout(() => setConvocatiLimitWarning(null), 5000);
        return prev;
      }

      const alreadySelectedNonVisible = prev.filter(
        (g) => g.selezionato && !sameClubVisible.some((v) => v.id === g.id)
      );
      const availableSlots = Math.max(0, MAX_CONVOCATI_LIMIT - alreadySelectedNonVisible.length);
      const toSelectIds = new Set(sameClubVisible.slice(0, availableSlots).map((g) => g.id));

      if (sameClubVisible.length > availableSlots) {
        setConvocatiLimitWarning(
          `Selezionati ${toSelectIds.size} atleti: raggiunto il limite ufficiale di ${MAX_CONVOCATI_LIMIT} convocati.`
        );
        setTimeout(() => setConvocatiLimitWarning(null), 5000);
      } else {
        setConvocatiLimitWarning(null);
      }

      const updated = prev.map((g) => {
        if (toSelectIds.has(g.id)) return { ...g, selezionato: true };
        if (sameClubVisible.some((v) => v.id === g.id)) return { ...g, selezionato: false };
        return g;
      });

      saveCachedGiocatori(updated);
      persistCurrentMatchConvocati(updated);
      return updated;
    });
  };

  // Deseleziona tutti i visibili (o tutti)
  const handleDeselectAll = () => {
    setConvocatiLimitWarning(null);
    setGiocatori((prev) => {
      const visibleIds = new Set(filteredGiocatori.map((g) => g.id));
      const isFiltered = filteredGiocatori.length < prev.length;
      const updated = prev.map((g) => {
        if (isFiltered) {
          return visibleIds.has(g.id) ? { ...g, selezionato: false } : g;
        }
        return { ...g, selezionato: false };
      });
      saveCachedGiocatori(updated);
      persistCurrentMatchConvocati(updated);
      return updated;
    });
  };

  // Aggiungi atleta manuale
  const handleAddPlayer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlayerName.trim()) return;

    const cat = newPlayerCategoria.trim() || matchedCategory || 'Prima Squadra';
    const currentCount = giocatori.filter((g) => g.selezionato).length;
    const canSelect = currentCount < MAX_CONVOCATI_LIMIT;

    if (!canSelect) {
      setConvocatiLimitWarning(
        `Atleta aggiunto ma non selezionato: limite di ${MAX_CONVOCATI_LIMIT} convocati raggiunto.`
      );
      setTimeout(() => setConvocatiLimitWarning(null), 4500);
    }

    const newG: GiocatoreConvocato = {
      id: `manual_${Date.now()}`,
      nome: newPlayerName.trim(),
      ruolo: newPlayerRuolo.trim().toUpperCase() || undefined,
      numero: newPlayerNumero.trim() || undefined,
      annoNascita: newPlayerAnnoNascita.trim() || undefined,
      categoria: cat,
      squadra: newPlayerSquadra || 'CYNTHIA 1920',
      societa: newPlayerSquadra || 'CYNTHIA 1920',
      selezionato: canSelect,
    };

    setGiocatori((prev) => {
      const updated = [newG, ...prev];
      saveCachedGiocatori(updated);
      persistCurrentMatchConvocati(updated);
      return updated;
    });

    setNewPlayerName('');
    setNewPlayerAnnoNascita('');
    setNewPlayerRuolo('');
    setNewPlayerNumero('');
    setIsAddingPlayer(false);
    showNotice(`${newG.nome} aggiunto alla rosa.`, 'success');
  };

  const handleRemovePlayer = (id: string) => {
    setGiocatori((prev) => {
      const updated = prev.filter((g) => g.id !== id);
      saveCachedGiocatori(updated);
      persistCurrentMatchConvocati(updated);
      return updated;
    });
  };

  // Messaggio WhatsApp
  const generatedWhatsAppText = useMemo(() => {
    return buildWhatsAppConvocazioniMessage({
      partita: currentPartita,
      categoriaCustom,
      squadraCasaCustom,
      squadraOspiteCustom,
      dataGaraCustom,
      oraGaraCustom,
      oraRitrovo,
      campoCustom,
      indirizzoCustom,
      linkMapsCustom,
      noteMister,
      misterName,
      giocatori,
      targetCategoria: matchedCategory || categoriaCustom,
    });
  }, [
    currentPartita,
    categoriaCustom,
    squadraCasaCustom,
    squadraOspiteCustom,
    dataGaraCustom,
    oraGaraCustom,
    oraRitrovo,
    campoCustom,
    indirizzoCustom,
    linkMapsCustom,
    noteMister,
    misterName,
    giocatori,
    matchedCategory,
  ]);

  const activeWhatsAppText =
    editedWhatsAppText !== null ? editedWhatsAppText : generatedWhatsAppText;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeWhatsAppText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch (e) {
      console.warn('Clipboard write error', e);
    }
  };

  const handleWebShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Convocazioni ${categoriaCustom || 'ASD Cynthia 1920'}`,
          text: activeWhatsAppText,
        });
      } catch (err: unknown) {
        if ((err as Error).name !== 'AbortError') handleCopy();
      }
    } else {
      handleCopy();
    }
  };

  const handleOpenWhatsApp = () => {
    const encoded = encodeURIComponent(activeWhatsAppText);
    window.open(`https://api.whatsapp.com/send?text=${encoded}`, '_blank');
  };

  // Ritrovo
  const currentRitrovoTime = useMemo(() => {
    if (selectedPartitaId && ritrovoTimeByPartita[selectedPartitaId]) {
      return ritrovoTimeByPartita[selectedPartitaId];
    }
    const matchOra = currentPartita?.ora || oraGaraCustom;
    if (matchOra) return calculateRitrovoTimeOnly(matchOra, 90);
    if (oraRitrovo) {
      const extracted = extractTimeFromRitrovo(oraRitrovo);
      if (extracted) return extracted;
    }
    return '14:00';
  }, [ritrovoTimeByPartita, selectedPartitaId, currentPartita, oraGaraCustom, oraRitrovo]);

  const handleRitrovoTimeChange = (newTime: string) => {
    if (!newTime) return;
    if (selectedPartitaId) {
      setRitrovoTimeByPartita((prev) => ({
        ...prev,
        [selectedPartitaId]: newTime,
      }));
    }
    setOraRitrovo(`${newTime} ${ritrovoLuogo.trim()}`);
    setEditedWhatsAppText(null);
  };

  const handleRitrovoLuogoChange = (newLuogo: string) => {
    setRitrovoLuogo(newLuogo);
    setOraRitrovo(`${currentRitrovoTime} ${newLuogo.trim()}`);
    setEditedWhatsAppText(null);
  };

  const handleApplyPresetMinutesBefore = (minutes: number) => {
    const oraGaraToUse = currentPartita?.ora || oraGaraCustom;
    if (!oraGaraToUse) return;
    handleRitrovoTimeChange(calculateRitrovoTimeOnly(oraGaraToUse, minutes));
  };

  // Rosa partita per PDF
  const getMatchRosterPlayers = useCallback((): GiocatoreConvocato[] => {
    const campionatoGara = currentPartita?.campionato || categoriaCustom || '';
    const catGara = matchedCategory || findMatchingCategory(campionatoGara, availableCategories);
    if (!catGara && !campionatoGara) return [];

    const targetCat = catGara || campionatoGara;
    const rosterOfTeam = giocatori.filter(
      (g) => g.categoria && isCategoryMatch(g.categoria, targetCat)
    );
    const extraSelectedPlayers = giocatori.filter(
      (g) => g.selezionato && !rosterOfTeam.some((r) => r.id === g.id)
    );
    return deduplicateGiocatori([...rosterOfTeam, ...extraSelectedPlayers]);
  }, [currentPartita, categoriaCustom, matchedCategory, availableCategories, giocatori]);

  const getPdfOptions = (
    modalitaOverride?: 'tutta_la_rosa' | 'solo_convocati'
  ): ConvocazioniPdfOptions => {
    const currentModalita = modalitaOverride || pdfModalita;
    const matchRoster = getMatchRosterPlayers();

    const targetPlayers =
      currentModalita === 'solo_convocati'
        ? matchRoster.filter((g) => g.selezionato).slice(0, MAX_CONVOCATI_LIMIT)
        : matchRoster.map((g) => ({ ...g, selezionato: false }));

    const calcTime =
      currentRitrovoTime ||
      (currentPartita?.ora ? calculateRitrovoTimeOnly(currentPartita.ora, 90) : '14:00');

    return {
      partita: currentPartita,
      campionato: currentPartita?.campionato || categoriaCustom || 'Campionato Regionale',
      squadraCasa: currentPartita?.squadraCasa || squadraCasaCustom || 'Cynthia 1920',
      squadraOspite: currentPartita?.squadraOspite || squadraOspiteCustom || 'Avversario',
      dataGara: currentPartita?.data || dataGaraCustom || '',
      oraGara: currentPartita?.ora || oraGaraCustom || '',
      oraRitrovo: `${calcTime} ${ritrovoLuogo.trim()}`,
      campo: currentPartita?.campo
        ? `${currentPartita.campo}${currentPartita.tipo ? ` (${currentPartita.tipo})` : ''}`
        : campoCustom || '',
      indirizzo: currentPartita?.indirizzo
        ? [currentPartita.indirizzo, currentPartita.comune].filter(Boolean).join(', ')
        : indirizzoCustom || '',
      misterName,
      noteMister,
      giocatori: targetPlayers,
      modalita: currentModalita,
      categoriaTarget: matchedCategory || undefined,
    };
  };

  const handleOpenPdfPreview = (modalita?: 'tutta_la_rosa' | 'solo_convocati') => {
    if (modalita) setPdfModalita(modalita);
    setShowPdfPreviewModal(true);
  };

  const handleDownloadPdf = (modalita?: 'tutta_la_rosa' | 'solo_convocati') => {
    setIsGeneratingPdf(true);
    try {
      downloadConvocazioniPdf(getPdfOptions(modalita));
      showNotice('PDF scheda convocazioni scaricato.', 'success');
    } catch (err) {
      console.error('Errore download PDF convocazioni:', err);
      showNotice('Errore durante la generazione del PDF.', 'error');
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const handlePrintPdf = (modalita?: 'tutta_la_rosa' | 'solo_convocati') => {
    setIsGeneratingPdf(true);
    try {
      printConvocazioniPdf(getPdfOptions(modalita));
      showNotice('Finestra di stampa aperta.', 'info');
    } catch (err) {
      console.error('Errore stampa PDF convocazioni:', err);
      showNotice('Errore durante la stampa.', 'error');
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const handleSharePdf = async (modalita?: 'tutta_la_rosa' | 'solo_convocati') => {
    setIsGeneratingPdf(true);
    try {
      const res = await shareConvocazioniPdf(getPdfOptions(modalita));
      showNotice(
        res.sharedViaFile ? 'PDF condiviso con successo.' : 'PDF scaricato per invio al mister.',
        'success'
      );
    } catch (err) {
      console.error('Errore condivisione PDF convocazioni:', err);
      showNotice('Errore nella condivisione del PDF.', 'error');
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  // Salva / Elimina Bozza locale
  const handleSaveDraft = () => {
    const matchIdToSave = selectedPartitaId || 'custom_match';
    const selectedIds = giocatori.filter((g) => g.selezionato).map((g) => g.id);
    const now = new Date();
    const timeStr = now.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
    const dateStr = now.toLocaleDateString('it-IT', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
    const displayDate = `${dateStr} ${timeStr}`;

    const draftData: ConvocazioniDraft = {
      matchId: matchIdToSave,
      selectedPlayerIds: selectedIds,
      oraRitrovo,
      luogoRitrovo: ritrovoLuogo,
      misterName,
      noteMister,
      categoriaCustom,
      squadraCasaCustom,
      squadraOspiteCustom,
      dataGaraCustom,
      oraGaraCustom,
      campoCustom,
      indirizzoCustom,
      editedWhatsAppText,
      savedAt: now.toISOString(),
      displayDate,
      selectedCount: selectedIds.length,
    };

    saveDraftForMatch(matchIdToSave, draftData);
    saveConvocatiForMatch(matchIdToSave, selectedIds);
    if (misterName) saveMisterForMatch(matchIdToSave, misterName);

    setHasCurrentMatchDraft(true);
    setCurrentMatchDraftSavedAt(displayDate);
    showNotice(`Bozza salvata (${selectedIds.length} convocati) alle ${timeStr}.`, 'success');
  };

  const handleClearDraft = () => {
    const matchIdToSave = selectedPartitaId || 'custom_match';
    clearDraftForMatch(matchIdToSave);
    clearConvocatiForMatch(matchIdToSave);
    setHasCurrentMatchDraft(false);
    setCurrentMatchDraftSavedAt(null);
    showNotice('Bozza locale eliminata.', 'info');
  };

  // Esportazioni CSV, JSON, Google Sheets, Google Docs
  const handleDownloadCsv = () => {
    const dataPartitaEffettiva = currentPartita?.data || dataGaraCustom || '';
    const oraGaraEffettiva = currentPartita?.ora || oraGaraCustom || '';
    const categoriaEffettiva =
      currentPartita?.campionato || matchedCategory || categoriaCustom || 'ASD Cynthia 1920';
    const squadraCasaEffettiva =
      currentPartita?.squadraCasa || squadraCasaCustom || 'Cynthia 1920';
    const squadraTrasfertaEffettiva =
      currentPartita?.squadraOspite || squadraOspiteCustom || 'Avversario';
    const avversarioEffettivo = (currentPartita as any)?.avversario || squadraTrasfertaEffettiva;

    downloadConvocatiCsv({
      partitaTitle: `${squadraCasaEffettiva} vs ${squadraTrasfertaEffettiva}`,
      categoria: categoriaEffettiva,
      dataGara: dataPartitaEffettiva,
      oraGara: oraGaraEffettiva,
      squadraCasa: squadraCasaEffettiva,
      squadraOspite: avversarioEffettivo,
      campo: currentPartita?.campo || campoCustom || '',
      indirizzo: currentPartita?.indirizzo || indirizzoCustom || '',
      ritrovo: oraRitrovo || `${currentRitrovoTime} ${ritrovoLuogo.trim()}`,
      mister: misterName,
      note: noteMister,
      convocati,
    });
    showNotice(`File CSV scaricato (${convocati.length} convocati).`, 'success');
  };

  const handleExportConvocatiJson = () => {
    const dataPartitaEffettiva = currentPartita?.data || dataGaraCustom || '';
    const oraGaraEffettiva = currentPartita?.ora || oraGaraCustom || '';
    const categoriaEffettiva =
      currentPartita?.campionato || matchedCategory || categoriaCustom || 'ASD Cynthia 1920';
    const squadraCasaEffettiva =
      currentPartita?.squadraCasa || squadraCasaCustom || 'Cynthia 1920';
    const squadraTrasfertaEffettiva =
      currentPartita?.squadraOspite || squadraOspiteCustom || 'Avversario';
    const avversarioEffettivo = (currentPartita as any)?.avversario || squadraTrasfertaEffettiva;

    const exportData = {
      applicazione: 'ASD Cynthia 1920 - Gestione Convocazioni',
      versione: '1.0',
      dataEsportazione: new Date().toISOString(),
      societaRiferimentoGara: detectedClub || 'CYNTHIA 1920',
      partita: {
        id: currentPartita?.id || selectedPartitaId || 'gara_personalizzata',
        categoria: categoriaEffettiva,
        campionato: currentPartita?.campionato || categoriaEffettiva,
        squadraCasa: squadraCasaEffettiva,
        squadraTrasferta: squadraTrasfertaEffettiva,
        avversario: avversarioEffettivo,
        tipo: currentPartita?.tipo || 'Campionato',
        data: dataPartitaEffettiva,
        oraGara: oraGaraEffettiva,
        ritrovo: {
          orario: currentRitrovoTime,
          luogo: ritrovoLuogo,
          indicazioneCompleta: oraRitrovo || `${currentRitrovoTime} ${ritrovoLuogo.trim()}`,
        },
        campo: currentPartita?.campo || campoCustom || '',
        indirizzo: currentPartita?.indirizzo || indirizzoCustom || '',
        linkMaps:
          currentPartita?.lnkMaps || (currentPartita as any)?.linkMaps || linkMapsCustom || '',
      },
      staff: { mister: misterName },
      noteGara: noteMister,
      totaleConvocati: convocati.length,
      limiteMassimoConvocati: MAX_CONVOCATI_LIMIT,
      totaleRosaCategoria: filteredGiocatori.length,
      giocatoriConvocati: convocati.map((g, idx) => ({
        ordine: idx + 1,
        id: g.id,
        numero: g.numero || '',
        nome: g.nome,
        cognome: (g as any).cognome || '',
        ruolo: g.ruolo || '',
        annoNascita: g.annoNascita || '',
        categoria: g.categoria || categoriaEffettiva,
        societaAppartenenza: g.societa || g.squadra || 'CYNTHIA 1920',
        squadra: g.squadra || g.societa || 'CYNTHIA 1920',
        aggregatoDa:
          g.categoria && matchedCategory && !isCategoryMatch(g.categoria, matchedCategory)
            ? g.categoria
            : undefined,
        note: g.note || '',
        convocazioniPrecedentiSalvate: historicalConvocazioniStats[g.id] || 0,
      })),
      anteprimaMessaggioWhatsApp: activeWhatsAppText,
    };

    try {
      const jsonString = JSON.stringify(exportData, null, 2);
      const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const cleanDate = (dataPartitaEffettiva || new Date().toISOString().slice(0, 10)).replace(
        /[^0-9a-zA-Z]/g,
        '-'
      );
      const cleanOpponent = avversarioEffettivo.replace(/[^0-9a-zA-Z]/g, '_').toLowerCase();
      const cleanCat = categoriaEffettiva.replace(/[^0-9a-zA-Z]/g, '_').toLowerCase();

      link.href = url;
      link.download = `convocazioni_${cleanCat}_vs_${cleanOpponent}_${cleanDate}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      showNotice(`File JSON esportato (${convocati.length} convocati).`, 'success');
    } catch (err) {
      console.error("Errore durante l'esportazione JSON", err);
    }
  };

  const handleStartExportGoogleSheet = async () => {
    if (!isGoogleAuthenticated || !accessToken) {
      try {
        const token = await googleLogin();
        if (!token) return;
      } catch (err: any) {
        showNotice(`Accesso Google necessario: ${err?.message || 'non completato'}`, 'error');
        return;
      }
    }
    setShowGoogleSheetConfirmModal(true);
  };

  const handleConfirmCreateGoogleSheet = async () => {
    if (!accessToken) {
      showNotice('Sessione Google scaduta. Ripeti il login.', 'error');
      setShowGoogleSheetConfirmModal(false);
      return;
    }
    setIsExportingGoogleSheet(true);
    setShowGoogleSheetConfirmModal(false);

    try {
      const dataPartitaEffettiva = currentPartita?.data || dataGaraCustom || '';
      const oraGaraEffettiva = currentPartita?.ora || oraGaraCustom || '';
      const categoriaEffettiva =
        currentPartita?.campionato || matchedCategory || categoriaCustom || 'ASD Cynthia 1920';
      const squadraCasaEffettiva =
        currentPartita?.squadraCasa || squadraCasaCustom || 'Cynthia 1920';
      const squadraTrasfertaEffettiva =
        currentPartita?.squadraOspite || squadraOspiteCustom || 'Avversario';
      const campoEffettivo = currentPartita?.campo || campoCustom || '';
      const indirizzoEffettivo = currentPartita?.indirizzo || indirizzoCustom || '';
      const ritrovoCompleto = oraRitrovo || `${currentRitrovoTime} ${ritrovoLuogo.trim()}`;

      const title = `Convocazioni 2026/2027 - ${squadraCasaEffettiva} vs ${squadraTrasfertaEffettiva} (${dataPartitaEffettiva || 'Gara'})`;

      const rows: (string | number)[][] = [
        ['CONVOCAZIONI UFFICIALI - ASD CYNTHIA 1920', 'STAGIONE SPORTIVA 2026/2027'],
        ['STAGIONE SPORTIVA', '2026/2027'],
        ['GARA', `${squadraCasaEffettiva} vs ${squadraTrasfertaEffettiva}`],
        ['CATEGORIA', categoriaEffettiva],
        ['DATA E ORA', `${dataPartitaEffettiva} - Ore ${oraGaraEffettiva}`],
        ['CAMPO', campoEffettivo ? `${campoEffettivo} (${indirizzoEffettivo})` : 'Da definire'],
        ['RITROVO', ritrovoCompleto || 'Non specificato'],
        ['MISTER / DIRIGENTE', misterName || 'Non specificato'],
        ['NOTE', noteMister || 'Nessuna'],
        [],
        ['DISTINTA CONVOCATI (STAGIONE 2026/2027)', `Totale atleti convocati: ${convocati.length}`],
        ['N.', 'COGNOME E NOME', 'RUOLO', 'ANNO', 'SOCIETÀ DI APPARTENENZA', 'STATO CONVOCAZIONE'],
      ];

      convocati.forEach((g, idx) => {
        rows.push([
          idx + 1,
          g.nome,
          g.ruolo || '-',
          g.annoNascita || '-',
          g.societa || g.squadra || '-',
          'CONVOCATO',
        ]);
      });

      const result = await createGoogleSpreadsheet(title, rows, accessToken);
      showNotice(
        `Foglio Google creato su Drive (${convocati.length} convocati).`,
        'success',
        result.spreadsheetUrl,
        'Apri Foglio',
        12000
      );
    } catch (err: any) {
      showNotice(`Errore Google Sheet: ${err?.message || 'impossibile creare'}`, 'error');
    } finally {
      setIsExportingGoogleSheet(false);
    }
  };

  const handleStartExportGoogleDoc = async () => {
    if (!isGoogleAuthenticated || !accessToken) {
      try {
        const token = await googleLogin();
        if (!token) return;
      } catch (err: any) {
        showNotice(`Accesso Google necessario: ${err?.message || 'non completato'}`, 'error');
        return;
      }
    }
    setShowGoogleDocConfirmModal(true);
  };

  const handleConfirmCreateGoogleDoc = async () => {
    if (!accessToken) {
      showNotice('Sessione Google scaduta. Ripeti il login.', 'error');
      setShowGoogleDocConfirmModal(false);
      return;
    }
    setIsExportingGoogleDoc(true);
    setShowGoogleDocConfirmModal(false);

    try {
      const dataPartitaEffettiva = currentPartita?.data || dataGaraCustom || '';
      const oraGaraEffettiva = currentPartita?.ora || oraGaraCustom || '';
      const categoriaEffettiva =
        currentPartita?.campionato || matchedCategory || categoriaCustom || 'ASD Cynthia 1920';
      const squadraCasaEffettiva =
        currentPartita?.squadraCasa || squadraCasaCustom || 'Cynthia 1920';
      const squadraTrasfertaEffettiva =
        currentPartita?.squadraOspite || squadraOspiteCustom || 'Avversario';

      const result = await createConvocazioniGoogleDoc(
        {
          partitaTitle: `${squadraCasaEffettiva} vs ${squadraTrasfertaEffettiva}`,
          categoria: categoriaEffettiva,
          dataGara: dataPartitaEffettiva,
          oraGara: oraGaraEffettiva,
          squadraCasa: squadraCasaEffettiva,
          squadraOspite: squadraTrasfertaEffettiva,
          campo: currentPartita?.campo || campoCustom || '',
          indirizzo: currentPartita?.indirizzo || indirizzoCustom || '',
          ritrovo: oraRitrovo || `${currentRitrovoTime} ${ritrovoLuogo.trim()}`,
          mister: misterName,
          note: noteMister,
          convocati,
        },
        accessToken
      );

      showNotice(
        `Documento Google Docs creato su Drive (${convocati.length} convocati).`,
        'success',
        result.documentUrl,
        'Apri Doc',
        12000
      );
    } catch (err: any) {
      showNotice(`Errore Google Doc: ${err?.message || 'impossibile creare'}`, 'error');
    } finally {
      setIsExportingGoogleDoc(false);
    }
  };

  const coachEntries = useMemo(() => {
    return Object.entries(staffMap).filter(
      ([_, m]) => Boolean(m) && !isInventedMisterName(String(m))
    );
  }, [staffMap]);

  if (!isOpen) return null;

  return (
    <div
      id="convocazioni-modal-backdrop"
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center sm:p-3 lg:p-4 animate-in fade-in duration-150"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        id="convocazioni-modal-content"
        className="w-full h-dvh sm:h-[94vh] max-w-[1440px] bg-white dark:bg-slate-950 sm:rounded-xl border-0 sm:border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden text-slate-900 dark:text-slate-100"
      >
        {/* TOP BAR MINIMALE (nessun pulsante ripetuto) */}
        <header className="px-4 sm:px-6 py-3 bg-white dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-sky-700 text-white flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="text-sm sm:text-base font-bold tracking-tight text-slate-900 dark:text-white truncate">
                  Convocazioni
                </h2>
                <span className="hidden md:inline text-slate-300 dark:text-slate-700" aria-hidden="true">
                  ·
                </span>
                <span className="hidden md:inline text-xs text-slate-500 dark:text-slate-400 truncate">
                  {detectedClub}
                  {matchedCategory ? ` / ${matchedCategory}` : ''}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums truncate">
                {giocatori.length > 0
                  ? `${giocatori.length} atleti in rosa · ${convocatiCount}/${MAX_CONVOCATI_LIMIT} convocati`
                  : 'Nessuna rosa caricata'}
                {hasCurrentMatchDraft && currentMatchDraftSavedAt
                  ? ` · Bozza ${currentMatchDraftSavedAt}`
                  : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              id="btn-toggle-source-drawer"
              type="button"
              onClick={() => setShowSourceDrawer((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg text-xs font-medium border transition whitespace-nowrap shrink-0 cursor-pointer ${
                showSourceDrawer
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
              title="Configura Foglio Google delle rose o carica file CSV"
            >
              {isFetchingSheet ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Settings2 className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">Sorgente Rose</span>
            </button>

            <div className="flex items-center">
              <button
                id="btn-header-save-draft"
                type="button"
                onClick={handleSaveDraft}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer ${
                  hasCurrentMatchDraft
                    ? 'rounded-l-lg bg-sky-700 hover:bg-sky-800 text-white'
                    : 'rounded-lg bg-sky-700 hover:bg-sky-800 text-white'
                }`}
                title="Salva localmente la bozza dei convocati per questa gara"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{hasCurrentMatchDraft ? 'Aggiorna Bozza' : 'Salva Bozza'}</span>
              </button>
              {hasCurrentMatchDraft && (
                <button
                  type="button"
                  onClick={handleClearDraft}
                  className="inline-flex items-center justify-center px-2.5 py-2 min-h-[38px] rounded-r-lg bg-sky-800 hover:bg-rose-600 text-white border-l border-sky-600/60 transition cursor-pointer"
                  title="Elimina bozza locale per questa gara"
                  aria-label="Elimina bozza locale"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              id="btn-close-convocazioni-modal"
              type="button"
              onClick={onClose}
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              title="Chiudi"
              aria-label="Chiudi finestra convocazioni"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* DRAWER COLLASSABILE SORGENTE ROSE (Foglio Google / CSV) */}
        {showSourceDrawer && (
          <div className="px-4 sm:px-6 py-4 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shrink-0 space-y-3 animate-in fade-in duration-150">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                <FileSpreadsheet className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                <span>Collegamento Foglio Rose & Staff</span>
                <span className="text-slate-400 font-normal">·</span>
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  ID: {DEFAULT_CONVOCAZIONI_SHEET_ID}
                </span>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {isGoogleAuthenticated ? (
                  <button
                    id="btn-pick-convocazioni-sheet-drive"
                    type="button"
                    onClick={() => setIsDrivePickerOpenForConvocazioni(true)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Scegli da Drive</span>
                  </button>
                ) : (
                  <button
                    id="btn-login-for-drive-convocazioni"
                    type="button"
                    onClick={() => googleLogin().catch(() => {})}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-sky-600" />
                    <span>Accedi a Drive</span>
                  </button>
                )}

                <button
                  id="btn-use-official-cynthia-sheet"
                  type="button"
                  onClick={() => {
                    setConfig((prev) => ({
                      ...prev,
                      sheetUrl: DEFAULT_CONVOCAZIONI_SHEET_URL,
                      tabName: '',
                    }));
                    handleFetchSheet(DEFAULT_CONVOCAZIONI_SHEET_URL, '');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-sky-700 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-950/50 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Ripristina Ufficiale</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowSheetGuide((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  <span>{showSheetGuide ? 'Nascondi struttura' : 'Struttura colonne'}</span>
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <div className="flex-1 flex gap-1.5">
                <input
                  id="input-convocazioni-sheet-url"
                  type="text"
                  value={config.sheetUrl}
                  onChange={(e) => setConfig({ ...config, sheetUrl: e.target.value })}
                  placeholder="URL o ID del Foglio Google..."
                  className="flex-1 text-xs px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-sky-600 focus:outline-hidden"
                />
                <button
                  id="btn-paste-convocazioni-sheet"
                  type="button"
                  onClick={async () => {
                    try {
                      const clipText = await navigator.clipboard.readText();
                      if (clipText && clipText.trim()) {
                        const val = clipText.trim();
                        setConfig((prev) => ({ ...prev, sheetUrl: val }));
                        handleFetchSheet(val);
                      }
                    } catch {
                      const manualVal = window.prompt(
                        "Incolla l'URL o l'ID del Foglio Google:",
                        config.sheetUrl || DEFAULT_CONVOCAZIONI_SHEET_ID
                      );
                      if (manualVal && manualVal.trim()) {
                        const val = manualVal.trim();
                        setConfig((prev) => ({ ...prev, sheetUrl: val }));
                        handleFetchSheet(val);
                      }
                    }
                  }}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer shrink-0"
                  title="Incolla URL dagli appunti"
                >
                  <Clipboard className="w-3.5 h-3.5" />
                  <span>Incolla</span>
                </button>
              </div>

              <input
                id="input-convocazioni-sheet-tab"
                type="text"
                value={config.tabName}
                onChange={(e) => setConfig({ ...config, tabName: e.target.value })}
                placeholder="Scheda (opzionale)"
                className="w-full sm:w-40 text-xs px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-sky-600 focus:outline-hidden"
              />

              <button
                id="btn-fetch-convocati-sheet"
                type="button"
                onClick={() => handleFetchSheet()}
                disabled={isFetchingSheet}
                className="px-4 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isFetchingSheet ? 'animate-spin' : ''}`} />
                <span>{isFetchingSheet ? 'Caricamento...' : 'Aggiorna Rose'}</span>
              </button>

              <label
                htmlFor="input-local-roster-file"
                className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Carica CSV</span>
                <input
                  id="input-local-roster-file"
                  type="file"
                  accept=".csv,.txt"
                  className="sr-only"
                  onChange={handleUploadLocalCsv}
                />
              </label>
            </div>

            {showSheetGuide && (
              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px] text-slate-600 dark:text-slate-300 space-y-2">
                <p>
                  Colonne minime richieste: <strong>Squadra</strong> (categoria),{' '}
                  <strong>Cognome e Nome</strong>, <strong>Mister</strong>. Opzionali:{' '}
                  <code>Società</code>, <code>Anno di Nascita</code>, <code>Ruolo</code>,{' '}
                  <code>Numero</code>.
                </p>
                <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-md">
                  <table className="w-full text-left border-collapse text-[11px] font-mono">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300">
                        <th className="px-2.5 py-1.5">Squadra</th>
                        <th className="px-2.5 py-1.5">Cognome e Nome</th>
                        <th className="px-2.5 py-1.5">Mister</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      <tr>
                        <td className="px-2.5 py-1">Under 19</td>
                        <td className="px-2.5 py-1">Rossi Christian</td>
                        <td className="px-2.5 py-1">Simone Corradini</td>
                      </tr>
                      <tr>
                        <td className="px-2.5 py-1">Under 17</td>
                        <td className="px-2.5 py-1">Colasanti Valerio</td>
                        <td className="px-2.5 py-1">Alessandro Conti</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {(sheetError || sheetSuccess) && (
              <div
                className={`px-3 py-2 rounded-lg text-xs flex items-center justify-between gap-2 border ${
                  sheetError
                    ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                    : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                }`}
              >
                <span>{sheetError || sheetSuccess}</span>
                <button
                  type="button"
                  onClick={() => {
                    setSheetError(null);
                    setSheetSuccess(null);
                  }}
                  className="text-xs underline cursor-pointer"
                >
                  Chiudi
                </button>
              </div>
            )}
          </div>
        )}

        {/* MOBILE VIEW SWITCHER (< lg) */}
        <div className="lg:hidden px-4 py-2 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setMobileTab('roster')}
              className={`py-2 px-3 rounded-md text-xs font-semibold transition whitespace-nowrap cursor-pointer ${
                mobileTab === 'roster'
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              1. Gara & Rosa ({convocatiCount}/{MAX_CONVOCATI_LIMIT})
            </button>
            <button
              type="button"
              onClick={() => setMobileTab('output')}
              className={`py-2 px-3 rounded-md text-xs font-semibold transition whitespace-nowrap cursor-pointer ${
                mobileTab === 'output'
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-2xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              2. WhatsApp & Stampa
            </button>
          </div>
        </div>

        {/* MAIN SPLIT WORKSPACE (MASSIMO SPAZIO ALLA LISTA GIOCATORI) */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[1fr_430px] xl:grid-cols-[1fr_470px]">
          {/* COLONNA SINISTRA: GARA + FILTRI + ELENCO GIOCATORI AMPIO E STABILE */}
          <div
            className={`${
              mobileTab === 'roster' ? 'flex' : 'hidden lg:flex'
            } flex-col min-h-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950`}
          >
            {/* 1. SELEZIONE GARA & PARAMETRI RAPIDI (compatto, zero box annidati) */}
            <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200 dark:border-slate-800 space-y-3 shrink-0 bg-slate-50/50 dark:bg-slate-900/30">
              {partite.length > 0 && (
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    <Calendar className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0" />
                    <select
                      id="select-convocazioni-partita"
                      value={selectedPartitaId}
                      onChange={(e) => setSelectedPartitaId(e.target.value)}
                      className="w-full text-xs sm:text-sm font-semibold px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-sky-600 focus:outline-hidden"
                    >
                      {partite.map((p) => {
                        const isDb = isDonBoscoGenzanoMatch(p);
                        return (
                          <option key={p.id} value={p.id}>
                            {isDb ? '[DON BOSCO] ' : ''}[{p.campionato}] {p.squadraCasa} vs{' '}
                            {p.squadraOspite} ({p.data} · {p.ora})
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  {currentPartita && (
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0 tabular-nums">
                      {detectedClub === 'P.G.S. DON BOSCO GENZANO'
                        ? 'Riservata Admin'
                        : currentPartita.isCynthiaCasa
                        ? 'In Casa'
                        : 'In Trasferta'}{' '}
                      · Gara {currentPartita.ora || oraGaraCustom || '--:--'}
                    </span>
                  )}
                </div>
              )}

              {/* Ritrovo, Luogo, Mister e Note in una riga ordinata */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                {/* Ritrovo */}
                <div className="sm:col-span-5">
                  <div className="flex items-center justify-between mb-1">
                    <label
                      htmlFor="input-convocazioni-ora-ritrovo-main"
                      className="text-[11px] font-medium text-slate-600 dark:text-slate-400"
                    >
                      Ritrovo
                    </label>
                    <div className="flex items-center gap-1">
                      {[90, 75, 60].map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => handleApplyPresetMinutesBefore(m)}
                          className="text-[10px] font-medium px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-sky-500 hover:text-sky-700 dark:hover:text-sky-300 cursor-pointer tabular-nums"
                          title={`Imposta ritrovo a ${m} minuti prima`}
                        >
                          -{m}m
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      id="input-convocazioni-ora-ritrovo-main"
                      type="time"
                      value={currentRitrovoTime}
                      onChange={(e) => handleRitrovoTimeChange(e.target.value)}
                      className="w-24 text-xs font-semibold px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-sky-600 focus:outline-hidden tabular-nums shrink-0"
                    />
                    <input
                      type="text"
                      value={ritrovoLuogo}
                      onChange={(e) => handleRitrovoLuogoChange(e.target.value)}
                      placeholder="Luogo ritrovo..."
                      className="w-full min-w-0 text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-sky-600 focus:outline-hidden"
                    />
                  </div>
                </div>

                {/* Mister */}
                <div className="sm:col-span-5">
                  <div className="flex items-center justify-between mb-1">
                    <label
                      htmlFor="input-convocazioni-mister-name"
                      className="text-[11px] font-medium text-slate-600 dark:text-slate-400"
                    >
                      Mister
                    </label>
                    <button
                      type="button"
                      onClick={handleResetOfficialMister}
                      className="text-[10px] font-medium text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
                    >
                      Predefinito
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      id="input-convocazioni-mister-name"
                      type="text"
                      value={misterName}
                      onChange={(e) => handleMisterChange(e.target.value)}
                      placeholder="Nome Mister..."
                      className="w-full min-w-0 text-xs font-medium px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-sky-600 focus:outline-hidden"
                    />
                    {coachEntries.length > 0 && (
                      <select
                        id="select-roster-coach"
                        value=""
                        onChange={(e) => {
                          if (e.target.value) handleMisterChange(e.target.value);
                        }}
                        className="w-8 px-1 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 cursor-pointer shrink-0"
                        title="Scegli rapidamente da elenco mister"
                        aria-label="Scegli rapidamente Mister"
                      >
                        <option value="">▾</option>
                        {coachEntries.map(([cat, coachName]) => (
                          <option key={`${cat}_${coachName}`} value={String(coachName)}>
                            {String(coachName)} ({cat})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>

                {/* Toggle Note */}
                <div className="sm:col-span-2 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setShowNotesField((v) => !v)}
                    className={`w-full py-1.5 px-2.5 rounded-lg border text-xs font-medium flex items-center justify-center gap-1 transition cursor-pointer whitespace-nowrap ${
                      showNotesField || noteMister.trim()
                        ? 'border-sky-300 dark:border-sky-700 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-200'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span>Note</span>
                    {showNotesField ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {showNotesField && (
                <textarea
                  value={noteMister}
                  onChange={(e) => setNoteMister(e.target.value)}
                  rows={2}
                  placeholder="Indicazioni o note per la squadra (es. documento obbligatorio, divisa di rappresentanza)..."
                  className="w-full text-xs px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-sky-600 focus:outline-hidden"
                />
              )}
            </div>

            {/* 2. BARRA FILTRI & AZIONI ROSA (tutto in un solo punto, zero duplicati) */}
            <div className="px-4 sm:px-6 py-3 border-b border-slate-200 dark:border-slate-800 space-y-2.5 shrink-0 bg-white dark:bg-slate-950">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <div className="sm:col-span-4 relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Cerca giocatore, N°..."
                    value={searchPlayer}
                    onChange={(e) => setSearchPlayer(e.target.value)}
                    className="w-full text-xs pl-8 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-sky-600 focus:outline-hidden"
                  />
                </div>

                <div className="sm:col-span-3">
                  <select
                    value={selectedClubFilter}
                    onChange={(e) => setSelectedClubFilter(e.target.value)}
                    className="w-full text-xs px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-sky-600 focus:outline-hidden"
                    aria-label="Filtra per società"
                  >
                    <option value="ALL">Tutte le società ({giocatori.length})</option>
                    {detectedSocietaList.map((soc) => (
                      <option key={soc} value={soc}>
                        {soc}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <select
                    value={selectedCategoryFilter}
                    onChange={(e) => setSelectedCategoryFilter(e.target.value)}
                    className="w-full text-xs px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-sky-600 focus:outline-hidden"
                    aria-label="Filtra per categoria"
                  >
                    {matchedCategory && (
                      <option value={matchedCategory}>Rosa gara: {matchedCategory}</option>
                    )}
                    <option value="ALL">Tutte le categorie ({giocatori.length})</option>
                    {availableCategories
                      .filter((c) => !matchedCategory || !isCategoryMatch(c, matchedCategory))
                      .map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <select
                    value={filterRuolo}
                    onChange={(e) => setFilterRuolo(e.target.value)}
                    className="w-full text-xs px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-sky-600 focus:outline-hidden"
                    aria-label="Filtra per ruolo"
                  >
                    <option value="ALL">Ruoli: Tutti</option>
                    <option value="P">Portieri (P)</option>
                    <option value="D">Difensori (D)</option>
                    <option value="C">Centrocampisti (C)</option>
                    <option value="A">Attaccanti (A)</option>
                  </select>
                </div>
              </div>

              {/* Barra vista + azioni lista + contatore */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setRosterViewFilter('all')}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition cursor-pointer whitespace-nowrap ${
                      rosterViewFilter === 'all'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Rosa
                  </button>
                  <button
                    type="button"
                    onClick={() => setRosterViewFilter('selected')}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition cursor-pointer whitespace-nowrap tabular-nums ${
                      rosterViewFilter === 'selected'
                        ? 'bg-white dark:bg-slate-800 text-sky-700 dark:text-sky-300 shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Selezionati ({convocatiCount})
                  </button>
                  <button
                    id="btn-filter-history"
                    type="button"
                    onClick={() => setRosterViewFilter('history')}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition cursor-pointer whitespace-nowrap tabular-nums ${
                      rosterViewFilter === 'history'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Storico ({playersWithHistoryCount})
                  </button>
                </div>

                <div className="flex items-center gap-3 flex-wrap text-xs">
                  <button
                    id="btn-convocazioni-select-all"
                    type="button"
                    onClick={handleSelectAll}
                    className="inline-flex items-center gap-1 font-medium text-sky-700 dark:text-sky-400 hover:underline cursor-pointer whitespace-nowrap"
                  >
                    <CheckSquare className="w-3.5 h-3.5" />
                    <span>Seleziona tutti</span>
                  </button>

                  <button
                    id="btn-convocazioni-deselect-all"
                    type="button"
                    onClick={handleDeselectAll}
                    className="inline-flex items-center gap-1 font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:underline cursor-pointer whitespace-nowrap"
                  >
                    <Square className="w-3.5 h-3.5" />
                    <span>Deseleziona</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsAddingPlayer((v) => !v)}
                    className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer whitespace-nowrap"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>+ Atleta</span>
                  </button>

                  <span
                    id="indicatore-visuale-convocati-counter"
                    className={`font-semibold tabular-nums whitespace-nowrap ${
                      convocatiCount >= MAX_CONVOCATI_LIMIT
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {convocatiCount}/{MAX_CONVOCATI_LIMIT}
                    {convocatiAggregati.length > 0
                      ? ` (+${convocatiAggregati.length} aggreg.)`
                      : ''}
                  </span>
                </div>
              </div>

              {/* Form aggiunta atleta compatto */}
              {isAddingPlayer && (
                <form
                  onSubmit={handleAddPlayer}
                  className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 flex flex-wrap gap-2 animate-in fade-in duration-150"
                >
                  <input
                    type="text"
                    required
                    placeholder="Cognome e Nome"
                    value={newPlayerName}
                    onChange={(e) => setNewPlayerName(e.target.value)}
                    className="flex-1 min-w-[150px] text-xs px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                  <select
                    value={newPlayerSquadra}
                    onChange={(e) => setNewPlayerSquadra(e.target.value)}
                    className="text-xs px-2 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    <option value="CYNTHIA 1920">CYNTHIA 1920</option>
                    <option value="ACADEMY CYNTHIA GENZANO">ACADEMY CYNTHIA</option>
                    <option value="ALBACYNTHIA">ALBACYNTHIA</option>
                    <option value="P.G.S. DON BOSCO GENZANO">DON BOSCO GENZANO</option>
                  </select>
                  <input
                    type="text"
                    placeholder="Categoria"
                    value={newPlayerCategoria}
                    onChange={(e) => setNewPlayerCategoria(e.target.value)}
                    className="w-28 text-xs px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                  <input
                    type="text"
                    placeholder="Ruolo"
                    value={newPlayerRuolo}
                    onChange={(e) => setNewPlayerRuolo(e.target.value)}
                    className="w-16 text-xs px-2 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                  <input
                    type="text"
                    placeholder="Anno"
                    value={newPlayerAnnoNascita}
                    onChange={(e) => setNewPlayerAnnoNascita(e.target.value)}
                    className="w-16 text-xs px-2 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                  <input
                    type="text"
                    placeholder="N°"
                    value={newPlayerNumero}
                    onChange={(e) => setNewPlayerNumero(e.target.value)}
                    className="w-12 text-xs px-2 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-md bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    Aggiungi
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsAddingPlayer(false)}
                    className="px-2 py-1.5 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                  >
                    Annulla
                  </button>
                </form>
              )}

              {/* Banner unico notifiche/warning */}
              {(convocatiLimitWarning || feedbackBanner) && (
                <div
                  className={`px-3 py-2 rounded-lg border text-xs flex items-center justify-between gap-2 ${
                    convocatiLimitWarning || feedbackBanner?.type === 'error'
                      ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                      : feedbackBanner?.type === 'success'
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                      : 'bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-800 text-sky-900 dark:text-sky-200'
                  }`}
                >
                  <span className="truncate">
                    {convocatiLimitWarning || feedbackBanner?.message}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    {feedbackBanner?.linkUrl && (
                      <a
                        href={feedbackBanner.linkUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold underline"
                      >
                        <span>{feedbackBanner.linkLabel || 'Apri'}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setConvocatiLimitWarning(null);
                        setFeedbackBanner(null);
                      }}
                      className="font-semibold underline cursor-pointer"
                    >
                      OK
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* 3. LISTA GIOCATORI AMPIA (occupa tutta l'altezza residua, ordine stabile al click) */}
            <div
              ref={rosterScrollRef}
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain divide-y divide-slate-100 dark:divide-slate-800/80"
            >
              {giocatori.length === 0 ? (
                <div className="h-full min-h-[260px] p-6 flex flex-col items-center justify-center text-center gap-3">
                  <Users className="w-8 h-8 text-slate-300 dark:text-slate-700" />
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                      Nessuna rosa caricata
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
                      Apri Sorgente Rose per collegare il Foglio Google della società o caricare un
                      file CSV delle rose.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowSourceDrawer(true)}
                    className="px-4 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    Configura Sorgente Rose
                  </button>
                </div>
              ) : filteredGiocatori.length === 0 ? (
                <div className="h-full min-h-[240px] p-6 flex flex-col items-center justify-center text-center gap-2.5">
                  <AlertTriangle className="w-6 h-6 text-amber-500" />
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {rosterViewFilter === 'selected'
                      ? 'Nessun giocatore selezionato per questa gara'
                      : 'Nessun atleta corrisponde ai filtri attuali'}
                  </p>
                  {rosterViewFilter !== 'all' ? (
                    <button
                      type="button"
                      onClick={() => setRosterViewFilter('all')}
                      className="text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
                    >
                      Torna a tutta la rosa
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategoryFilter('ALL');
                        setSelectedClubFilter('ALL');
                        setSearchPlayer('');
                        setFilterRuolo('ALL');
                      }}
                      className="text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
                    >
                      Mostra tutte le categorie e società
                    </button>
                  )}
                </div>
              ) : (
                filteredGiocatori.map((g) => {
                  const isFromOtherTeam =
                    matchedCategory &&
                    g.categoria &&
                    !isCategoryMatch(g.categoria, matchedCategory);
                  const prevCount = historicalConvocazioniStats[g.id] || 0;
                  const societaAppartenenza = (g.societa || g.squadra || 'CYNTHIA 1920').trim();
                  const isFromSameClub = isPlayerInClub(g, detectedClub);

                  // Metadati compatti con separatore tipografico (zero-pill)
                  const metaParts: string[] = [];
                  if (g.annoNascita) metaParts.push(g.annoNascita);
                  if (g.ruolo) metaParts.push(g.ruolo);
                  if (selectedClubFilter === 'ALL' || !isFromSameClub) {
                    metaParts.push(societaAppartenenza);
                  }
                  if (isFromSameClub && isFromOtherTeam && g.categoria) {
                    metaParts.push(`da ${g.categoria}`);
                  }
                  if (prevCount > 0) {
                    metaParts.push(`${prevCount} ${prevCount === 1 ? 'gara' : 'gare'}`);
                  }

                  return (
                    <div
                      key={g.id}
                      onClick={() => togglePlayer(g.id)}
                      className={`group px-4 sm:px-6 min-h-[44px] py-2 flex items-center justify-between gap-3 transition-colors select-none ${
                        !isFromSameClub
                          ? 'opacity-50 cursor-not-allowed bg-slate-50/40 dark:bg-slate-900/30'
                          : g.selezionato
                          ? 'bg-sky-50/80 dark:bg-sky-950/35 hover:bg-sky-100/70 dark:hover:bg-sky-950/50 cursor-pointer'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-900/60 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <input
                          type="checkbox"
                          checked={g.selezionato}
                          disabled={!isFromSameClub}
                          onChange={() => {}}
                          aria-label={`Seleziona ${g.nome}`}
                          className="w-4 h-4 rounded-sm accent-sky-700 cursor-pointer shrink-0 disabled:cursor-not-allowed"
                        />

                        {g.numero && (
                          <span className="w-6 text-right font-mono text-xs text-slate-400 dark:text-slate-500 tabular-nums shrink-0">
                            {g.numero}
                          </span>
                        )}

                        <div className="min-w-0 flex-1 flex flex-col sm:flex-row sm:items-baseline sm:gap-2.5">
                          <span
                            className={`text-sm truncate ${
                              g.selezionato
                                ? 'font-semibold text-sky-950 dark:text-white'
                                : 'font-medium text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            {g.nome}
                          </span>

                          {metaParts.length > 0 && (
                            <span className="text-xs text-slate-500 dark:text-slate-400 truncate tabular-nums">
                              {metaParts.join(' · ')}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {!isFromSameClub ? (
                          <span className="inline-flex items-center gap-1 text-[11px] text-rose-600 dark:text-rose-400 whitespace-nowrap">
                            <Lock className="w-3 h-3" />
                            <span className="hidden sm:inline">Altra società</span>
                          </span>
                        ) : g.selezionato ? (
                          <Check className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0" />
                        ) : null}

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemovePlayer(g.id);
                          }}
                          className="p-1.5 rounded-md text-slate-300 dark:text-slate-600 hover:text-rose-600 dark:hover:text-rose-400 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition cursor-pointer"
                          title="Rimuovi atleta dalla lista"
                          aria-label={`Rimuovi ${g.nome}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* COLONNA DESTRA: ANTEPRIMA WHATSAPP & STAMPA / EXPORT */}
          <aside
            className={`${
              mobileTab === 'output' ? 'flex' : 'hidden lg:flex'
            } flex-col min-h-0 bg-slate-50/70 dark:bg-slate-900/60`}
          >
            {/* Switch tab colonna destra */}
            <div className="px-4 sm:px-5 pt-3.5 pb-2.5 border-b border-slate-200 dark:border-slate-800 shrink-0">
              <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setRightTab('whatsapp')}
                  className={`py-1.5 px-3 rounded-md text-xs font-semibold transition whitespace-nowrap cursor-pointer ${
                    rightTab === 'whatsapp'
                      ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Messaggio WhatsApp
                </button>
                <button
                  type="button"
                  onClick={() => setRightTab('export')}
                  className={`py-1.5 px-3 rounded-md text-xs font-semibold transition whitespace-nowrap cursor-pointer ${
                    rightTab === 'export'
                      ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  PDF & Esportazioni
                </button>
              </div>
            </div>

            {rightTab === 'whatsapp' ? (
              <div className="flex-1 min-h-0 flex flex-col p-4 sm:p-5 gap-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-600 dark:text-slate-400">
                    Testo pronto e modificabile
                  </span>
                  {editedWhatsAppText !== null && (
                    <button
                      id="btn-reset-whatsapp-text"
                      type="button"
                      onClick={() => setEditedWhatsAppText(null)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Ripristina automatico</span>
                    </button>
                  )}
                </div>

                <textarea
                  id="textarea-whatsapp-preview"
                  value={activeWhatsAppText}
                  onChange={(e) => setEditedWhatsAppText(e.target.value)}
                  placeholder="Seleziona i giocatori per generare il messaggio..."
                  aria-label="Modifica testo messaggio WhatsApp"
                  className="flex-1 min-h-[240px] w-full rounded-lg p-3.5 text-xs sm:text-[13px] leading-relaxed font-sans bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800 focus:ring-2 focus:ring-sky-600 focus:outline-hidden resize-none"
                />

                <div className="space-y-2 shrink-0">
                  <button
                    id="btn-whatsapp-send-direct"
                    type="button"
                    onClick={handleOpenWhatsApp}
                    className="w-full py-2.5 px-4 min-h-[42px] rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm transition flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    <span>Invia su WhatsApp</span>
                  </button>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      id="btn-whatsapp-copy-text"
                      type="button"
                      onClick={handleCopy}
                      className="py-2 px-3 min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium text-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {copied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Copiato</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copia testo</span>
                        </>
                      )}
                    </button>

                    <button
                      id="btn-whatsapp-share-native"
                      type="button"
                      onClick={handleWebShare}
                      className="py-2 px-3 min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium text-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Condividi</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-6">
                {/* Sezione PDF Mister */}
                <div className="space-y-3">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                      Scheda PDF per il Mister
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Scegli se includere tutta la rosa da spuntare a penna o la distinta convocati.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800">
                    <button
                      id="btn-pdf-mode-all"
                      type="button"
                      onClick={() => setPdfModalita('tutta_la_rosa')}
                      className={`py-2 px-2 rounded-md text-xs font-medium transition cursor-pointer whitespace-nowrap ${
                        pdfModalita === 'tutta_la_rosa'
                          ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-2xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Foglio Spunta Rosa
                    </button>
                    <button
                      id="btn-pdf-mode-selected"
                      type="button"
                      onClick={() => setPdfModalita('solo_convocati')}
                      className={`py-2 px-2 rounded-md text-xs font-medium transition cursor-pointer whitespace-nowrap tabular-nums ${
                        pdfModalita === 'solo_convocati'
                          ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-2xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Convocati ({convocatiCount}/{MAX_CONVOCATI_LIMIT})
                    </button>
                  </div>

                  <button
                    id="btn-preview-pdf-mister-main"
                    type="button"
                    disabled={isGeneratingPdf}
                    onClick={() => handleOpenPdfPreview()}
                    className="w-full py-2.5 px-4 min-h-[40px] rounded-lg bg-sky-700 hover:bg-sky-800 text-white font-semibold text-xs transition flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    <Eye className="w-4 h-4" />
                    <span>Anteprima Live PDF</span>
                  </button>

                  <div className="grid grid-cols-3 gap-2">
                    <button
                      id="btn-download-pdf-mister"
                      type="button"
                      disabled={isGeneratingPdf}
                      onClick={() => handleDownloadPdf()}
                      className="py-2 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium text-xs transition flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Scarica</span>
                    </button>

                    <button
                      id="btn-print-pdf-mister"
                      type="button"
                      disabled={isGeneratingPdf}
                      onClick={() => handlePrintPdf()}
                      className="py-2 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium text-xs transition flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Stampa</span>
                    </button>

                    <button
                      id="btn-share-pdf-mister"
                      type="button"
                      disabled={isGeneratingPdf}
                      onClick={() => handleSharePdf()}
                      className="py-2 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium text-xs transition flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Invia</span>
                    </button>
                  </div>
                </div>

                {/* Sezione Esportazione File & Google Drive */}
                <div className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                      Esporta Dati & Google Drive
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Archivia la distinta in locale o crea un documento direttamente su Drive.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      id="btn-convocazioni-download-csv"
                      type="button"
                      onClick={handleDownloadCsv}
                      className="py-2.5 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium text-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Scarica CSV</span>
                    </button>

                    <button
                      id="btn-export-convocati-json"
                      type="button"
                      onClick={handleExportConvocatiJson}
                      className="py-2.5 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium text-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-amber-600" />
                      <span>Esporta JSON</span>
                    </button>

                    <button
                      id="btn-convocazioni-export-google-sheets"
                      type="button"
                      disabled={isExportingGoogleSheet}
                      onClick={handleStartExportGoogleSheet}
                      className="py-2.5 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium text-xs transition flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                      <span>{isExportingGoogleSheet ? 'Creazione...' : 'Foglio Google'}</span>
                    </button>

                    <button
                      id="btn-convocazioni-export-google-docs"
                      type="button"
                      disabled={isExportingGoogleDoc}
                      onClick={handleStartExportGoogleDoc}
                      className="py-2.5 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium text-xs transition flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5 text-sky-600" />
                      <span>{isExportingGoogleDoc ? 'Creazione...' : 'Google Doc'}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </aside>
        </div>
      </div>

      {/* Modal Anteprima Live PDF */}
      <ConvocazioniPdfPreviewModal
        isOpen={showPdfPreviewModal}
        onClose={() => setShowPdfPreviewModal(false)}
        options={getPdfOptions(pdfModalita)}
        onDownloadPdf={(m) => handleDownloadPdf(m)}
        onPrintPdf={(m) => handlePrintPdf(m)}
        onTogglePlayer={(id) => togglePlayer(id)}
        onUpdateRitrovoTime={(newTime) => handleRitrovoTimeChange(newTime)}
        onUpdateMisterName={(newMister) => handleMisterChange(newMister)}
      />

      {/* Modal Selettore Foglio Rose da Google Drive */}
      <GoogleDrivePickerModal
        isOpen={isDrivePickerOpenForConvocazioni}
        onClose={() => setIsDrivePickerOpenForConvocazioni(false)}
        title="Seleziona Foglio Rose da Google Drive"
        description="Scegli il foglio Google Sheets con l'elenco dei giocatori e dello staff"
        onSelectSheet={(selected) => {
          const fullUrl = `https://docs.google.com/spreadsheets/d/${selected.sheetId}`;
          setConfig((prev) => ({
            ...prev,
            sheetUrl: fullUrl,
            tabName: selected.tabName || '',
          }));
          handleFetchSheet(fullUrl, selected.tabName);
          setIsDrivePickerOpenForConvocazioni(false);
        }}
      />

      {/* Conferma Google Sheets */}
      {showGoogleSheetConfirmModal && (
        <div className="fixed inset-0 z-60 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 max-w-md w-full shadow-2xl space-y-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Crea Foglio Google Sheets
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Salvataggio su Google Drive ({googleUser?.email || 'Google Workspace'})
              </p>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 space-y-1 font-mono">
              <p>
                Partita: {currentPartita?.squadraCasa || squadraCasaCustom} vs{' '}
                {currentPartita?.squadraOspite || squadraOspiteCustom}
              </p>
              <p>Data: {currentPartita?.data || dataGaraCustom || 'Da definire'}</p>
              <p>Convocati: {convocati.length} atleti</p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowGoogleSheetConfirmModal(false)}
                className="px-3.5 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Annulla
              </button>
              <button
                type="button"
                onClick={handleConfirmCreateGoogleSheet}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-sky-700 hover:bg-sky-800 text-white cursor-pointer"
              >
                Conferma e Crea
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Conferma Google Docs */}
      {showGoogleDocConfirmModal && (
        <div className="fixed inset-0 z-60 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 max-w-md w-full shadow-2xl space-y-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Crea Documento Google Docs
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Salvataggio su Google Drive ({googleUser?.email || 'Google Workspace'})
              </p>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 space-y-1 font-mono">
              <p>
                Partita: {currentPartita?.squadraCasa || squadraCasaCustom} vs{' '}
                {currentPartita?.squadraOspite || squadraOspiteCustom}
              </p>
              <p>Data: {currentPartita?.data || dataGaraCustom || 'Da definire'}</p>
              <p>Convocati: {convocati.length} atleti</p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowGoogleDocConfirmModal(false)}
                className="px-3.5 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Annulla
              </button>
              <button
                type="button"
                onClick={handleConfirmCreateGoogleDoc}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-sky-700 hover:bg-sky-800 text-white cursor-pointer"
              >
                Conferma e Crea
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
