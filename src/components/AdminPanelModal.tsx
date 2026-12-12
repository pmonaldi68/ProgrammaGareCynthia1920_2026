import React, { useState, useEffect } from 'react';
import {
  Lock,
  Unlock,
  Shield,
  RefreshCw,
  Sheet,
  Github,
  X,
  Eye,
  EyeOff,
  LogOut,
  AlertCircle,
  Sun,
  Moon,
  Laptop,
  BellRing,
  FileDown,
  Check,
  Users,
  ChevronRight,
  ExternalLink,
  Archive,
  FileCode,
  FileSpreadsheet,
  Mail,
  Building2,
} from 'lucide-react';
import { useTheme, COLOR_THEME_OPTIONS, PrimaryColor } from '../context/ThemeContext';
import { sendWebNotification, requestNotificationPermission } from '../services/notificationService';
import { GoogleSignInButton } from './GoogleSignInButton';

interface AdminPanelModalProps {
  isOpen: boolean;
  onClose: () => void;
  isLoading: boolean;
  onRefresh: () => void;
  onOpenSheetConfig: () => void;
  onOpenGitHubGuide: () => void;
  onOpenPdfExport?: () => void;
  onOpenConvocazioni?: () => void;
  onOpenPecManager?: () => void;
  onOpenImpegnoCampi?: () => void;
  sheetUrl: string;
  totalPartiteCount?: number;
  publicPartiteCount?: number;
  homeMatchesCount?: number;
  donBoscoCount?: number;
}

const ADMIN_PASSWORD = '9M0n@1di#!';
const AUTH_STORAGE_KEY = 'cynthia_admin_authenticated_v2';

type AdminTab = 'main' | 'data' | 'system';

export const AdminPanelModal: React.FC<AdminPanelModalProps> = ({
  isOpen,
  onClose,
  isLoading,
  onRefresh,
  onOpenSheetConfig,
  onOpenGitHubGuide,
  onOpenPdfExport,
  onOpenConvocazioni,
  onOpenPecManager,
  onOpenImpegnoCampi,
  sheetUrl,
  totalPartiteCount,
  publicPartiteCount,
  homeMatchesCount,
  donBoscoCount,
}) => {
  const { theme, setTheme, resolvedTheme, primaryColor, setPrimaryColor } = useTheme();

  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(AUTH_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const [activeTab, setActiveTab] = useState<AdminTab>('main');
  const [inputPassword, setInputPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [notificationTestStatus, setNotificationTestStatus] = useState<string | null>(null);

  // Blocco scroll body e chiusura con tasto ESC
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (inputPassword === ADMIN_PASSWORD) {
      setIsAuthenticated(true);
      setAuthError(null);
      setInputPassword('');
      try {
        sessionStorage.setItem(AUTH_STORAGE_KEY, 'true');
      } catch {
        // Ignora
      }
    } else {
      setAuthError('Password non corretta. Riprova.');
    }
  };

  const handleLogout = () => {
    setIsAuthenticated(false);
    setInputPassword('');
    setAuthError(null);
    try {
      sessionStorage.removeItem(AUTH_STORAGE_KEY);
    } catch {
      // Ignora
    }
  };

  const handleTestNotification = async () => {
    setNotificationTestStatus('Richiesta autorizzazione...');
    try {
      const perm = await requestNotificationPermission();
      if (perm === 'granted') {
        setNotificationTestStatus('Notifica di prova inviata.');
        await sendWebNotification(
          'ASD Cynthia 1920 — Test Notifica',
          'Notifiche Web Push attive per variazioni di orario e campo.'
        );
      } else {
        setNotificationTestStatus('Autorizzazione negata nel browser.');
      }
    } catch {
      setNotificationTestStatus('Errore durante invio notifica.');
    }
    setTimeout(() => setNotificationTestStatus(null), 4000);
  };

  // Riepilogo sintetico unboxed
  const summaryParts: string[] = [];
  if (totalPartiteCount !== undefined) summaryParts.push(`${totalPartiteCount} gare totali`);
  if (publicPartiteCount !== undefined && publicPartiteCount !== totalPartiteCount) {
    summaryParts.push(`${publicPartiteCount} pubbliche`);
  }
  if (homeMatchesCount !== undefined) summaryParts.push(`${homeMatchesCount} in casa`);
  if (donBoscoCount !== undefined && donBoscoCount > 0) {
    summaryParts.push(`${donBoscoCount} riservate Don Bosco`);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-slate-950/65 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Area Amministrazione"
        className={`relative w-full ${
          isAuthenticated ? 'max-w-3xl' : 'max-w-md'
        } max-h-[92vh] flex flex-col bg-white dark:bg-slate-950 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden text-slate-900 dark:text-slate-100 animate-in zoom-in-95 duration-150`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar Minimale */}
        <header className="px-4 sm:px-6 py-3.5 bg-white dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-sky-700 text-white flex items-center justify-center shrink-0">
              <Shield className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold tracking-tight text-slate-900 dark:text-white truncate">
                Area Amministrazione
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
                {isAuthenticated && summaryParts.length > 0
                  ? summaryParts.join(' · ')
                  : 'ASD Cynthia 1920 · Stagione 2026/2027'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isAuthenticated && (
              <>
                <GoogleSignInButton variant="compact" />
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-900 transition cursor-pointer whitespace-nowrap"
                  title="Disconnetti sessione amministratore"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Esci</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              title="Chiudi"
              aria-label="Chiudi area amministrazione"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Navigazione Schede (visibile solo dopo accesso) */}
        {isAuthenticated && (
          <nav
            aria-label="Sezioni amministrazione"
            className="px-4 sm:px-6 pt-2.5 pb-2.5 bg-slate-50/70 dark:bg-slate-900/40 border-b border-slate-200 dark:border-slate-800 shrink-0"
          >
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 max-w-md">
              <button
                type="button"
                onClick={() => setActiveTab('main')}
                className={`py-1.5 px-3 rounded-md text-xs font-semibold transition whitespace-nowrap cursor-pointer ${
                  activeTab === 'main'
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Operativo
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('data')}
                className={`py-1.5 px-3 rounded-md text-xs font-semibold transition whitespace-nowrap cursor-pointer ${
                  activeTab === 'data'
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Dati & Codice
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('system')}
                className={`py-1.5 px-3 rounded-md text-xs font-semibold transition whitespace-nowrap cursor-pointer ${
                  activeTab === 'system'
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Aspetto
              </button>
            </div>
          </nav>
        )}

        {/* Contenuto Principale */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6">
          {!isAuthenticated ? (
            /* Schermata Login Minimale */
            <form onSubmit={handleLogin} className="space-y-4 py-2">
              <div className="flex items-start gap-3 pb-2 border-b border-slate-100 dark:border-slate-800/80">
                <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sky-700 dark:text-sky-400 flex items-center justify-center shrink-0">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
                    Accesso Riservato Staff
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                    Inserisci la password amministratore per gestire convocazioni, impegno campi e
                    sorgenti dati.
                  </p>
                </div>
              </div>

              <div>
                <label
                  htmlFor="admin-password-input"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="admin-password-input"
                    type={showPassword ? 'text' : 'password'}
                    value={inputPassword}
                    onChange={(e) => {
                      setInputPassword(e.target.value);
                      if (authError) setAuthError(null);
                    }}
                    placeholder="Inserisci password..."
                    autoFocus
                    autoComplete="current-password"
                    className="w-full px-3.5 py-2.5 pr-10 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-600 transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-1 cursor-pointer"
                    title={showPassword ? 'Nascondi password' : 'Mostra password'}
                    aria-label={showPassword ? 'Nascondi password' : 'Mostra password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {authError && (
                  <p className="text-xs text-rose-600 dark:text-rose-400 font-medium mt-1.5 flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{authError}</span>
                  </p>
                )}
              </div>

              <button
                type="submit"
                className="w-full py-2.5 px-4 min-h-[42px] rounded-lg text-sm font-semibold text-white bg-sky-700 hover:bg-sky-800 transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <Unlock className="w-4 h-4" />
                <span>Accedi</span>
              </button>
            </form>
          ) : (
            <>
              {/* TAB 1: OPERATIVO */}
              {activeTab === 'main' && (
                <div className="space-y-6">
                  {/* Strumenti Principali in griglia pulita 2 colonne */}
                  <section className="space-y-2.5">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Gestione Gara & Segreteria
                    </h4>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {onOpenConvocazioni && (
                        <button
                          id="admin-btn-convocazioni"
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenConvocazioni();
                          }}
                          className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 hover:border-sky-400 dark:hover:border-sky-600 hover:bg-sky-50/40 dark:hover:bg-sky-950/20 text-left transition flex items-center justify-between gap-3 cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-lg bg-sky-700 text-white flex items-center justify-center shrink-0">
                              <Users className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                Convocazioni Gara
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                Rose, PDF Mister e WhatsApp
                              </div>
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                        </button>
                      )}

                      {onOpenImpegnoCampi && (
                        <button
                          id="admin-btn-impegno-campi"
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenImpegnoCampi();
                          }}
                          className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 hover:border-sky-400 dark:hover:border-sky-600 hover:bg-sky-50/40 dark:hover:bg-sky-950/20 text-left transition flex items-center justify-between gap-3 cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-lg bg-slate-800 dark:bg-slate-700 text-white flex items-center justify-center shrink-0">
                              <Building2 className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                Impegno Campi
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400 truncate tabular-nums">
                                Gare interne A4{homeMatchesCount !== undefined ? ` · ${homeMatchesCount}` : ''}
                              </div>
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                        </button>
                      )}

                      <button
                        id="admin-btn-refresh"
                        type="button"
                        onClick={() => onRefresh()}
                        disabled={isLoading}
                        className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 hover:border-sky-400 dark:hover:border-sky-600 hover:bg-sky-50/40 dark:hover:bg-sky-950/20 text-left transition flex items-center justify-between gap-3 disabled:opacity-60 cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-sky-700 dark:text-sky-400 flex items-center justify-center shrink-0">
                            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                              {isLoading ? 'Sincronizzazione...' : 'Aggiorna Dati Partite'}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              Ricarica calendario da Google Sheets
                            </div>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                      </button>

                      {onOpenPdfExport && (
                        <button
                          id="admin-btn-export-pdf"
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenPdfExport();
                          }}
                          className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 hover:border-sky-400 dark:hover:border-sky-600 hover:bg-sky-50/40 dark:hover:bg-sky-950/20 text-left transition flex items-center justify-between gap-3 cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center shrink-0">
                              <FileDown className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                Report Gare PDF
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                Elenco settimanale A4 stampabile
                              </div>
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                        </button>
                      )}
                    </div>
                  </section>

                  {/* Servizi Esterni & Account */}
                  <section className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Comunicazioni & Workspace
                    </h4>

                    <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40">
                      {/* PEC & Forza Pubblica */}
                      <div className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <Mail className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-slate-900 dark:text-white">
                              PEC & Forza Pubblica Gare
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              Richieste Forza Pubblica e comunicazioni ufficiali
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <a
                            id="admin-btn-open-pec"
                            href="https://gestione-pec-forza-pubblica-gare-asd.ai.studio"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold transition whitespace-nowrap cursor-pointer"
                          >
                            <span>Apri PEC</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                          {onOpenPecManager && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenPecManager();
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition whitespace-nowrap cursor-pointer"
                            >
                              Dettagli
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Google Workspace */}
                      <div className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-slate-900 dark:text-white">
                              Google Workspace
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              Accesso Drive per esportazione Fogli Google e Documenti
                            </div>
                          </div>
                        </div>
                        <div className="shrink-0">
                          <GoogleSignInButton />
                        </div>
                      </div>
                    </div>
                  </section>

                  {/* Nota discreta Gare Riservate Don Bosco */}
                  {donBoscoCount !== undefined && donBoscoCount > 0 && (
                    <div className="px-3.5 py-2.5 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/50 dark:bg-amber-950/20 text-xs text-slate-700 dark:text-slate-300 flex items-center justify-between gap-3">
                      <span>
                        <strong className="text-slate-900 dark:text-white">
                          P.G.S. Don Bosco Genzano:
                        </strong>{' '}
                        {donBoscoCount}{' '}
                        {donBoscoCount === 1 ? 'gara riservata' : 'gare riservate'} visibili solo
                        in Area Admin (Convocazioni).
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: DATI & CODICE */}
              {activeTab === 'data' && (
                <div className="space-y-5">
                  <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40">
                    {/* Configura Google Sheets */}
                    <button
                      id="admin-btn-sheets"
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenSheetConfig();
                      }}
                      className="w-full p-3.5 text-left hover:bg-slate-50 dark:hover:bg-slate-900 transition flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Sheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 dark:text-white">
                            Configura Google Sheets
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            Modifica collegamento al foglio calendario e scheda attiva
                          </div>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>

                    {/* GitHub & Automazioni */}
                    <button
                      id="admin-btn-github"
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenGitHubGuide();
                      }}
                      className="w-full p-3.5 text-left hover:bg-slate-50 dark:hover:bg-slate-900 transition flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Github className="w-4 h-4 text-slate-700 dark:text-slate-300 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 dark:text-white">
                            GitHub & Automazioni
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            Repository, sync automatico e deployment GitHub Pages
                          </div>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>

                    {/* Scarica Tutto il Codice (ZIP) */}
                    <a
                      id="admin-btn-download-zip"
                      href="./cynthia1920-app-source.zip"
                      download="cynthia1920-app-source.zip"
                      className="w-full p-3.5 text-left hover:bg-slate-50 dark:hover:bg-slate-900 transition flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Archive className="w-4 h-4 text-slate-700 dark:text-slate-300 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 dark:text-white">
                            Scarica Codice Sorgente (ZIP)
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            Archivio completo con componenti, configurazioni e asset
                          </div>
                        </div>
                      </div>
                      <span className="text-xs font-medium text-sky-700 dark:text-sky-400 shrink-0">
                        ZIP
                      </span>
                    </a>

                    {/* Versione HTML Puro Standalone */}
                    <a
                      id="admin-btn-standalone-html"
                      href="./standalone.html"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full p-3.5 text-left hover:bg-slate-50 dark:hover:bg-slate-900 transition flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <FileCode className="w-4 h-4 text-slate-700 dark:text-slate-300 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 dark:text-white">
                            Versione HTML Standalone
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            File autonomo pronto senza build Node.js
                          </div>
                        </div>
                      </div>
                      <ExternalLink className="w-4 h-4 text-slate-400 shrink-0" />
                    </a>
                  </div>

                  {/* Foglio Attivo */}
                  {sheetUrl && (
                    <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0 truncate">
                        <span className="font-medium text-slate-600 dark:text-slate-400">
                          Foglio attivo:{' '}
                        </span>
                        <span className="font-mono text-slate-800 dark:text-slate-200">
                          {sheetUrl}
                        </span>
                      </div>
                      <a
                        href={sheetUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-sky-700 dark:text-sky-400 font-semibold hover:underline shrink-0"
                      >
                        <span>Apri</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: ASPETTO & SISTEMA */}
              {activeTab === 'system' && (
                <div className="space-y-6">
                  {/* Modalità Schermo */}
                  <section className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Modalità Schermo
                      </h4>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        Attivo: {resolvedTheme === 'dark' ? 'Scuro' : 'Chiaro'}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => setTheme('light')}
                        className={`py-2 px-3 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                          theme === 'light'
                            ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <Sun className="w-3.5 h-3.5" />
                        <span>Chiaro</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setTheme('dark')}
                        className={`py-2 px-3 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                          theme === 'dark'
                            ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <Moon className="w-3.5 h-3.5" />
                        <span>Scuro</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setTheme('system')}
                        className={`py-2 px-3 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                          theme === 'system'
                            ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <Laptop className="w-3.5 h-3.5" />
                        <span>Sistema</span>
                      </button>
                    </div>
                  </section>

                  {/* Tonalità Colore Principale */}
                  <section className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Tonalità Principale
                      </h4>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {COLOR_THEME_OPTIONS.find((c) => c.id === primaryColor)?.name}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {COLOR_THEME_OPTIONS.map((opt) => {
                        const isSel = primaryColor === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setPrimaryColor(opt.id as PrimaryColor)}
                            className={`px-3 py-2 rounded-lg border text-left flex items-center gap-2 transition cursor-pointer ${
                              isSel
                                ? 'border-sky-600 bg-sky-50/70 dark:bg-sky-950/40 text-slate-900 dark:text-white font-semibold'
                                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 hover:bg-slate-50 dark:hover:bg-slate-900 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <span
                              className="w-3.5 h-3.5 rounded-full shrink-0 flex items-center justify-center"
                              style={{ backgroundColor: opt.hex }}
                            >
                              {isSel && <Check className="w-2.5 h-2.5 text-white stroke-[3]" />}
                            </span>
                            <span className="text-xs truncate">{opt.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  {/* Notifiche Push */}
                  <section className="pt-2 border-t border-slate-200 dark:border-slate-800">
                    <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <BellRing className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 dark:text-white">
                            Notifiche Web Push
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {notificationTestStatus || 'Verifica invio avvisi su questo dispositivo'}
                          </div>
                        </div>
                      </div>
                      <button
                        id="admin-btn-test-notification"
                        type="button"
                        onClick={handleTestNotification}
                        className="px-3 py-1.5 min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 transition cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        Invia test
                      </button>
                    </div>
                  </section>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
