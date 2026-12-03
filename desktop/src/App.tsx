import React, { useState, useEffect, useRef } from 'react';
import { Subject, Topic, Question, Result, SyncStatus, SavedLogin } from './global';
import { Sun, Moon, Lock, ShoppingCart, Newspaper, Calculator, Clock, Key, Zap, Trophy, User, Share2, RefreshCw, LayoutGrid, BarChart3, Lightbulb, Layers, CheckCircle2, XCircle } from 'lucide-react';
import { MathRenderer, formatQuestionWithFormula } from './MathRenderer';

import { QuestionImage } from './QuestionImage';
import { UpdateBanner } from './UpdateBanner';

import "katex/dist/katex.min.css";


type Screen = 'ACTIVATION' | 'DASHBOARD' | 'PROFILE' | 'INSTRUCTIONS' | 'EXAM' | 'RESULT' | 'REVIEW' | 'NEWS' | 'NEWS_DETAIL' | 'QUIZ_SUMMARY';

interface ActiveActivation {
  email: string;
  passcode: string;
  user_name?: string;
  profile_picture?: string;
  activated_at?: string;
  expiry_date?: string;
  exam_category?: string;
  allowed_subjects?: string;
}

export default function App() {
  const [screen, setScreen] = useState<Screen>('ACTIVATION');
  const [activation, setActivation] = useState<ActiveActivation | null>(null);
  const [isFreeMode, setIsFreeMode] = useState<boolean>(false);
  const [savedLoginsList, setSavedLoginsList] = useState<SavedLogin[]>([]);

  // Upgrade / Buy Passcode Modal
  const [showUpgradeModal, setShowUpgradeModal] = useState<boolean>(false);
  const [upgradeModalMessage, setUpgradeModalMessage] = useState<string>('');
  const [showExamTrickModal, setShowExamTrickModal] = useState<boolean>(false);

  // Question Info Modal in Exam Mode
  const [infoModalData, setInfoModalData] = useState<{ text: string; link?: string } | null>(null);

  // Post-Exam Answer Review Filters
  const [reviewSubjectId, setReviewSubjectId] = useState<number | 'ALL'>('ALL');
  const [reviewOnlyWrong, setReviewOnlyWrong] = useState<boolean>(false);

  // First Activation Welcome Modal
  const [showWelcomeModal, setShowWelcomeModal] = useState<boolean>(false);

  // Network & Updates State
  const [isNetworkOnline, setIsNetworkOnline] = useState<boolean>(navigator.onLine);
  const [softwareUpdates, setSoftwareUpdates] = useState<any[]>([]);
  const [isCheckingUpdates, setIsCheckingUpdates] = useState<boolean>(false);
  const [isDownloadingUpdate, setIsDownloadingUpdate] = useState<boolean>(false);
  const [downloadProgress, setDownloadProgress] = useState<{
    status: 'idle' | 'downloading' | 'ready' | 'error';
    percent: number;
    bytesPerSecond: number;
    transferred: number;
    total: number;
    version?: string;
    errorMessage?: string;
  }>({ status: 'idle', percent: 0, bytesPerSecond: 0, transferred: 0, total: 0 });

  const [updateModalData, setUpdateModalData] = useState<{
    hasUpdate: boolean;
    currentVersion: string;
    latestVersion: string;
    sizeMb?: number | string;
    releaseDate?: string;
    downloadUrl?: string;
  } | null>(null);

  // News State & Read Tracking
  const [newsList, setNewsList] = useState<any[]>([]);
  const [readNewsIds, setReadNewsIds] = useState<number[]>([]);
  const [selectedNews, setSelectedNews] = useState<any | null>(null);

  // External News State & Pagination
  const [newsCategory, setNewsCategory] = useState<string>('ALL');
  const [newsPage, setNewsPage] = useState<number>(1);
  const [newsTotalPages, setNewsTotalPages] = useState<number>(1);
  const [newsTotalItems, setNewsTotalItems] = useState<number>(0);
  const [newsCategories, setNewsCategories] = useState<string[]>(['ALL', 'WAEC', 'JAMB', 'GCE', 'News']);
  const [newsLoading, setNewsLoading] = useState<boolean>(false);




  useEffect(() => {
    const handleOnline = () => {
      setIsNetworkOnline(true);
      if (window.api && window.api.setOnlineStatus) {
        window.api.setOnlineStatus(true).then(() => loadSyncLogs());
      }
      loadSoftwareUpdates();
    };
    const handleOffline = () => {
      setIsNetworkOnline(false);
      if (window.api && window.api.setOnlineStatus) {
        window.api.setOnlineStatus(false).then(() => loadSyncLogs());
      }
      setSoftwareUpdates([]);
    };

    if (window.api && window.api.setOnlineStatus) {
      window.api.setOnlineStatus(navigator.onLine).then(() => loadSyncLogs());
    }

    loadSoftwareUpdates();
    const updateCardInterval = setInterval(() => {
      if (navigator.onLine) {
        loadSoftwareUpdates();
      }
    }, 30 * 60 * 1000);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      clearInterval(updateCardInterval);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    if (!window.updater || !window.updater.onStatus) return;

    const unsubscribe = window.updater.onStatus((data: any) => {
      console.log('[Dev Terminal] Updater Status Event in App.tsx:', data);
      if (data.event === 'download-progress') {
        setDownloadProgress({
          status: 'downloading',
          percent: data.percent ?? 0,
          bytesPerSecond: data.bytesPerSecond ?? 0,
          transferred: data.transferred ?? 0,
          total: data.total ?? 0,
          version: data.version
        });
      } else if (data.event === 'update-downloaded') {
        setDownloadProgress({
          status: 'ready',
          percent: 100,
          bytesPerSecond: 0,
          transferred: data.total || 0,
          total: data.total || 0,
          version: data.version
        });
      } else if (data.event === 'error') {
        setDownloadProgress({
          status: 'error',
          percent: 0,
          bytesPerSecond: 0,
          transferred: 0,
          total: 0,
          errorMessage: data.message || 'An error occurred during update download.'
        });
      }
    });

    return () => {
      unsubscribe();
    };
  }, []);

  const handleCheckUpdatesRealtime = async () => {
    setIsCheckingUpdates(true);
    console.log('[Dev Terminal] [Software Update Check] Initiating realtime update check...');
    try {
      const updates = await loadSoftwareUpdates();
      console.log('[Dev Terminal] [Software Update Check] Detected software updates:', updates);

      let checkRes: any = null;
      if (window.updater && window.updater.check) {
        checkRes = await window.updater.check();
        console.log('[Dev Terminal] [Software Update Check] autoUpdater check response:', checkRes);
      }

      const latestVer = checkRes?.latestVersion || (updates[0]?.version ? updates[0].version.replace(/^v/, '') : '');
      const curVer = checkRes?.currentVersion || '1.0.2';
      const hasUpd = checkRes?.hasUpdate || isVersionNewer(curVer, latestVer);

      setUpdateModalData({
        hasUpdate: !!hasUpd,
        currentVersion: curVer,
        latestVersion: latestVer || curVer,
        sizeMb: checkRes?.ymlResult?.sizeMb || updates[0]?.size || '104',
        releaseDate: checkRes?.ymlResult?.releaseDate || updates[0]?.firmware || '',
        downloadUrl: checkRes?.ymlResult?.downloadUrl || updates[0]?.url || 'https://cbt.filloptech.com/downloads/'
      });
    } catch (err) {
      console.warn('[Dev Terminal] [Software Update Check] Realtime software update check error:', err);
    } finally {
      setTimeout(() => setIsCheckingUpdates(false), 600);
    }
  };

  const formatSpeed = (bytesPerSec?: number): string => {
    if (!bytesPerSec || bytesPerSec <= 0) return '0 KB/s';
    const kbPerSec = bytesPerSec / 1024;
    if (kbPerSec >= 1024) {
      return (kbPerSec / 1024).toFixed(1) + ' MB/s';
    }
    return Math.round(kbPerSec) + ' KB/s';
  };

  const isVersionNewer = (installedVer: string, latestVer: string): boolean => {
    if (!latestVer) return false;
    const cleanInst = installedVer.replace(/^v/, '').trim();
    const cleanLatest = latestVer.replace(/^v/, '').trim();
    if (cleanInst === cleanLatest) return false;

    const pInst = cleanInst.split('.').map(n => parseInt(n, 10) || 0);
    const pLatest = cleanLatest.split('.').map(n => parseInt(n, 10) || 0);

    for (let i = 0; i < Math.max(pInst.length, pLatest.length); i++) {
      const vInst = pInst[i] || 0;
      const vLatest = pLatest[i] || 0;
      if (vLatest > vInst) return true;
      if (vLatest < vInst) return false;
    }
    return false;
  };

  const formatMb = (bytes?: number): string => {
    if (!bytes || bytes <= 0) return '0 MB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  };

  const handleStartUpdateDownload = async () => {
    setIsDownloadingUpdate(true);
    setDownloadProgress({ status: 'downloading', percent: 0, bytesPerSecond: 0, transferred: 0, total: 0 });
    console.log('[Dev Terminal] [Software Update Download] User confirmed download. Triggering update download...');
    try {
      if (window.updater && window.updater.download) {
        await window.updater.download({
          downloadUrl: updateModalData?.downloadUrl || 'https://cbt.filloptech.com/downloads/cbt-app-1.0.3-ia32.exe',
          version: updateModalData?.latestVersion || '1.0.4'
        });
      } else if (updateModalData?.downloadUrl) {
        if (window.api && window.api.openExternal) {
          window.api.openExternal(updateModalData.downloadUrl);
        } else {
          window.open(updateModalData.downloadUrl, '_blank');
        }
      }
    } catch (err: any) {
      console.error('[Dev Terminal] [Software Update Download] Error initiating download:', err);
      setDownloadProgress({
        status: 'error',
        percent: 0,
        bytesPerSecond: 0,
        transferred: 0,
        total: 0,
        errorMessage: err ? (err.message || String(err)) : 'Failed to start update download.'
      });
    } finally {
      setIsDownloadingUpdate(false);
    }
  };

  const loadSoftwareUpdates = async () => {
    if (!navigator.onLine) {
      console.log('[Dev Terminal] [Software Update Check] Skipped check: Network offline.');
      return [];
    }
    console.log('[Dev Terminal] [Software Update Check] Fetching latest.yml from https://cbt.filloptech.com/downloads/latest.yml...');
    try {
      // 1. Check latest.yml directly from https://cbt.filloptech.com/downloads/latest.yml
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5000);
        let ymlRes;
        try {
          ymlRes = await fetch('https://cbt.filloptech.com/downloads/latest.yml', { signal: controller.signal });
        } finally {
          clearTimeout(timer);
        }

        if (ymlRes && ymlRes.ok) {
          const text = await ymlRes.text();
          console.log('[Dev Terminal] [Software Update Check] Raw latest.yml response:\n', text);
          const verMatch = text.match(/^version:\s*(.+)$/m);
          const version = verMatch ? verMatch[1].trim().replace(/^['"]|['"]$/g, '') : '';

          const sizeMatch = text.match(/size:\s*(\d+)/);
          const bytes = sizeMatch ? parseInt(sizeMatch[1], 10) : 0;
          const sizeMb = bytes > 0 ? Math.round(bytes / (1000 * 1000)) : 104;

          const dateMatch = text.match(/releaseDate:\s*['"]?([^'"\n]+)['"]?/);
          const releaseDateStr = dateMatch ? dateMatch[1].trim() : '';

          const pathMatch = text.match(/path:\s*(.+)$/m);
          const filePath = pathMatch ? pathMatch[1].trim().replace(/^['"]|['"]$/g, '') : '';

          if (version) {
            let firmware = 'FW-2026.09';
            if (releaseDateStr) {
              const d = new Date(releaseDateStr);
              if (!isNaN(d.getTime())) {
                const yr = d.getFullYear();
                const mo = String(d.getMonth() + 1).padStart(2, '0');
                firmware = `FW-${yr}.${mo}`;
              }
            }

            const downloadUrl = filePath.startsWith('http')
              ? filePath
              : `https://cbt.filloptech.com/downloads/${filePath || ''}`;

            let curVersion = '1.0.2';
            if (window.api && window.api.getVersion) {
              try {
                curVersion = await window.api.getVersion();
              } catch (e) {
                // fallback
              }
            }
            const isNewer = isVersionNewer(curVersion, version);

            if (!isNewer) {
              console.log(`[Dev Terminal] [Software Update Check] Current software version (v${curVersion}) is up to date against server (v${version}). No update card displayed.`);
              setSoftwareUpdates([]);
              return [];
            }

            const parsedUpdates = [
              {
                id: `yml-${version}`,
                version: version.startsWith('v') ? version : `v${version}`,
                firmware,
                improvements: 'New features added.',
                size: `${sizeMb}`,
                url: downloadUrl
              }
            ];

            console.log('[Dev Terminal] [Software Update Check] Parsed yml update record:', parsedUpdates);
            setSoftwareUpdates(parsedUpdates);
            return parsedUpdates;
          }
        }
      } catch (ymlErr) {
        console.warn('[Dev Terminal] [Software Update Check] YML update check error:', ymlErr);
      }

      // 2. Fallback: Check software_updates table via PHP endpoint
      console.log('[Dev Terminal] [Software Update Check] Checking fallback PHP update endpoints...');
      const urls = [
        'https://cbt.filloptech.com/api/v1/admin/updates.php',
        'http://localhost:80/fillop/api/v1/updates.php'
      ];
      for (const url of urls) {
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 5000);
          let res;
          try {
            res = await fetch(url, { signal: controller.signal });
          } finally {
            clearTimeout(timer);
          }
          if (res && res.ok) {
            const data = await res.json();
            if (data.success && Array.isArray(data.updates) && data.updates.length > 0) {
              console.log('[Dev Terminal] [Software Update Check] Endpoint updates:', data.updates);
              setSoftwareUpdates(data.updates);
              return data.updates;
            }
          }
        } catch (err) {
          // try next url
        }
      }
    } catch (e) {
      console.warn('[Dev Terminal] [Software Update Check] Failed to fetch software updates:', e);
    }
    return [];
  };

  const loadReadNewsIds = async () => {
    if (window.api && window.api.getReadNewsIds) {
      try {
        const activeUser = activation?.email || 'Candidate (Free)';
        const ids = await window.api.getReadNewsIds(activeUser);
        setReadNewsIds(ids || []);
      } catch (e) {
        console.error('Failed to load read news IDs:', e);
      }
    }
  };

  const handleOpenNewsDetail = async (item: any) => {
    setSelectedNews(item);
    setScreen('NEWS_DETAIL');
    const activeUser = activation?.email || 'Candidate (Free)';
    if (window.api && window.api.markNewsAsRead) {
      try {
        await window.api.markNewsAsRead(item.id, activeUser);
        if (!readNewsIds.includes(item.id)) {
          setReadNewsIds(prev => [...prev, item.id]);
        }
      } catch (e) {
        console.error('Failed to mark news as read:', e);
      }
    }
  };

  // Daily Quiz Completed Today State & Modal
  const [dailyQuizResultToday, setDailyQuizResultToday] = useState<any | null>(null);
  const [showDailyQuizSummaryModal, setShowDailyQuizSummaryModal] = useState<boolean>(false);

  // Leaderboard State
  const [showLeaderboard, setShowLeaderboard] = useState<boolean>(false);

  // Calculator State
  const [isCalcOpen, setIsCalcOpen] = useState<boolean>(false);
  const [calcDisplay, setCalcDisplay] = useState<string>('');
  const [showSubmitConfirm, setShowSubmitConfirm] = useState<boolean>(false);
  const [calcPos, setCalcPos] = useState({ x: 400, y: 150 });
  const [dragStart, setDragStart] = useState<{ x: number, y: number } | null>(null);

  useEffect(() => {
    const handleGlobalMouseMove = (e: MouseEvent) => {
      if (dragStart) {
        setCalcPos({
          x: e.clientX - dragStart.x,
          y: e.clientY - dragStart.y
        });
      }
    };
    const handleGlobalMouseUp = () => {
      setDragStart(null);
    };

    if (dragStart) {
      window.addEventListener('mousemove', handleGlobalMouseMove);
      window.addEventListener('mouseup', handleGlobalMouseUp);
    }
    return () => {
      window.removeEventListener('mousemove', handleGlobalMouseMove);
      window.removeEventListener('mouseup', handleGlobalMouseUp);
    };
  }, [dragStart]);

  const handleCalcInput = (val: string) => {
    if (val === 'C') {
      setCalcDisplay('');
    } else if (val === 'DEL') {
      setCalcDisplay(prev => prev.slice(0, -1));
    } else if (val === '=') {
      try {
        if (!calcDisplay) return;
        let expr = calcDisplay
          .replace(/×/g, '*')
          .replace(/÷/g, '/')
          .replace(/π/g, 'Math.PI')
          .replace(/e/g, 'Math.E')
          .replace(/sin\(/g, 'Math.sin(')
          .replace(/cos\(/g, 'Math.cos(')
          .replace(/tan\(/g, 'Math.tan(')
          .replace(/sqrt\(/g, 'Math.sqrt(')
          .replace(/log\(/g, 'Math.log10(')
          .replace(/ln\(/g, 'Math.log(')
          .replace(/\^/g, '**');

        const res = Function(`"use strict"; return (${expr})`)();
        if (typeof res === 'number' && !isNaN(res)) {
          setCalcDisplay(Number(res.toFixed(8)).toString());
        } else {
          setCalcDisplay('Error');
        }
      } catch (err) {
        setCalcDisplay('Error');
      }
    } else {
      if (calcDisplay === 'Error') {
        setCalcDisplay(val);
      } else {
        setCalcDisplay(prev => prev + val);
      }
    }
  };

  const [leaderboardData, setLeaderboardData] = useState<any[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState<boolean>(false);
  const [leaderboardTimeframe, setLeaderboardTimeframe] = useState<string>('This Week');

  // Mini Ads State
  const [activeAdIdx, setActiveAdIdx] = useState<number>(0);
  const imageAdsList = [
    { image: "./exam_hall_1.jpg", alt: "CBT Examination Hall Center" },
    { image: "./computer_center_1.jpg", alt: "Modern Computer Testing Center" },
    { image: "./exam_hall_2.jpg", alt: "Standard Exam Testing Center" }
  ];

  useEffect(() => {
    const timer = setInterval(() => {
      if (document.hidden || screen === 'EXAM') return;
      setActiveAdIdx(prev => (prev + 1) % imageAdsList.length);
    }, 3000);
    return () => clearInterval(timer);
  }, [screen]);

  // Dark Mode State
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    return localStorage.getItem('theme') === 'dark';
  });

  useEffect(() => {
    localStorage.setItem('theme', isDarkMode ? 'dark' : 'light');
  }, [isDarkMode]);

  // Activation credentials
  const [actEmail, setActEmail] = useState('');
  const [actPasscode, setActPasscode] = useState('');
  const [actError, setActError] = useState('');
  const [actLoading, setActLoading] = useState(false);

  // Sync / Online state & Top-Right Notifications
  const [syncStatus, setSyncStatus] = useState<SyncStatus>({ isOnline: true, logs: [] });
  const [isSyncing, setIsSyncing] = useState<boolean>(false);

  interface SyncToast {
    id: number;
    title: string;
    message: string;
  }

  const [syncToasts, setSyncToasts] = useState<SyncToast[]>([]);
  const lastProcessedLogIdRef = useRef<number | null>(null);

  const playSyncNotificationSound = () => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;

      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(659.25, now);
      gain1.gain.setValueAtTime(0.2, now);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.35);

      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(987.77, now + 0.12);
      gain2.gain.setValueAtTime(0.2, now + 0.12);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(now + 0.12);
      osc2.stop(now + 0.5);
    } catch (e) {
      console.warn('Audio playback error:', e);
    }
  };

  const showSyncToastNotification = (title: string, message: string) => {
    playSyncNotificationSound();
    const id = Date.now();
    setSyncToasts(prev => [...prev, { id, title, message }]);
    setTimeout(() => {
      setSyncToasts(prev => prev.filter(t => t.id !== id));
    }, 6000);
  };

  const checkNewSyncNotification = (logs: any[]) => {
    if (!logs || logs.length === 0) return;
    const latestLog = logs[0];
    if (latestLog && latestLog.id !== lastProcessedLogIdRef.current) {
      const isFirst = lastProcessedLogIdRef.current === null;
      lastProcessedLogIdRef.current = latestLog.id;

      if (!isFirst && latestLog.event_type === 'PULL_QUESTIONS' && latestLog.status === 'SUCCESS') {
        showSyncToastNotification('Question Bank Updated', latestLog.message);
      }
    }
  };

  // Mode Selection State
  const [examType, setExamType] = useState<'JAMB' | 'WAEC' | 'NECO'>('JAMB');
  // Sample Questions mode is a separate flag; examType always stays JAMB/WAEC/NECO.
  const [isSampleMode, setIsSampleMode] = useState<boolean>(false);
  const [dashboardMode, setDashboardMode] = useState<'PRACTICE' | 'MOCK' | 'DAILY_QUIZ' | 'ANALYTICS'>('PRACTICE');

  // Instructions & Topic Modal State
  const [appInstructions, setAppInstructions] = useState<{ exam_instructions?: string | null; study_instructions?: string | null }>({});
  const [viewTopicModalData, setViewTopicModalData] = useState<{ name: string; description?: string; content?: string } | null>(null);

  // Metadata Lists
  const [subjectsList, setSubjectsList] = useState<Subject[]>([]);
  const [allCategoriesSubjectsMap, setAllCategoriesSubjectsMap] = useState<Record<string, Subject[]>>({});
  const [topicsList, setTopicsList] = useState<Topic[]>([]);
  const [yearsList, setYearsList] = useState<number[]>([]);

  // Practice Selection Form
  const [practiceSubject, setPracticeSubject] = useState<number | ''>('');
  const [practiceTopic, setPracticeTopic] = useState<number | ''>('');
  const [practiceTopics, setPracticeTopics] = useState<number[]>([]);
  const [showTopicModal, setShowTopicModal] = useState<boolean>(false);
  const [practiceYear, setPracticeYear] = useState<number | ''>('');
  const [practiceTimed, setPracticeTimed] = useState<boolean>(true);

  // Mock Selection Form
  const [mockSelectedSubjects, setMockSelectedSubjects] = useState<number[]>([]);
  const [mockSelectionMode, setMockSelectionMode] = useState<'YEAR' | 'RANDOM'>('RANDOM');
  const [mockSelectedYear, setMockSelectedYear] = useState<number | ''>('');
  const [showAllMockSubjects, setShowAllMockSubjects] = useState<boolean>(false);

  // Exam Screen execution state
  const [examSessionId, setExamSessionId] = useState<string>('');
  const [isPracticeMode, setIsPracticeMode] = useState<boolean>(false);
  const [isQuizMode, setIsQuizMode] = useState<boolean>(false);
  const [examQuestions, setExamQuestions] = useState<Question[]>([]);
  const [currentIdx, setCurrentIdx] = useState<number>(0);
  const [answers, setAnswers] = useState<Record<number, 'A' | 'B' | 'C' | 'D'>>({});
  const [flagged, setFlagged] = useState<Record<number, boolean>>({});
  const [revealExplanation, setRevealExplanation] = useState<boolean>(false);
  const [revealedQuestions, setRevealedQuestions] = useState<Record<number, boolean>>({});
  const [fallbackNotice, setFallbackNotice] = useState<string>('');

  // Timers & Wall-Clock End Time
  const [timeLeft, setTimeLeft] = useState<number>(0);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const examEndTimeRef = useRef<number>(0);
  // Always points at the newest loadSyllabusData, so callbacks registered once
  // (the sync-status listener) reuse the current examType / isSampleMode instead
  // of the values captured on the first render.
  const loadSyllabusDataRef = useRef<(() => Promise<void>) | null>(null);

  // Historic Results & Analytics
  const [historyResults, setHistoryResults] = useState<Result[]>([]);

  // Post Exam results display
  const [activeResult, setActiveResult] = useState<Result | null>(null);

  // Active Exam Subjects
  const [examSubjects, setExamSubjects] = useState<Subject[]>([]);

  const fetchExternalNews = async (page: number = 1, category: string = 'ALL') => {
    setNewsLoading(true);
    try {
      let url = `https://studyapi.filloptech.com/api/blog?page=${page}&limit=10`;
      if (category && category !== 'ALL') {
        url += `&category=${encodeURIComponent(category)}`;
      }
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP status ${res.status}`);
      const json = await res.json();
      if (json.success && json.data) {
        const blogs = json.data.blogs || [];
        const mappedBlogs = blogs.map((b: any) => ({
          id: b.id,
          title: b.title,
          content: b.preview || b.content || '',
          preview: b.preview || '',
          thumbnail_url: b.coverImage || b.thumbnail_url || '',
          published_at: b.publishedAt || b.published_at || '',
          category: b.category || '',
          slug: b.slug || '',
          url: b.slug ? `https://filloptech.com/blog/${b.slug}` : (b.url || ''),
          metaDescription: b.metaDescription || '',
          author: b.author ? `${b.author.firstName || ''} ${b.author.lastName || ''}`.trim() : ''
        }));
        setNewsList(mappedBlogs);

        if (json.data.categories && Array.isArray(json.data.categories)) {
          const uniqueCats = Array.from(new Set(['ALL', ...json.data.categories]));
          setNewsCategories(uniqueCats);
        }

        if (json.data.pagination) {
          setNewsPage(json.data.pagination.page || page);
          setNewsTotalPages(json.data.pagination.pages || 1);
          setNewsTotalItems(json.data.pagination.total || mappedBlogs.length);
        }
      }
    } catch (err) {
      console.error("Failed to fetch direct external news:", err);
      if (window.api && window.api.getNews) {
        try {
          const local = await window.api.getNews();
          setNewsList(local || []);
        } catch (e) {
          console.error("Local news load error:", e);
        }
      }
    } finally {
      setNewsLoading(false);
    }
  };

  const loadNewsList = async () => {
    await fetchExternalNews(1, 'ALL');
  };

  const loadSavedLogins = async () => {
    if (window.api && window.api.getSavedLogins) {
      try {
        const list = await window.api.getSavedLogins();
        setSavedLoginsList(list || []);
      } catch (e) {
        console.error('Failed to load saved logins:', e);
      }
    }
  };

  const loadAppInstructions = async () => {
    if (window.api && window.api.getInstructions) {
      try {
        const inst = await window.api.getInstructions();
        if (inst) setAppInstructions(inst);
      } catch (e) {
        console.error('Failed to load instructions:', e);
      }
    }
  };

  // Automatically notify main process of active exam screen state to pause background syncing
  useEffect(() => {
    const isExamActiveScreen = screen === 'EXAM' || screen === 'INSTRUCTIONS';
    if (window.api && window.api.setExamActive) {
      window.api.setExamActive(isExamActiveScreen).catch(() => {});
    }
  }, [screen]);

  useEffect(() => {
    checkActivation();
    loadSyncLogs();
    loadNewsList();
    loadReadNewsIds();
    loadSavedLogins();
    loadAppInstructions();

    if (window.api && window.api.onSyncStatusChanged) {
      window.api.onSyncStatusChanged(async () => {
        loadSyncLogs();
        loadResultsHistory();
        loadNewsList();
        loadReadNewsIds();
        loadSoftwareUpdates();
        if (window.api && window.api.getActivationStatus) {
          const act = await window.api.getActivationStatus();
          if (act && act.is_active) {
            setActivation({
              email: act.email,
              passcode: act.passcode,
              user_name: act.user_name,
              profile_picture: act.profile_picture,
              activated_at: act.activated_at,
              expiry_date: act.expiry_date,
              exam_category: act.exam_category,
              allowed_subjects: act.allowed_subjects
            });
            const singleCat = parseSingleCategory(act.exam_category);
            if (singleCat) {
              setExamType(singleCat);
            }
          }
        }
        await loadSyllabusDataRef.current?.();
      });
    }

    if (window.api && window.api.onPasscodeRevoked) {
      window.api.onPasscodeRevoked(() => {
        setActivation(null);
        setIsFreeMode(true);
        setScreen('ACTIVATION');
        alert("Access Revoked: Your passcode has been suspended or revoked on the central server. Please re-activate with a valid passcode.");
      });
    }

    return () => {
      stopTimer();
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement;
      if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA')) {
        return;
      }

      if (screen !== 'EXAM' && screen !== 'INSTRUCTIONS') {
        return;
      }

      const key = e.key.toUpperCase();

      if (screen === 'INSTRUCTIONS') {
        if (key === 'S') {
          setScreen('EXAM');
          startTimer(timeLeft);
        } else if (key === 'P' || e.key === 'Escape') {
          if (window.api && window.api.setExamActive) {
            window.api.setExamActive(false);
          }
          setScreen('DASHBOARD');
        }
        return;
      }

      if (examQuestions.length === 0) return;
      const currentQuestion = examQuestions[currentIdx];

      if (key === 'A') {
        selectAnswer('A');
      } else if (key === 'B') {
        selectAnswer('B');
      } else if (key === 'C') {
        selectAnswer('C');
      } else if (key === 'D') {
        selectAnswer('D');
      } else if (key === 'N') {
        if (currentIdx < examQuestions.length - 1) {
          setCurrentIdx(prev => prev + 1);
        }
      } else if (key === 'P') {
        if (currentIdx > 0) {
          setCurrentIdx(prev => prev - 1);
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (currentIdx > 0) {
          setCurrentIdx(prev => prev - 1);
        }
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (currentIdx < examQuestions.length - 1) {
          setCurrentIdx(prev => prev + 1);
        }
      } else if (e.key === 'ArrowUp') {
        const scrollElem = document.getElementById('examQuestionContentPanel');
        if (scrollElem) {
          scrollElem.scrollBy({ top: -80, behavior: 'smooth' });
        } else {
          window.scrollBy({ top: -80, behavior: 'smooth' });
        }
      } else if (e.key === 'ArrowDown') {
        const scrollElem = document.getElementById('examQuestionContentPanel');
        if (scrollElem) {
          scrollElem.scrollBy({ top: 80, behavior: 'smooth' });
        } else {
          window.scrollBy({ top: 80, behavior: 'smooth' });
        }
      } else if (e.key === 'Escape') {
        if (showSubmitConfirm) {
          setShowSubmitConfirm(false);
        }
      } else if (key === 'S') {
        setShowSubmitConfirm(true);
      } else if (key === 'Y') {
        if (showSubmitConfirm) {
          setShowSubmitConfirm(false);
          processSubmission();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [screen, examQuestions, currentIdx, answers, showSubmitConfirm, timeLeft]);

  useEffect(() => {
    if (screen === 'DASHBOARD' || screen === 'PROFILE') {
      loadSyllabusData();
      loadResultsHistory();
      loadNewsList();
      loadSoftwareUpdates();
      loadReadNewsIds();
      loadSavedLogins();
    }
  }, [screen, examType, activation, isSampleMode]);

  useEffect(() => {
    setRevealExplanation(false);
  }, [currentIdx]);

  useEffect(() => {
    if (practiceSubject) {
      loadTopicsAndYears(practiceSubject);
    } else {
      setTopicsList([]);
      setYearsList([]);
    }
  }, [practiceSubject, isSampleMode]);

  const handleOpenLeaderboard = async () => {
    if (!syncStatus.isOnline && !navigator.onLine) {
      alert("Leaderboard is an online feature. Please connect to the internet.");
      return;
    }
    setShowLeaderboard(true);
    setLeaderboardLoading(true);
    const urls = [
      "https://cbt.filloptech.com/api/v1/leader.php",
      "http://localhost:80/fillop/api/v1/leader.php"
    ];
    for (const url of urls) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 8000);
        let res;
        try {
          res = await fetch(url, { signal: controller.signal });
        } finally {
          clearTimeout(timer);
        }
        if (res && res.ok) {
          const data = await res.json();
          if (data.success) {
            setLeaderboardData(data.leaderboard || []);
            setLeaderboardTimeframe(data.timeframe || 'This Week');
            break;
          }
        }
      } catch (e) {
        console.warn("Failed to fetch leaderboard from " + url, e);
      }
    }
    setLeaderboardLoading(false);
  };

  const parseSingleCategory = (catStr?: string): 'JAMB' | 'WAEC' | 'NECO' | null => {
    if (!catStr) return null;
    const cats = catStr.split(',').map(c => c.trim().toUpperCase()).filter(Boolean);
    if (cats.length === 1 && (cats[0] === 'JAMB' || cats[0] === 'WAEC' || cats[0] === 'NECO')) {
      return cats[0] as 'JAMB' | 'WAEC' | 'NECO';
    }
    return null;
  };

  const checkActivation = async () => {
    if (window.api && window.api.getActivationStatus) {
      const act = await window.api.getActivationStatus();
      if (act && act.is_active) {
        setActivation({
          email: act.email,
          passcode: act.passcode,
          user_name: act.user_name,
          profile_picture: act.profile_picture,
          activated_at: act.activated_at,
          expiry_date: act.expiry_date,
          exam_category: act.exam_category,
          allowed_subjects: act.allowed_subjects
        });
        const singleCat = parseSingleCategory(act.exam_category);
        if (singleCat) {
          setExamType(singleCat);
        }
        setIsFreeMode(false);
        setScreen('DASHBOARD');
      } else {
        setScreen('ACTIVATION');
      }
    }
  };

  const loadSyncLogs = async () => {
    if (window.api && window.api.getSyncStatus) {
      try {
        const status = await window.api.getSyncStatus();
        const logsList = Array.isArray(status?.logs) ? status.logs : [];
        setSyncStatus({
          isOnline: Boolean(status?.isOnline),
          logs: logsList
        });
        checkNewSyncNotification(logsList);
      } catch (error) {
        console.error('Failed to load sync status:', error);
        setSyncStatus({ isOnline: false, logs: [] });
      }
    }
  };

  const loadResultsHistory = async () => {
    if (window.api && window.api.getResults) {
      const activeUser = activation?.email || 'Candidate (Free)';
      const hist = await window.api.getResults(activeUser);
      setHistoryResults(hist || []);
    }
  };

  const loadSyllabusData = async () => {
    if (window.api && window.api.getSubjects) {
      try {
        const subs = await window.api.getSubjects(examType);
        let baseSubs: any[] = Array.isArray(subs) ? subs : [];
        if (isSampleMode) {
          // Sample Questions mode: every subject that actually has sample questions, and nothing is
          // locked. The exam category does not apply here - a sample row tagged JAMB/WAEC/NECO must
          // still be reachable - so main joins subjects straight to the sample rows.
          let sampleSubs: any[] | null = null;
          try {
            if (window.api.getSampleSubjects) {
              const rows = await window.api.getSampleSubjects();
              if (Array.isArray(rows)) sampleSubs = rows;
            }
            if (!sampleSubs) {
              const sampleIds = window.api.getSampleSubjectIds ? await window.api.getSampleSubjectIds(examType) : [];
              const sampleSet = new Set((Array.isArray(sampleIds) ? sampleIds : []).map(Number));
              const catSubs: any[][] = [];
              const cats: Array<'JAMB' | 'WAEC' | 'NECO'> = ['JAMB', 'WAEC', 'NECO'];
              for (const cat of cats) {
                try {
                  const list = window.api.getSubjects ? await window.api.getSubjects(cat) : [];
                  if (Array.isArray(list)) catSubs.push(list);
                } catch (e) {}
              }
              const byId = new Map<number, any>();
              catSubs.flat().forEach((s: any) => {
                if (s && sampleSet.has(Number(s.id))) byId.set(Number(s.id), s);
              });
              sampleSubs = [...byId.values()];
            }
          } catch (err) {
            console.warn("[RENDER] Sample subject lookup failed; keeping category subjects:", err);
          }
          if (sampleSubs) baseSubs = sampleSubs.map(s => ({ ...s, is_locked: false }));
        }
        const sortedSubs = [...baseSubs].sort((a: any, b: any) => {
          const lockedA = Boolean(a.is_locked);
          const lockedB = Boolean(b.is_locked);
          if (lockedA !== lockedB) return lockedA ? 1 : -1;
          return a.name.localeCompare(b.name);
        });
        setSubjectsList(sortedSubs);

        setMockSelectedSubjects(prev => prev.filter(id => {
          const s = sortedSubs.find(sub => sub.id === id);
          return s && !(s as any).is_locked;
        }));

        setPracticeSubject(prev => {
          if (!prev) return '';
          const s = sortedSubs.find(sub => sub.id === Number(prev));
          return (s && !(s as any).is_locked) ? prev : '';
        });

        // Preload subjects for all exam categories (JAMB, WAEC, NECO) for Profile table lookup
        const catMap: Record<string, Subject[]> = {};
        for (const cat of ['JAMB', 'WAEC', 'NECO'] as const) {
          try {
            const catSubs = await window.api.getSubjects(cat);
            if (Array.isArray(catSubs)) {
              catMap[cat] = catSubs;
            }
          } catch (e) {}
        }
        setAllCategoriesSubjectsMap(catMap);
      } catch (error) {
        console.error("[RENDER] Failed to load subjects:", error);
        setSubjectsList([]);
      }
    }
  };

  // Refresh the ref after every render so the one-time sync listener above always
  // reloads the syllabus with the latest examType / isSampleMode (sample filter included).
  useEffect(() => {
    loadSyllabusDataRef.current = loadSyllabusData;
  });

  const loadTopicsAndYears = async (subjectId: number) => {
    if (window.api && window.api.getTopics && window.api.getYearsForSubject) {
      const tops = await window.api.getTopics(subjectId);
      const yrs = await window.api.getYearsForSubject(examType, subjectId, isSampleMode);
      const sortedTops = Array.isArray(tops) ? [...tops].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })) : [];
      setTopicsList(sortedTops);
      setYearsList(yrs || []);
      setPracticeTopic('');
      setPracticeTopics([]);
      setPracticeYear('');
    }
  };

  const triggerBuyPasscodeOnline = () => {
    const buyUrl = "https://cbt.filloptech.com/api/v1/sync/subscribe.php";
    if (window.api && window.api.openBuyPasscodeWindow) {
      window.api.openBuyPasscodeWindow(buyUrl);
    } else {
      window.open(buyUrl, "_blank");
    }
  };

  const handleActivateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setActError('');

    if (!actEmail.trim()) {
      setActError('Please enter your email address.');
      return;
    }

    if (!actPasscode.trim()) {
      // Free Version Flow
      setIsFreeMode(true);
      setActivation(null);
      setScreen('DASHBOARD');
      return;
    }

    setActLoading(true);
    try {
      const res = await window.api.activateApp(actEmail.trim(), actPasscode.trim());
      if (res.success) {
        setActivation({
          email: actEmail.trim(),
          passcode: actPasscode.trim(),
          user_name: res.user_name,
          profile_picture: res.profile_picture,
          activated_at: res.activated_at || new Date().toISOString(),
          expiry_date: res.expiry_date,
          exam_category: res.exam_category,
          allowed_subjects: res.allowed_subjects
        });
        const singleCat = parseSingleCategory(res.exam_category);
        if (singleCat) {
          setExamType(singleCat);
        }
        setIsFreeMode(false);
        setScreen('DASHBOARD');

        // Check if first activation welcome screen has been displayed
        const welcomeKey = `welcome_shown_${actPasscode.trim()}`;
        if (!localStorage.getItem(welcomeKey)) {
          setShowWelcomeModal(true);
          localStorage.setItem(welcomeKey, 'true');
        }
      } else {
        setActError(res.error || 'Failed to authenticate subscription.');
      }
    } catch (err: any) {
      setActError('Activation service unreachable. Check connectivity.');
    } finally {
      setActLoading(false);
    }
  };

  const handleProceedFreeMode = () => {
    setIsFreeMode(true);
    setActivation(null);
    setScreen('DASHBOARD');
  };

  const handleLogout = async () => {
    if (!window.confirm('Are you sure you want to log out from this device terminal?')) return;
    if (window.api && window.api.logoutApp) {
      try {
        await window.api.logoutApp();
      } catch (err) {
        console.warn('Logout error:', err);
      }
      setActivation(null);
      setIsFreeMode(false);
      setActEmail('');
      setActPasscode('');
      setActError('');
      setActLoading(false);
      setScreen('ACTIVATION');
    }
  };

  const toggleSimulateOnline = async (checked: boolean) => {
    if (window.api && window.api.setOnlineStatus) {
      await window.api.setOnlineStatus(checked);
      loadSyncLogs();
    }
  };

  const triggerManualSync = async () => {
    if (window.api && window.api.startSync) {
      setIsSyncing(true);
      try {
        await window.api.startSync();
        loadSyncLogs();
        loadResultsHistory();
        loadSoftwareUpdates();
      } catch (err) {
        console.error('Manual sync failed:', err);
      } finally {
        setIsSyncing(false);
      }
    }
  };

  const startPracticeSession = async () => {
    if (!practiceSubject) {
      alert('Please select a subject to study.');
      return;
    }

    const subObj = subjectsList.find(s => s.id === Number(practiceSubject));
    if (!isSampleMode && subObj && (subObj as any).is_locked) {
      setUpgradeModalMessage(`Access to ${subObj.name} is restricted under your current activation settings. Upgrade or subscribe online to unlock this subject.`);
      setShowUpgradeModal(true);
      return;
    }

    try {
      setFallbackNotice('');
      setIsPracticeMode(true);
      setIsQuizMode(false);
      setRevealExplanation(false);
      setRevealedQuestions({});
      setAnswers({});
      setFlagged({});

      const qList = await window.api.generatePracticeQuestions({
        examType,
        subjectId: Number(practiceSubject),
        topicId: practiceTopic ? Number(practiceTopic) : undefined,
        topicIds: practiceTopics.length > 0 ? practiceTopics : undefined,
        year: practiceYear ? Number(practiceYear) : undefined,
        limit: 30,
        sampleOnly: isSampleMode,
      });

      if (qList.length === 0) {
        alert('No questions match this configuration. Try another subject/topic.');
        return;
      }

      setExamSubjects(subObj ? [{ ...subObj, name: subObj.name }] : []);
      const sessId = `session-${Date.now()}`;
      setExamSessionId(sessId);
      if (window.api && window.api.setExamActive) {
        await window.api.setExamActive(true);
      }
      setExamQuestions(qList);
      setCurrentIdx(0);

      const totalSecs = practiceTimed ? qList.length * 40 : 0;
      setTimeLeft(totalSecs);
      setScreen('INSTRUCTIONS');
    } catch (e) {
      console.error(e);
    }
  };

  const startMockSession = async () => {
    // Check if any selected subject is locked
    const lockedSub = isSampleMode ? undefined : subjectsList.find(s => mockSelectedSubjects.includes(s.id) && (s as any).is_locked);
    if (lockedSub) {
      setUpgradeModalMessage(`Subject ${lockedSub.name} is restricted under your subscription settings. Please subscribe or buy a passcode to access all subjects.`);
      setShowUpgradeModal(true);
      return;
    }

    if (!isSampleMode && examType === 'JAMB') {
      if (mockSelectedSubjects.length !== 4) {
        alert('JAMB Mock exams require exactly 4 subjects.');
        return;
      }
    } else {
      if (mockSelectedSubjects.length === 0) {
        alert('Please choose at least one subject.');
        return;
      }
    }

    if (mockSelectionMode === 'YEAR' && !mockSelectedYear) {
      alert('Please choose a past paper year.');
      return;
    }

    try {
      setFallbackNotice('');
      setIsPracticeMode(false);
      setIsQuizMode(false);
      setRevealExplanation(false);
      setAnswers({});
      setFlagged({});

      const res = await window.api.generateMockQuestions({
        examType,
        subjectIds: mockSelectedSubjects,
        byYear: mockSelectionMode === 'YEAR' ? Number(mockSelectedYear) : undefined,
        sampleOnly: isSampleMode,
      });

      if (res.questions.length === 0) {
        alert('No questions found for selection.');
        return;
      }

      if (res.fallbackNote) {
        setFallbackNotice(res.fallbackNote);
      }

      const activeSubs = mockSelectedSubjects
        .map(id => subjectsList.find(s => s.id === id))
        .filter((s): s is Subject => Boolean(s));
      setExamSubjects(activeSubs);

      const sessId = `session-${Date.now()}`;
      setExamSessionId(sessId);
      if (window.api && window.api.setExamActive) {
        await window.api.setExamActive(true);
      }
      setExamQuestions(res.questions);
      setCurrentIdx(0);

      const totalSecs = res.questions.length * 40;
      setTimeLeft(totalSecs);
      setScreen('INSTRUCTIONS');
    } catch (e) {
      console.error(e);
    }
  };

  const getTodayDateKey = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  const startDailyQuizSession = async () => {
    try {
      const todayKey = getTodayDateKey();
      const activeUser = activation?.email || 'Candidate (Free)';
      const storageKey = `daily_quiz_${activeUser}_${todayKey}`;

      const savedTodayResult = localStorage.getItem(storageKey);
      if (savedTodayResult) {
        try {
          const parsed = JSON.parse(savedTodayResult);
          setDailyQuizResultToday(parsed);
          setShowDailyQuizSummaryModal(true);
          return;
        } catch (e) {}
      }

      setFallbackNotice('');
      setIsPracticeMode(false);
      setIsQuizMode(true);
      setRevealExplanation(false);
      setAnswers({});
      setFlagged({});

      const categoriesToTry: ('JAMB' | 'WAEC' | 'NECO')[] = Array.from(new Set([examType, 'JAMB', 'WAEC', 'NECO']));
      
      let randomSub: any = null;
      let qList: any[] = [];
      let foundCategory: 'JAMB' | 'WAEC' | 'NECO' = examType;
      const count = Math.floor(Math.random() * 6) + 10;

      for (const cat of categoriesToTry) {
        const subs = await window.api.getSubjects(cat);
        const candidateSubs = (Array.isArray(subs) && subs.length > 0)
          ? (subs.filter((s: any) => !s.is_locked).length > 0 ? subs.filter((s: any) => !s.is_locked) : subs)
          : [];

        if (candidateSubs.length === 0) continue;

        const shuffledSubs = [...candidateSubs].sort(() => 0.5 - Math.random());
        for (const sub of shuffledSubs) {
          const questions = await window.api.generatePracticeQuestions({
            examType: cat,
            subjectId: sub.id,
            limit: count,
          });

          if (questions && questions.length > 0) {
            randomSub = sub;
            qList = questions;
            foundCategory = cat;
            break;
          }
        }
        if (randomSub && qList.length > 0) break;
      }

      if (!randomSub || qList.length === 0) {
        alert('No questions found for Daily Quiz in any available subject.');
        return;
      }

      setExamType(foundCategory);

      const questionsWithSubjectName = qList.map(q => ({
        ...q,
        subject_name: randomSub.name
      }));

      setExamSubjects([randomSub]);
      const sessId = `session-quiz-${Date.now()}`;
      setExamSessionId(sessId);
      setExamQuestions(questionsWithSubjectName);
      if (window.api && window.api.setExamActive) {
        await window.api.setExamActive(true);
      }
      setCurrentIdx(0);

      // 30 seconds per question (e.g. 10 * 30 = 300s, 12 * 30 = 360s)
      const totalSecs = questionsWithSubjectName.length * 30;
      setTimeLeft(totalSecs);
      setScreen('INSTRUCTIONS');
    } catch (e) {
      console.error("Failed to start Daily Quiz:", e);
    }
  };

  const startTimer = (secs: number) => {
    stopTimer();
    if (secs <= 0) return;

    // Set wall-clock end time based on current Date.now()
    examEndTimeRef.current = Date.now() + secs * 1000;

    timerRef.current = setInterval(() => {
      const remainingSecs = Math.ceil((examEndTimeRef.current - Date.now()) / 1000);
      if (remainingSecs <= 0) {
        setTimeLeft(0);
        stopTimer();
        autoSubmitExam();
      } else {
        setTimeLeft(remainingSecs);
      }
    }, 1000);
  };

  const stopTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const formatTimer = (totalSecs: number) => {
    if (totalSecs <= 0) return 'Untimed Practice';
    const hrs = Math.floor(totalSecs / 3600);
    const mins = Math.floor((totalSecs % 3600) / 60);
    const secs = totalSecs % 60;
    const pad = (n: number) => String(n).padStart(2, '0');
    return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
  };

  const getPacingFeedback = () => {
    if (isPracticeMode || timeLeft <= 0) return null;
    const timeSpent = (examQuestions.length * 40) - timeLeft;
    const expectedTimeSpent = (currentIdx + 1) * 40;
    const diff = timeSpent - expectedTimeSpent;

    if (diff > 45) {
      return { text: `Behind pace by ${Math.round(diff / 60)}m (recommended: 40s/Q)`, class: 'behind' };
    }
    return { text: `Ideal pace maintained (~40s per question)`, class: 'on-track' };
  };

  const selectAnswer = async (ans: 'A' | 'B' | 'C' | 'D') => {
    const q = examQuestions[currentIdx];
    if (!q) return;

    setAnswers(prev => ({ ...prev, [q.id]: ans }));
    if (window.api && window.api.saveAnswer) {
      await window.api.saveAnswer(examType, examSessionId, q.id, ans);
    }

    if (isQuizMode && currentIdx < examQuestions.length - 1) {
      setTimeout(() => {
        setCurrentIdx(prev => prev + 1);
      }, 250);
    }
  };

  const toggleFlag = () => {
    const q = examQuestions[currentIdx];
    if (!q) return;
    setFlagged(prev => ({ ...prev, [q.id]: !prev[q.id] }));
  };

  const autoSubmitExam = async () => {
    await processSubmission();
  };

  const manualSubmitExam = () => {
    setShowSubmitConfirm(true);
  };

  const processSubmission = async () => {
    stopTimer();

    let correctCount = 0;
    const detailsList: any[] = [];

    // Map each subject's performance
    const subjectStats: Record<number, { correct: number; total: number; name: string }> = {};

    for (const q of examQuestions) {
      const userAns = answers[q.id] || null;
      const isCorrect = userAns === q.correct_answer;
      if (isCorrect) correctCount++;

      if (!subjectStats[q.subject_id]) {
        const subName = q.subject_name || examSubjects.find(s => s.id === q.subject_id)?.name || `Subject ${q.subject_id}`;
        subjectStats[q.subject_id] = { correct: 0, total: 0, name: subName };
      }
      subjectStats[q.subject_id].total++;
      if (isCorrect) subjectStats[q.subject_id].correct++;

      detailsList.push({
        id: q.id,
        subject_id: q.subject_id,
        subject_name: q.subject_name || examSubjects.find(s => s.id === q.subject_id)?.name,
        question_text: q.question_text,
        formula: q.formula,
        external_link: q.external_link,
        image_url: q.image_url,
        option_a: q.option_a,
        option_b: q.option_b,
        option_c: q.option_c,
        option_d: q.option_d,
        correct_answer: q.correct_answer,
        user_answer: userAns,
        is_correct: isCorrect,
        difficulty: q.difficulty,
        topic_explanation: q.topic_explanation,
        correct_explanation: q.correct_explanation,
        wrong_explanations: q.wrong_explanations
      });
    }

    let percentage = 0;

    // Weighted score generation for JAMB Mock exam:
    // In JAMB mock: English is 34%, others are 22% each; if English is not there others are 25% each (4 subjects).
    // Sample Questions mode is always a plain percentage: no JAMB weighting, no 4-subject rule.
    if (!isSampleMode && examType === 'JAMB' && !isPracticeMode && !isQuizMode && Object.keys(subjectStats).length > 0) {
      const activeSubjects = Object.values(subjectStats);
      const hasEnglish = activeSubjects.some(s => s.name.toLowerCase().includes('english'));

      let weightedSum = 0;
      for (const sub of activeSubjects) {
        const subAccuracy = sub.total > 0 ? sub.correct / sub.total : 0;
        const isEng = sub.name.toLowerCase().includes('english');

        if (hasEnglish) {
          const weight = isEng ? 34 : 22;
          weightedSum += subAccuracy * weight;
        } else {
          const weight = 100 / activeSubjects.length; // e.g. 25% for 4 subjects
          weightedSum += subAccuracy * weight;
        }
      }
      percentage = Math.round(weightedSum * 10) / 10;
    } else {
      percentage = examQuestions.length > 0 ? (correctCount / examQuestions.length) * 100 : 0;
    }

    const fallbackResult = {
      id: Date.now(),
      exam_type: examType,
      user_name: activation?.email || 'Candidate (Free)',
      score: correctCount,
      total_questions: examQuestions.length,
      percentage: Number(percentage) || 0,
      details: JSON.stringify(detailsList),
      submitted_at: new Date().toISOString()
    };

    try {
      let resultRow = await window.api.submitExamResult({
        examType,
        examSessionId,
        userName: activation?.email || 'Candidate (Free)',
        score: correctCount,
        totalQuestions: examQuestions.length,
        percentage,
        details: JSON.stringify(detailsList)
      });

      if (!resultRow || typeof resultRow !== 'object') {
        resultRow = fallbackResult;
      } else {
        resultRow = {
          ...fallbackResult,
          ...resultRow,
          percentage: typeof resultRow.percentage === 'number' ? resultRow.percentage : (Number(resultRow.percentage) || percentage || 0)
        };
      }

      if (window.api && window.api.setExamActive) {
        await window.api.setExamActive(false).catch(() => {});
      }
      // If this was Daily Quiz, save today's completion result locally
      if (isQuizMode) {
        const todayKey = getTodayDateKey();
        const activeUser = activation?.email || 'Candidate (Free)';
        const storageKey = `daily_quiz_${activeUser}_${todayKey}`;
        localStorage.setItem(storageKey, JSON.stringify(resultRow));
      }

      setActiveResult(resultRow);
      setScreen(isQuizMode ? 'QUIZ_SUMMARY' : 'RESULT');
    } catch (e) {
      if (isQuizMode) {
        const todayKey = getTodayDateKey();
        const activeUser = activation?.email || 'Candidate (Free)';
        const storageKey = `daily_quiz_${activeUser}_${todayKey}`;
        localStorage.setItem(storageKey, JSON.stringify(fallbackResult));
      }
      console.error('Submission error:', e);
      if (window.api && window.api.setExamActive) {
        await window.api.setExamActive(false).catch(() => {});
      }
      setActiveResult(fallbackResult);
      setScreen(isQuizMode ? 'QUIZ_SUMMARY' : 'RESULT');
    }
  };

  const colors = {
    primary: 'rgb(29, 48, 144)',
    primaryDark: 'rgb(18, 30, 95)',
    primaryLight: isDarkMode ? 'rgba(29, 48, 144, 0.3)' : 'rgba(29, 48, 144, 0.1)',
    sidebar: isDarkMode ? '#1e1e1e' : 'rgb(29, 48, 144)',
    sidebarHover: isDarkMode ? '#2d2d2d' : 'rgba(255, 255, 255, 0.1)',
    bg: isDarkMode ? '#121212' : 'rgb(244, 243, 246)',
    surface: isDarkMode ? '#1e1e1e' : '#ffffff',
    text: isDarkMode ? '#f4f3f6' : '#1e293b',
    textSecondary: isDarkMode ? '#a1a0a5' : '#64748b',
    textMuted: isDarkMode ? '#717075' : '#94a3b8',
    border: isDarkMode ? '#2d2d2d' : '#e2e8f0',
    success: '#10b981',
    successLight: isDarkMode ? 'rgba(16, 185, 129, 0.2)' : '#d1fae5',
    danger: '#ef4444',
    dangerLight: isDarkMode ? 'rgba(239, 68, 68, 0.2)' : '#fee2e2',
    warning: '#f59e0b',
    warningLight: isDarkMode ? 'rgba(245, 158, 11, 0.2)' : '#fef3c7',
  };

  const styles: Record<string, React.CSSProperties> = {
    app: { display: 'flex', height: '100vh', width: '100vw', backgroundColor: colors.bg, fontFamily: 'Inter, system-ui, -apple-system, sans-serif', color: colors.text, overflow: 'hidden' },
    sidebar: { width: '230px', backgroundColor: colors.sidebar, display: 'flex', flexDirection: 'column', padding: '20px 0', flexShrink: 0 },
    sidebarBrand: { padding: '0 20px 24px', display: 'flex', alignItems: 'center', gap: '10px' },
    sidebarBrandText: { color: '#fff', fontWeight: 700, fontSize: '17px', letterSpacing: '-0.2px' },
    sidebarNav: { display: 'flex', flexDirection: 'column', gap: '4px', padding: '0 10px', flex: 1 },
   sidebarItem: {
  padding: '10px 14px',
  borderRadius: '8px',
  color: '#c7d2fe',
  fontSize: '13px',
  fontWeight: 600,
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  gap: '10px',
  transition: 'all 0.15s ease',
  border: 'none',
  outline: 'none',
  backgroundColor: 'transparent',   // explicit, not shorthand 'none'
  WebkitAppearance: 'none',         // kills native button chrome
  appearance: 'none',
  width: '100%',
  textAlign: 'left'
}, sidebarItemActive: { backgroundColor: 'rgba(255, 255, 255, 0.15)', color: '#fff', border: '1px solid rgba(255, 255, 255, 0.2)' },
    sidebarFooter: { padding: '14px 20px', borderTop: '1px solid rgba(255,255,255,0.08)', color: '#818cf8', fontSize: '12px' },
    main: { flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' },
    header: { height: '60px', backgroundColor: colors.surface, borderBottom: `1px solid ${colors.border}`, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 28px', flexShrink: 0 },
    headerLeft: { display: 'flex', alignItems: 'center', gap: '12px' },
    headerTitle: { fontSize: '18px', fontWeight: 700, color: colors.text, letterSpacing: '-0.2px' },
    headerRight: { display: 'flex', alignItems: 'center', gap: '12px' },
    networkPill: { display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 600, color: colors.textSecondary },
    dot: { width: '7px', height: '7px', borderRadius: '50%', backgroundColor: 'currentColor' },
    btn: { padding: '8px 16px', borderRadius: '8px', border: 'none', fontSize: '13px', fontWeight: 600, cursor: 'pointer', transition: 'all 0.15s ease', display: 'inline-flex', alignItems: 'center', gap: '6px' },
    btnPrimary: { backgroundColor: colors.primary, color: '#fff' },
    btnSecondary: { backgroundColor: colors.surface, color: colors.text, border: `1px solid ${colors.border}` },
    btnSuccess: { backgroundColor: colors.success, color: '#fff' },
    btnDanger: { backgroundColor: colors.danger, color: '#fff' },
    btnSm: { padding: '6px 12px', fontSize: '12px' },
    btnLg: { padding: '12px 24px', fontSize: '14px' },
    content: { flex: 1, overflow: 'auto', padding: '24px 28px' },
    card: { backgroundColor: colors.surface, borderRadius: '10px', padding: '20px 24px', border: `1px solid ${colors.border}` },
    grid2: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' },
    grid3: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' },
    formGroup: { marginBottom: '16px' },
    label: { display: 'block', fontSize: '12px', fontWeight: 600, color: colors.textSecondary, marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.4px' },
    input: { width: '100%', padding: '10px 14px', borderRadius: '8px', border: `1px solid ${colors.border}`, fontSize: '13px', backgroundColor: colors.surface, color: colors.text, outline: 'none', transition: 'border-color 0.2s' },
    select: { width: '100%', padding: '10px 14px', borderRadius: '8px', border: `1px solid ${colors.border}`, fontSize: '13px', backgroundColor: colors.surface, color: colors.text, outline: 'none', cursor: 'pointer' },
    tabs: { display: 'flex', gap: '20px', borderBottom: `1px solid ${colors.border}`, marginBottom: '20px' },
    tab: { padding: '10px 0', border: 'none', background: 'none', fontSize: '14px', fontWeight: 600, color: colors.textSecondary, cursor: 'pointer', borderBottom: '2px solid transparent', marginBottom: '-1px' },
    tabActive: { color: colors.primary, borderBottom: `2px solid ${colors.primary}`, fontWeight: 700 },
    statCard: { backgroundColor: colors.bg, borderRadius: '8px', padding: '16px 20px', textAlign: 'center', border: `1px solid ${colors.border}` },
    statLabel: { fontSize: '11px', fontWeight: 600, color: colors.textMuted, textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '4px' },
    statValue: { fontSize: '26px', fontWeight: 800, color: colors.primary },
    logItem: { padding: '10px 0', borderBottom: `1px solid ${colors.border}`, fontSize: '12px' },
    logMeta: { display: 'flex', justifyContent: 'space-between', marginBottom: '4px' },
    logEvent: { fontWeight: 600, color: colors.text },
    logStatus: { fontSize: '11px', fontWeight: 700, padding: '2px 6px', borderRadius: '4px', textTransform: 'uppercase' },
    logStatusSuccess: { backgroundColor: colors.successLight, color: colors.success },
    logStatusFailed: { backgroundColor: colors.dangerLight, color: colors.danger },
    logStatusPending: { backgroundColor: colors.warningLight, color: colors.warning },
    logText: { color: colors.textSecondary, marginBottom: '2px' },
    logTime: { color: colors.textMuted, fontSize: '11px' },
    checkboxGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: '10px', backgroundColor: colors.bg, padding: '16px', borderRadius: '12px', border: `1px solid ${colors.border}`, maxHeight: '320px', overflowY: 'auto' },
    checkboxLabel: { display: 'flex', alignItems: 'center', gap: '10px', fontSize: '14px', cursor: 'pointer', padding: '6px 0' },
    examHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' },
    timerPanel: { display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 20px', backgroundColor: colors.primaryDark, color: '#fff', borderRadius: '12px', fontSize: '18px', fontWeight: 700, fontFamily: 'monospace' },
    questionCard: { backgroundColor: colors.surface, borderRadius: '16px', padding: '32px', flex: 1, border: `1px solid ${colors.border}` },
    paletteCard: { backgroundColor: colors.surface, borderRadius: '16px', padding: '24px', width: '280px', flexShrink: 0, border: `1px solid ${colors.border}` },
    optionItem: { display: 'flex', alignItems: 'center', gap: '16px', padding: '10px 16px', borderRadius: '12px', border: `1px solid ${colors.border}`, marginBottom: '6px', cursor: 'pointer', transition: 'all 0.15s', fontSize: '15px', lineHeight: '1.3' },
    optionItemSelected: { borderColor: colors.primary, backgroundColor: colors.primaryLight },
    optionMarker: { width: '36px', height: '36px', borderRadius: '50%', backgroundColor: colors.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '14px', color: colors.primary, flexShrink: 0 },
    paletteGrid: { display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '8px' },
    paletteBtn: { width: '100%', aspectRatio: '1', borderRadius: '8px', border: `1px solid ${colors.border}`, backgroundColor: colors.surface, fontSize: '13px', fontWeight: 600, cursor: 'pointer', color: colors.textSecondary },
    paletteBtnActive: { borderColor: colors.primary, backgroundColor: colors.primary, color: '#fff' },
    paletteBtnAnswered: { borderColor: colors.success, backgroundColor: colors.successLight, color: colors.success },
    paletteBtnFlagged: { borderColor: colors.danger, backgroundColor: colors.dangerLight, color: colors.danger },
    legendItem: { display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: colors.textSecondary },
    legendDot: { width: '10px', height: '10px', borderRadius: '50%' },
    resultCircle: { width: '160px', height: '160px', borderRadius: '50%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', margin: '0 auto 32px', border: `8px solid ${colors.primaryLight}` },
    resultCirclePassed: { borderColor: colors.success },
    resultCircleFailed: { borderColor: colors.warning },
    reviewCard: { backgroundColor: colors.surface, borderRadius: '16px', padding: '24px', border: `1px solid ${colors.border}`, borderLeftWidth: '6px' },
    badge: { display: 'inline-flex', padding: '4px 12px', borderRadius: '6px', fontSize: '12px', fontWeight: 700, textTransform: 'uppercase' },
    badgeSuccess: { backgroundColor: colors.successLight, color: colors.success },
    badgeDanger: { backgroundColor: colors.dangerLight, color: colors.danger },
    pacingBehind: { padding: '12px 16px', borderRadius: '8px', fontSize: '13px', fontWeight: 600, marginBottom: '16px', backgroundColor: colors.dangerLight, color: colors.danger },
    pacingOnTrack: { padding: '12px 16px', borderRadius: '8px', fontSize: '13px', fontWeight: 600, marginBottom: '16px', backgroundColor: colors.successLight, color: colors.success },
    fallbackBanner: { padding: '14px 18px', backgroundColor: colors.warningLight, border: `1px solid ${colors.warning}`, borderRadius: '10px', color: '#92400e', fontSize: '14px', marginBottom: '20px', fontWeight: 600 },
    explanationBox: { marginTop: '16px', backgroundColor: colors.primaryLight, border: `1px solid #c7d2fe`, borderRadius: '10px', padding: '20px', fontSize: '14px', lineHeight: '1.6' },
  };

  const sidebarNavItems = [
    { id: 'DASHBOARD', label: 'Dashboard', icon: <LayoutGrid size={16} color="#fff" /> },
    { id: 'NEWS', label: 'News & Updates', icon: <Newspaper size={16} color="#fff" /> },
    { id: 'PROFILE', label: 'Profile', icon: <User size={16} color="#fff" /> },
    { id: 'ANALYTICS', label: 'Analytics', icon: <BarChart3 size={16} color="#fff" /> },
    { id: 'EXAM_TRICK', label: 'Exam Tricks', icon: <Lightbulb size={16} color="#fff" /> },
  ];

  const isSidebarActive = (id: string) => {
    if (id === 'DASHBOARD' && screen === 'DASHBOARD' && dashboardMode !== 'ANALYTICS') return true;
    if (id === 'NEWS' && (screen === 'NEWS' || screen === 'NEWS_DETAIL')) return true;
    if (id === 'PROFILE' && screen === 'PROFILE') return true;
    if (id === 'ANALYTICS' && screen === 'DASHBOARD' && dashboardMode === 'ANALYTICS') return true;
    return false;
  };

  const handleSidebarClick = (id: string) => {
    if (screen === 'EXAM') {
      setShowSubmitConfirm(true);
      return;
    }
    if (id === 'DASHBOARD') {
      setDashboardMode('DAILY_QUIZ');
      setScreen('DASHBOARD');
    }
    if (id === 'NEWS') {
      setScreen('NEWS');
      fetchExternalNews(newsPage, newsCategory);
    }
    if (id === 'PROFILE') {
      setScreen('PROFILE');
    }
    if (id === 'ANALYTICS') {
      if (isFreeMode) {
        setUpgradeModalMessage("Analytics performance reports are restricted in Free Mode. Please subscribe or buy a passcode to unlock full analytics.");
        setShowUpgradeModal(true);
        return;
      }
      setDashboardMode('ANALYTICS');
      setScreen('DASHBOARD');
    }
    if (id === 'EXAM_TRICK') {
      setShowExamTrickModal(true);
    }
  };

  const handleSwitchSavedAccount = async (passcode: string) => {
    if (window.api && window.api.switchSavedLogin) {
      const res = await window.api.switchSavedLogin(passcode);
      if (res.success) {
        await checkActivation();
        alert("Switched account profile successfully!");
      } else {
        alert(res.error || "Failed to switch profile.");
      }
    }
  };

  const handleDeleteSavedAccount = async (passcode: string) => {
    if (!window.confirm("Remove this saved passcode profile from device?")) return;
    if (window.api && window.api.deleteSavedLogin) {
      await window.api.deleteSavedLogin(passcode);
      loadSavedLogins();
    }
  };

  return (
    <div style={styles.app}>
      <UpdateBanner currentScreen={screen} />
      {/* Sidebar - Hidden in Mock Exam Room to prevent distractions */}
      {screen !== 'ACTIVATION' && !(screen === 'EXAM' && !isPracticeMode && !isQuizMode) && !(screen === 'INSTRUCTIONS' && !isPracticeMode && !isQuizMode) && (
        <aside style={styles.sidebar}>
          <div style={styles.sidebarBrand}>
            <img src="./icon.png" style={{ width: '36px', height: '36px', borderRadius: '50%', border: '2px solid white' }} alt="App Icon" />
            <span style={styles.sidebarBrandText}>Fillop CBT</span>
          </div>

          <nav style={styles.sidebarNav}>
            {sidebarNavItems.map(item => {
              const active = isSidebarActive(item.id);
              return (
                <button
                  key={item.id}
                  style={{
                    ...styles.sidebarItem,
                    ...(active ? styles.sidebarItemActive : {})
                  }}
                  onClick={() => handleSidebarClick(item.id)}
                >
                  <span style={{ width: '28px', height: '28px', borderRadius: '8px', backgroundColor: active ? 'rgba(255,255,255,0.25)' : 'rgba(255,255,255,0.05)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '12px', fontWeight: 700 }}>
                    {item.icon}
                  </span>
                  {item.label}
                </button>
              );
            })}

            <button
              style={{
                ...styles.sidebarItem,
                marginTop: '8px',
                border: '1px solid rgba(255,255,255,0.15)',
               
                marginBottom: '16px'
              }}
              onClick={triggerBuyPasscodeOnline}
            >
              <span style={{ width: '28px', height: '28px', borderRadius: '8px', backgroundColor: 'rgba(255,255,255,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '12px', fontWeight: 700 }}>
                <ShoppingCart size={16} color="#fff" />
              </span>
              Buy Passcode Online
            </button>
          </nav>

          {/* Sidebar Latest News Widgets */}
          <div style={{ padding: '0 16px', marginBottom: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 2px' }}>
              <span style={{ fontSize: '11px', fontWeight: 800, color: 'rgba(255,255,255,0.6)', textTransform: 'uppercase', letterSpacing: '0.8px' }}>Latest News</span>
              <button
                onClick={() => {
                  setScreen('NEWS');
                  fetchExternalNews(1, newsCategory);
                }}
                style={{ background: 'none', border: 'none', color: '#93c5fd', fontSize: '11px', fontWeight: 700, cursor: 'pointer', padding: 0 }}
              >
                View All →
              </button>
            </div>
            {newsList.slice(0, 1).map((item) => {
              const pubDate = item.published_at
                ? new Date(item.published_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
                : (item.created_at ? new Date(item.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : 'Recently Published');
              const handleSidebarNewsClick = () => {
                setSelectedNews(item);
                setScreen('NEWS_DETAIL');
              };

              return (
                <div
                  key={item.id}
                  onClick={handleSidebarNewsClick}
                  style={{
                    cursor: 'pointer',
                    borderRadius: '10px',
                    overflow: 'hidden',
                    backgroundColor: 'rgba(255, 255, 255, 0.08)',
                    border: '1px solid rgba(255, 255, 255, 0.15)',
                    padding: '8px',
                    transition: 'all 0.2s ease'
                  }}
                >
                  <div style={{ width: '100%', height: '90px', backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: '6px', marginBottom: '6px', overflow: 'hidden', position: 'relative' }}>
                    <img
                      src={item.thumbnail_url || item.image || "./icon.png"}
                      alt={item.title}
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = "./icon.png";
                      }}
                      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                    />
                  </div>
                  <div style={{ fontSize: '12px', fontWeight: 700, color: '#ffffff', lineHeight: 1.3, marginBottom: '4px', overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
                    {item.title}
                  </div>
                  <div style={{ fontSize: '10px', color: '#93c5fd', textAlign: 'right' }}>
                    {pubDate}
                  </div>
                </div>
              );
            })}
          </div>

          <div style={styles.sidebarFooter}>
            <div style={{ fontWeight: 600, color: '#c7d2fe', marginBottom: '2px' }}>
              {isFreeMode ? 'Free Trial Version' : `Activated: ${activation?.activated_at ? new Date(activation.activated_at).toLocaleDateString() : 'Active'}`}
            </div>
            <div>Offline Terminal v3.0</div>
          </div>
        </aside>
      )}

      <div style={styles.main}>
        {/* Header */}
        <header style={styles.header}>
          <div style={styles.headerLeft}>
            <span style={styles.headerTitle}>
              {screen === 'ACTIVATION' && 'Terminal Activation & Login'}
              {screen === 'DASHBOARD' && (isFreeMode ? 'Exam Dashboard (Free Mode)' : 'Exam Dashboard')}
              {screen === 'EXAM' && `${isSampleMode ? 'Sample Questions' : examType} Exam Room`}
              {screen === 'RESULT' && 'Exam Results'}
              {screen === 'REVIEW' && 'Question Review'}
              {screen === 'QUIZ_SUMMARY' && 'Daily Quiz Summary & Explanations'}
            </span>
            {activation && (
              <span style={{ fontSize: '12px', color: colors.textSecondary, fontWeight: 500 }}>
                • {activation.email}
              </span>
            )}
          </div>

          <div style={styles.headerRight}>
            {isFreeMode && (
              <button
                style={{ ...styles.btn, ...styles.btnSuccess, ...styles.btnSm }}
                onClick={() => setScreen('ACTIVATION')}
              >
                 Activate
              </button>
            )}

            {activation && (
              <span style={{
                fontSize: '11px',
                fontWeight: 700,
                padding: '2px 8px',
                borderRadius: '4px',
                backgroundColor: colors.successLight,
                color: colors.success
              }}>
                ACTIVATED
              </span>
            )}

            {(() => {
              const isEffectiveOnline = isNetworkOnline && syncStatus.isOnline;
              return (
                <>
                  <div style={styles.networkPill}>
                    <span style={{ ...styles.dot, backgroundColor: isEffectiveOnline ? colors.success : colors.danger }}></span>
                    <span>{isEffectiveOnline ? 'Online' : 'Offline'}</span>
                  </div>

                  <button
                    style={{ ...styles.btn, ...styles.btnSecondary, ...styles.btnSm, display: 'inline-flex', alignItems: 'center', gap: '6px', opacity: isSyncing ? 0.7 : 1 }}
                    onClick={triggerManualSync}
                    disabled={!isEffectiveOnline || isSyncing}
                    title="Synchronize local offline questions, topics, news, and results with Fillop cloud database"
                  >
                    <RefreshCw size={12} className={isSyncing ? 'spin' : ''} />
                    {isSyncing ? 'Syncing...' : 'Sync'}
                  </button>
                </>
              );
            })()}

            {screen === 'DASHBOARD' && (
              <button style={{ ...styles.btn, ...styles.btnSecondary, ...styles.btnSm }} onClick={handleLogout}>
                {isFreeMode ? 'Change Login' : 'Log Out'}
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsDarkMode(!isDarkMode)}
              aria-label="Toggle dark mode"
              style={{
                width: '44px',
                height: '24px',
                border: 'none',
                borderRadius: '12px',
                padding: '2px',
                cursor: 'pointer',
                background: isDarkMode ? '#374151' : '#e5e7eb',
                display: 'flex',
                alignItems: 'center',
                justifyContent: isDarkMode ? 'flex-end' : 'flex-start',
                transition: 'all 0.2s ease',
              }}
            >
              <span
                style={{
                  width: '20px',
                  height: '20px',
                  borderRadius: '50%',
                  background: isDarkMode ? '#111827' : '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.15)',
                }}
              >
                {isDarkMode ? (
                  <Moon size={12} strokeWidth={2.2} color="#fff" />
                ) : (
                  <Sun size={12} strokeWidth={2.2} color="#374151" />
                )}
              </span>
            </button>

          </div>
        </header>

      <main
  style={{
    ...styles.content,
    ...((screen === 'EXAM' || screen === 'INSTRUCTIONS') ? { padding: 0, overflow: 'hidden' } : {}),
  }}
>
          {/* ================= ACTIVATION SCREEN ================= */}
          {screen === 'ACTIVATION' && (
            <div style={{ maxWidth: '460px', margin: '60px auto' }}>
              <div style={styles.card}>
                <div style={{ textAlign: 'center', marginBottom: '28px' }}>
                  <img src="./icon.png" style={{ width: '80px', height: '80px', borderRadius: '50%', margin: '0 auto 16px', display: 'block', border: `3px solid ${colors.primary}` }} alt="App Icon" />
                  <h1 style={{ fontSize: '24px', fontWeight: 800, color: colors.text, marginBottom: '8px' }}>Candidate Sign In</h1>
                  <p style={{ color: colors.textSecondary, fontSize: '14px', lineHeight: 1.5 }}>
                    Enter your email and passcode to activate full access, or proceed directly to the Free Version.
                  </p>
                </div>

                <form onSubmit={handleActivateSubmit}>
                  {/* Saved Profile Suggestions / Quick Login Chips */}
                  {savedLoginsList.length > 0 && (
                    <div style={{ marginBottom: '20px', backgroundColor: colors.bg, padding: '14px', borderRadius: '12px', border: `1px solid ${colors.border}` }}>
                      <div style={{ fontSize: '11px', fontWeight: 700, color: colors.textMuted, textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <User size={13} color={colors.primary} /> Saved Profiles on Device
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '160px', overflowY: 'auto' }}>
                        {savedLoginsList.map(item => {
                          const isSelected = actEmail.trim().toLowerCase() === item.email.toLowerCase() && actPasscode.trim() === item.passcode;
                          const displayName = item.user_name || item.email.split('@')[0];
                          return (
                            <div
                              key={item.passcode}
                              onClick={() => {
                                setActEmail(item.email);
                                setActPasscode(item.passcode);
                                setActError('');
                              }}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                padding: '8px 12px',
                                borderRadius: '8px',
                                backgroundColor: isSelected ? colors.primaryLight : colors.surface,
                                border: `1px solid ${isSelected ? colors.primary : colors.border}`,
                                cursor: 'pointer',
                                transition: 'all 0.15s ease'
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <div style={{ width: '28px', height: '28px', borderRadius: '50%', backgroundColor: colors.primary, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '11px', fontWeight: 800, flexShrink: 0 }}>
                                  {displayName.charAt(0).toUpperCase()}
                                </div>
                                <div style={{ textAlign: 'left' }}>
                                  <div style={{ fontSize: '13px', fontWeight: 700, color: colors.text }}>{displayName}</div>
                                  <div style={{ fontSize: '11px', color: colors.textMuted }}>{item.email}</div>
                                </div>
                              </div>
                              <div style={{ fontSize: '12px', fontFamily: 'monospace', fontWeight: 800, color: colors.primary, backgroundColor: colors.bg, padding: '2px 6px', borderRadius: '4px' }}>
                                {item.passcode}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div style={styles.formGroup}>
                    <label style={styles.label}>Email Address</label>
                    <input
                      type="email"
                      style={styles.input}
                      placeholder="user@example.com"
                      value={actEmail}
                      onChange={(e) => setActEmail(e.target.value)}
                      required
                    />
                  </div>

                  <div style={styles.formGroup}>
                    <label style={styles.label}>Passcode (10 characters, e.g. 01520976GG)</label>
                    <input
                      type="text"
                      style={{ ...styles.input, fontFamily: 'monospace', letterSpacing: '0.08em' }}
                      placeholder="01520976GG"
                      value={actPasscode}
                      onChange={(e) => setActPasscode(e.target.value)}
                    />
                  </div>

                  {actError && (
                    <div style={{ color: colors.danger, fontWeight: 600, fontSize: '13px', marginBottom: '16px', backgroundColor: colors.dangerLight, padding: '12px', borderRadius: '8px' }}>
                      {actError}
                    </div>
                  )}

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <button
                      type="submit"
                      style={{ ...styles.btn, ...styles.btnPrimary, width: '100%', justifyContent: 'center', padding: '14px' }}
                      disabled={actLoading}
                    >
                      {actLoading ? 'Authenticating...' : (actPasscode.trim() ? 'Activate Device Terminal' : 'Login / Activate')}
                    </button>

                    <button
                      type="button"
                      style={{ ...styles.btn, ...styles.btnSecondary, width: '100%', justifyContent: 'center', padding: '12px' }}
                      onClick={handleProceedFreeMode}
                    >
                      Proceed with Free Version (Max 30 Qs / Math &amp; English)
                    </button>
                  </div>
                </form>

                <div style={{ borderTop: `1px solid ${colors.border}`, marginTop: '24px', paddingTop: '16px', textAlign: 'center' }}>
                  <p style={{ fontSize: '13px', color: colors.textSecondary, marginBottom: '8px' }}>
                    Don't have a passcode yet?
                  </p>
                  <button
                    onClick={triggerBuyPasscodeOnline}
                    style={{ ...styles.btn, backgroundColor: '#5a5858ff', color: '#fff', border: 'none', fontWeight: 700, padding: '8px 16px' }}
                  >
                    Buy Passcode &amp; Select Subjects Online
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ================= NEWS LIST SCREEN ================= */}
          {screen === 'NEWS' && (
            <div style={{ maxWidth: '1100px', margin: '30px auto', padding: '0 24px' }}>
              {/* Header section */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', flexWrap: 'wrap', gap: '16px' }}>
                <div>
                  <h1 style={{ fontSize: '26px', fontWeight: 800, color: colors.text, margin: 0, display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <Newspaper size={28} color={colors.primary} /> News &amp; Educational Updates
                  </h1>
                  <p style={{ color: colors.textSecondary, fontSize: '14px', margin: '6px 0 0' }}>
                    Stay informed with official examination announcements, timetable releases, and blog news from Fillop Technologies.
                  </p>
                </div>
                <button
                  style={{ ...styles.btn, ...styles.btnSecondary }}
                  onClick={() => setScreen('DASHBOARD')}
                >
                  ← Back to Dashboard
                </button>
              </div>

              {/* Category Filter Bar */}
              <div style={{ backgroundColor: colors.surface, borderRadius: '12px', padding: '16px 20px', border: `1px solid ${colors.border}`, marginBottom: '24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '13px', fontWeight: 700, color: colors.textSecondary, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    Filter by Category:
                  </span>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {newsCategories.map((cat) => {
                      const isSelected = newsCategory === cat;
                      return (
                        <button
                          key={cat}
                          onClick={() => {
                            setNewsCategory(cat);
                            setNewsPage(1);
                            fetchExternalNews(1, cat);
                          }}
                          style={{
                            padding: '6px 16px',
                            borderRadius: '20px',
                            fontSize: '13px',
                            fontWeight: 700,
                            cursor: 'pointer',
                            border: isSelected ? `2px solid ${colors.primary}` : `1px solid ${colors.border}`,
                            backgroundColor: isSelected ? colors.primary : 'transparent',
                            color: isSelected ? '#ffffff' : colors.text,
                            transition: 'all 0.2s ease'
                          }}
                        >
                          {cat}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div style={{ fontSize: '13px', color: colors.textSecondary, fontWeight: 600 }}>
                  Showing {newsList.length} {newsTotalItems > 0 ? `of ${newsTotalItems}` : ''} Articles
                </div>
              </div>

              {/* News Items Grid / List */}
              {newsLoading ? (
                <div style={{ textAlign: 'center', padding: '60px 20px', backgroundColor: colors.surface, borderRadius: '16px', border: `1px solid ${colors.border}` }}>
                  <div style={{ fontSize: '16px', fontWeight: 700, color: colors.primary }}>Fetching latest news updates...</div>
                </div>
              ) : newsList.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '60px 20px', backgroundColor: colors.surface, borderRadius: '16px', border: `1px solid ${colors.border}` }}>
                  <Newspaper size={48} color={colors.textMuted} style={{ marginBottom: '12px' }} />
                  <h3 style={{ fontSize: '18px', fontWeight: 700, color: colors.text, margin: '0 0 6px' }}>No news articles found</h3>
                  <p style={{ color: colors.textSecondary, fontSize: '14px', margin: 0 }}>Try selecting a different category filter or check back later.</p>
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '20px', marginBottom: '32px' }}>
                  {newsList.map((item) => {
                    const pubDate = item.published_at
                      ? new Date(item.published_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
                      : 'Recently Published';

                    return (
                      <div
                        key={item.id}
                        style={{
                          backgroundColor: colors.surface,
                          borderRadius: '16px',
                          overflow: 'hidden',
                          border: `1px solid ${colors.border}`,
                          boxShadow: '0 4px 12px rgba(0,0,0,0.03)',
                          display: 'flex',
                          flexDirection: 'column',
                          transition: 'transform 0.2s ease, box-shadow 0.2s ease'
                        }}
                      >
                        {/* Article Image Header */}
                        <div style={{ width: '100%', height: '180px', backgroundColor: colors.bg, overflow: 'hidden', position: 'relative' }}>
                          <img
                            src={item.thumbnail_url || item.coverImage || "./icon.png"}
                            alt={item.title}
                            onError={(e) => {
                              (e.target as HTMLImageElement).src = "./icon.png";
                            }}
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                          />
                          {item.category && (
                            <span
                              style={{
                                position: 'absolute',
                                top: '12px',
                                right: '12px',
                                backgroundColor: colors.primary,
                                color: '#ffffff',
                                fontSize: '11px',
                                fontWeight: 800,
                                padding: '4px 10px',
                                borderRadius: '12px',
                                textTransform: 'uppercase',
                                letterSpacing: '0.5px'
                              }}
                            >
                              {item.category}
                            </span>
                          )}
                        </div>

                        {/* Article Content */}
                        <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', flex: 1, justifyContent: 'space-between' }}>
                          <div>
                            <div style={{ fontSize: '12px', color: colors.textMuted, fontWeight: 600, marginBottom: '6px' }}>
                              {pubDate} {item.author ? `• By ${item.author}` : ''}
                            </div>
                            <h3 style={{ fontSize: '16px', fontWeight: 800, color: colors.text, lineHeight: 1.4, margin: '0 0 10px', overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
                              {item.title}
                            </h3>
                            <p style={{ fontSize: '13px', color: colors.textSecondary, lineHeight: 1.5, margin: '0 0 16px', overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical' }}>
                              {item.preview || item.content}
                            </p>
                          </div>

                          <div style={{ display: 'flex', gap: '8px', paddingTop: '12px', borderTop: `1px solid ${colors.border}` }}>
                           <button
  style={{ ...styles.btn, ...styles.btnPrimary, ...styles.btnSm, fontSize: '12px', fontWeight: 700, padding: '8px 16px' }}
  onClick={() => {
    setSelectedNews(item);
    setScreen('NEWS_DETAIL');
  }}
>
  Read Article
</button>
                            
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Pagination Controls */}
              {newsTotalPages > 1 && (
                <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '12px', marginBottom: '40px' }}>
                  <button
                    disabled={newsPage <= 1 || newsLoading}
                    onClick={() => {
                      const prev = newsPage - 1;
                      setNewsPage(prev);
                      fetchExternalNews(prev, newsCategory);
                    }}
                    style={{
                      ...styles.btn,
                      ...styles.btnSecondary,
                      opacity: newsPage <= 1 || newsLoading ? 0.5 : 1,
                      cursor: newsPage <= 1 || newsLoading ? 'not-allowed' : 'pointer'
                    }}
                  >
                    ← Previous Page
                  </button>

                  <span style={{ fontSize: '14px', fontWeight: 700, color: colors.text, padding: '0 12px' }}>
                    Page {newsPage} of {newsTotalPages}
                  </span>

                  <button
                    disabled={newsPage >= newsTotalPages || newsLoading}
                    onClick={() => {
                      const next = newsPage + 1;
                      setNewsPage(next);
                      fetchExternalNews(next, newsCategory);
                    }}
                    style={{
                      ...styles.btn,
                      ...styles.btnSecondary,
                      opacity: newsPage >= newsTotalPages || newsLoading ? 0.5 : 1,
                      cursor: newsPage >= newsTotalPages || newsLoading ? 'not-allowed' : 'pointer'
                    }}
                  >
                    Next Page →
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ================= NEWS DETAIL SCREEN ================= */}
          {screen === 'NEWS_DETAIL' && selectedNews && (
            <div style={{ maxWidth: '720px', margin: '40px auto', padding: '0 20px' }}>
              <button
                style={{ ...styles.btn, ...styles.btnSecondary, marginBottom: '24px' }}
                onClick={() => {
                  setSelectedNews(null);
                  setScreen('NEWS');
                }}
              >
                ← Back to News
              </button>

              <article style={{ backgroundColor: colors.surface, borderRadius: '16px', overflow: 'hidden', border: `1px solid ${colors.border}`, boxShadow: '0 4px 12px rgba(0,0,0,0.03)' }}>
                {/* News Cover Photo Header */}
                {selectedNews.thumbnail_url && (
                  <div style={{ width: '100%', height: '280px', overflow: 'hidden', position: 'relative' }}>
                    <img
                      src={selectedNews.thumbnail_url}
                      alt={selectedNews.title}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  </div>
                )}

                <div style={{ padding: '32px 40px' }}>
                  <header style={{ marginBottom: '24px', borderBottom: `1px solid ${colors.border}`, paddingBottom: '20px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                      <span style={{ color: colors.primary, fontWeight: 700, fontSize: '13px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                        Official Announcement
                      </span>
                      <span style={{ fontSize: '13px', color: colors.textMuted, fontWeight: 500 }}>
                        {selectedNews.published_at ? new Date(selectedNews.published_at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : 'Recently Published'}
                      </span>
                    </div>

                    <h1 style={{ fontSize: '30px', fontWeight: 800, color: colors.text, lineHeight: 1.3, margin: 0 }}>
                      {selectedNews.title}
                    </h1>
                  </header>

                  <section style={{ fontSize: '16px', lineHeight: 1.8, color: colors.text, whiteSpace: 'pre-line' }}>
                    {selectedNews.content}
                  </section>
                </div>
              </article>
            </div>
          )}

          {/* ================= DASHBOARD SCREEN ================= */}
          {screen === 'DASHBOARD' && (
            <div style={{ display: 'flex', gap: '24px', maxWidth: '1200px' }}>
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '24px' }}>

                {/* Free Version Callout Banner */}
                {isFreeMode && (
                  <div style={{
                    backgroundColor: 'rgba(72, 100, 223, 1)',
                  
                    borderRadius: '12px',
                    padding: '16px 24px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    color: '#fff'
                  }}>
                    <div>
                      <strong style={{ fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                       
                      </strong>
                      <p style={{ fontSize: '13px', marginTop: '4px', margin: 0 }}>
                        Restricted to Mathematics and English. Analytics and other subjects require a passcode.
                      </p>
                    </div>
                    <button
                      onClick={triggerBuyPasscodeOnline}
                      style={{ ...styles.btn, backgroundColor: "#fff", color: '#5a5858ff', border: 'none', fontWeight: 300, flexShrink: 0 }}
                    >
                      Buy Passcode Now 
                    </button>
                  </div>
                )}

                {/* Welcome Banner */}
                <div style={{ ...styles.card, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <h2 style={{ fontSize: '20px', fontWeight: 800, marginBottom: '4px', color: colors.text }}>
                      {isFreeMode ? 'Welcome Candidate (Free Mode)' : 'Welcome, Candidate'}
                    </h2>
                    <p style={{ color: colors.textSecondary, fontSize: '13px', margin: 0 }}>
                      Profile: <strong style={{ color: colors.primary }}>{activation ? activation.email : 'Unactivated Free Account'}</strong>
                      {!isFreeMode && activation?.exam_category && (
                        <span> • Category: <strong style={{ color: colors.primary }}>{activation.exam_category}</strong></span>
                      )}
                    </p>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <button
                      onClick={handleOpenLeaderboard}
                      style={{ ...styles.btn, ...styles.btnSecondary, fontWeight: 700, fontSize: '12px' }}
                      title="View weekly candidate performance rankings across all test candidates"
                    >
                      <Trophy size={14} color={colors.warning} /> Weekly Leaderboard
                    </button>
                  </div>
                </div>

                {/* Supported Examination Bodies Showcase - Modern Inline Bar */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '20px', borderBottom: `1px solid ${colors.border}`, paddingBottom: '14px' }}>
                  <span style={{ fontSize: '11px', fontWeight: 700, color: colors.textMuted, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    Supported Bodies:
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <img src="./jamb.webp" alt="JAMB Logo" style={{ width: '22px', height: '22px', objectFit: 'contain' }} />
                      <span style={{ fontWeight: 700, fontSize: '13px', color: colors.text }}>JAMB UTME</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <img src="./waec.webp" alt="WAEC Logo" style={{ width: '22px', height: '22px', objectFit: 'contain' }} />
                      <span style={{ fontWeight: 700, fontSize: '13px', color: colors.text }}>WAEC SSCE</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <img src="./NECO.jpg" alt="NECO Logo" style={{ width: '22px', height: '22px', objectFit: 'contain' }} />
                      <span style={{ fontWeight: 700, fontSize: '13px', color: colors.text }}>NECO SSCE</span>
                    </div>
                  </div>
                </div>

                {/* Mode Tabs + Content */}
                <div style={styles.card}>
                  <div style={styles.tabs}>
                    <button style={{ ...styles.tab, ...(dashboardMode === 'DAILY_QUIZ' ? styles.tabActive : {}) }} onClick={() => setDashboardMode('DAILY_QUIZ')}>Take Quiz</button>
                    <button style={{ ...styles.tab, ...(dashboardMode === 'PRACTICE' ? styles.tabActive : {}) }} onClick={() => setDashboardMode('PRACTICE')}>Study </button>
                    <button style={{ ...styles.tab, ...(dashboardMode === 'MOCK' ? styles.tabActive : {}) }} onClick={() => setDashboardMode('MOCK')}>Take Exams</button>
                    <button
                      style={{ ...styles.tab, ...(dashboardMode === 'ANALYTICS' ? styles.tabActive : {}) }}
                      onClick={() => {
                        if (isFreeMode) {
                          setUpgradeModalMessage("Performance analytics are restricted in the Free Version. Upgrade or subscribe online to view detailed analytics.");
                          setShowUpgradeModal(true);
                          return;
                        }
                        setDashboardMode('ANALYTICS');
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        Performance {isFreeMode && <Lock size={14} color={colors.warning} />}
                      </span>
                    </button>
                  </div>

                  <div style={{ display: 'flex', gap: '12px', marginBottom: '24px', alignItems: 'center' }}>
                    <span style={{ ...styles.label, margin: 0 }}>Exam Category</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <img
                        src={isSampleMode ? './icon.png' : examType === 'JAMB' ? './jamb.webp' : examType === 'WAEC' ? './waec.webp' : './NECO.jpg'}
                        alt={isSampleMode ? 'Sample Questions Logo' : `${examType} Logo`}
                        style={{ width: '28px', height: '28px', objectFit: 'contain' }}
                      />
                      <select
                        style={{ ...styles.select, width: '170px' }}
                        value={isSampleMode ? 'SAMPLE' : examType}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === 'SAMPLE') {
                            setIsSampleMode(true);
                            return;
                          }
                          setIsSampleMode(false);
                          setExamType(val as any);
                        }}
                      >
                        <option value="JAMB">JAMB CBT</option>
                        <option value="WAEC">WAEC</option>
                        <option value="NECO">NECO</option>
                        <option value="SAMPLE">Sample Questions</option>
                      </select>
                    </div>
                  </div>

                  {/* --- Mode: PRACTICE (STUDY MODE) --- */}
                  {dashboardMode === 'PRACTICE' && (
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
                        <h3 style={{ fontSize: '16px', fontWeight: 700, margin: 0 }}>Study Module Setup</h3>
                        <span style={{ fontSize: '16px', fontWeight: 900, color: '#ef4444', letterSpacing: '1px', textTransform: 'uppercase' }}>
                             STUDY MODE
                        </span>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                        <div style={styles.formGroup}>
                          <label style={styles.label}>Subject to Study</label>
                          <select
                            style={styles.select}
                            value={practiceSubject}
                            onChange={(e) => {
                              const selectedId = Number(e.target.value);
                              const subObj = subjectsList.find(s => s.id === selectedId);
                              if (subObj && (subObj as any).is_locked) {
                                setUpgradeModalMessage(`Access to ${subObj.name} is restricted. Buy a passcode or upgrade your subscription online to unlock this subject.`);
                                setShowUpgradeModal(true);
                                setPracticeSubject('');
                                return;
                              }
                              setPracticeSubject(selectedId || '');
                            }}
                          >
                            <option value="">-- Choose Subject --</option>
                            {subjectsList.map(s => {
                              const isLocked = (s as any).is_locked;
                              return (
                                <option key={s.id} value={s.id}>
                                  {isLocked ? `[Locked] ${s.name} (Subscription Required)` : s.name}
                                </option>
                              );
                            })}
                          </select>
                        </div>

                                                <div style={styles.formGroup}>
                          <label style={styles.label}>Specific Topics Filter (Optional)</label>
                          {!practiceSubject ? (
                            <div style={{ fontSize: '12px', color: colors.textMuted, fontStyle: 'italic', padding: '10px 14px', backgroundColor: colors.bg, borderRadius: '8px', border: `1px solid ${colors.border}` }}>
                              Select a subject above to choose specific topics.
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setShowTopicModal(true)}
                              style={{
                                ...styles.btn,
                                ...styles.btnSecondary,
                                width: '100%',
                                justifyContent: 'space-between',
                                padding: '12px 16px',
                                fontWeight: 700
                              }}
                            >
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                                <Layers size={15} color={colors.primary} />
                                {practiceTopics.length > 0
                                  ? `${practiceTopics.length} topic${practiceTopics.length > 1 ? 's' : ''} selected`
                                  : 'All topics included — tap to filter topics'}
                              </span>
                              <span style={{ color: colors.primary, fontWeight: 800 }}>Select Topics →</span>
                            </button>
                          )}
                        </div>

                        <div style={styles.formGroup}>
                          <label style={styles.label}>Past Year Paper (Optional)</label>
                          <select style={styles.select} value={practiceYear} onChange={(e) => setPracticeYear(Number(e.target.value))} disabled={!practiceSubject}>
                            <option value="">Randomized Years</option>
                            {yearsList.map(y => (
                              <option key={y} value={y}>{y}</option>
                            ))}
                          </select>
                        </div>

                        <label style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '14px', fontWeight: 600, cursor: 'pointer', padding: '4px 0' }}>
                          <input
                            type="checkbox"
                            checked={practiceTimed}
                            onChange={(e) => setPracticeTimed(e.target.checked)}
                            style={{ width: '18px', height: '18px', cursor: 'pointer', accentColor: colors.primary }}
                          />
                          Enable Countdown Timer
                        </label>

                        <button style={{ ...styles.btn, ...styles.btnSuccess, ...styles.btnLg, marginTop: '8px', width: 'fit-content' }} onClick={startPracticeSession} disabled={!practiceSubject}>
                          Launch Study Session
                        </button>
                      </div>
                    </div>
                  )}

                  {/* --- Mode: MOCK --- */}
                  {dashboardMode === 'MOCK' && (
                    <div>
                      <h3 style={{ fontSize: '16px', fontWeight: 700, marginBottom: '8px' }}>Mock Examination Room</h3>
                      <p style={{ fontSize: '13px', color: colors.textSecondary, marginBottom: '24px', lineHeight: 1.5 }}>
                        {isSampleMode
                          ? 'Sample Questions: every subject is unlocked, unlock limits do not apply, and your result is a plain percentage score.'
                          : isFreeMode ? 'Free Version is restricted to 30 questions per subject in English & Mathematics.' : 'Select up to 4 subjects assigned to your passcode subscription.'}
                      </p>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                        <div style={styles.formGroup}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                            <label style={styles.label}>Select Subjects (up to 4)</label>
                            {subjectsList.length > 12 && (
                              <button
                                type="button"
                                onClick={() => setShowAllMockSubjects(!showAllMockSubjects)}
                                style={{
                                  background: 'none',
                                  border: 'none',
                                  color: colors.primary,
                                  fontWeight: 700,
                                  fontSize: '12px',
                                  cursor: 'pointer',
                                  padding: 0
                                }}
                              >
                                {showAllMockSubjects ? '▲ Show Fewer Subjects' : `▼ View More Subjects (${subjectsList.length - 12} More)`}
                              </button>
                            )}
                          </div>

                          <div style={styles.checkboxGrid}>
                            {(() => {
                              const priorityOrder = [
                                'english language', 'english',
                                'mathematics',
                                'physics',
                                'chemistry',
                                'accounting', 'financial accounting',
                                'commerce',
                                'literature', 'literature in english'
                              ];

                              const sortedSubjects = [...subjectsList].sort((a, b) => {
                                const lockedA = Boolean((a as any).is_locked);
                                const lockedB = Boolean((b as any).is_locked);
                                if (lockedA !== lockedB) return lockedA ? 1 : -1;

                                const nameA = a.name.toLowerCase();
                                const nameB = b.name.toLowerCase();

                                const idxA = priorityOrder.findIndex(p => nameA === p || nameA.includes(p));
                                const idxB = priorityOrder.findIndex(p => nameB === p || nameB.includes(p));

                                const rankA = idxA !== -1 ? idxA : 999;
                                const rankB = idxB !== -1 ? idxB : 999;

                                if (rankA !== rankB) return rankA - rankB;
                                return nameA.localeCompare(nameB);
                              });

                              const visibleSubjects = showAllMockSubjects ? sortedSubjects : sortedSubjects.slice(0, 12);

                              return visibleSubjects.map(s => {
                                const isChecked = mockSelectedSubjects.includes(s.id);
                                const isLocked = (s as any).is_locked;
                                const isLimitReached = !isSampleMode && examType === 'JAMB' && mockSelectedSubjects.length >= 4 && !isChecked;
                                return (
                                  <label
                                    key={s.id}
                                    style={{
                                      ...styles.checkboxLabel,
                                      backgroundColor: isLocked ? (isDarkMode ? '#1e293b' : '#f8fafc') : '#1e3a8a',
                                      color: isLocked ? colors.textMuted : '#ffffff',
                                      border: `1px solid ${isLocked ? colors.border : '#1e3a8a'}`,
                                      fontWeight: isLocked ? 500 : 700,
                                      padding: '10px 14px',
                                      borderRadius: '8px',
                                      cursor: isLimitReached ? 'not-allowed' : 'pointer',
                                      opacity: isLimitReached ? 0.5 : 1,
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: '10px',
                                      transition: 'all 0.15s ease',
                                      boxShadow: isLocked ? 'none' : '0 2px 6px rgba(30, 58, 138, 0.25)'
                                    }}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={isChecked}
                                      disabled={isLimitReached}
                                      onChange={() => {
                                        if (isLocked) {
                                          setUpgradeModalMessage(`Access to ${s.name} is restricted. Click Buy Now to select and pay for this subject.`);
                                          setShowUpgradeModal(true);
                                          return;
                                        }
                                        if (isLimitReached) {
                                          alert("JAMB Mock exams require exactly 4 subjects. Uncheck a subject first to select a different one.");
                                          return;
                                        }
                                        if (isChecked) {
                                          setMockSelectedSubjects(prev => prev.filter(id => id !== s.id));
                                        } else {
                                          setMockSelectedSubjects(prev => [...prev, s.id]);
                                        }
                                      }}
                                      style={{ width: '16px', height: '16px', accentColor: '#ffffff', cursor: isLimitReached ? 'not-allowed' : 'pointer' }}
                                    />
                                    {isLocked ? (
                                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                        <Lock size={14} color={colors.warning} /> {s.name}
                                      </span>
                                    ) : (
                                      <span>{s.name}</span>
                                    )}
                                  </label>
                                );
                              });
                            })()}
                          </div>

                          {!showAllMockSubjects && subjectsList.length > 12 && (
                            <div style={{ marginTop: '10px', textAlign: 'center' }}>
                              <button
                                type="button"
                                onClick={() => setShowAllMockSubjects(true)}
                                style={{ ...styles.btn, ...styles.btnSecondary, ...styles.btnSm, fontWeight: 700 }}
                              >
                                View More Subjects ({subjectsList.length - 12} More)
                              </button>
                            </div>
                          )}
                        </div>

                        <div style={styles.formGroup}>
                          <label style={styles.label}>Selection Mode</label>
                          <div style={{ display: 'flex', gap: '20px' }}>
                            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px', cursor: 'pointer' }}>
                              <input type="radio" name="mock-mode" checked={mockSelectionMode === 'RANDOM'} onChange={() => setMockSelectionMode('RANDOM')} style={{ accentColor: colors.primary }} />
                              Stratified Random
                            </label>
                            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px', cursor: 'pointer' }}>
                              <input type="radio" name="mock-mode" checked={mockSelectionMode === 'YEAR'} onChange={() => setMockSelectionMode('YEAR')} style={{ accentColor: colors.primary }} />
                              By Past Year
                            </label>
                          </div>
                        </div>

                        {mockSelectionMode === 'YEAR' && (
                          <div style={styles.formGroup}>
                            <label style={styles.label}>Target Past Year</label>
                            <select style={styles.select} value={mockSelectedYear} onChange={(e) => setMockSelectedYear(Number(e.target.value))}>
                              <option value="">-- Choose Year --</option>
                              <option value="2023">2023</option>
                              <option value="2022">2022</option>
                              <option value="2021">2021</option>
                            </select>
                          </div>
                        )}

                        <button style={{ ...styles.btn, ...styles.btnSuccess, ...styles.btnLg, width: 'fit-content' }} onClick={startMockSession} disabled={mockSelectedSubjects.length === 0}>
                          Begin Official Mock Exam
                        </button>
                      </div>
                    </div>
                  )}

                  {/* --- Mode: DAILY_QUIZ --- */}
                  {dashboardMode === 'DAILY_QUIZ' && (
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
                        <h3 style={{ fontSize: '18px', fontWeight: 800, margin: 0, color: colors.text }}>
                           Daily Speed Quiz
                        </h3>
                        <span style={{ fontSize: '12px', fontWeight: 800, color: colors.primary, backgroundColor: colors.primaryLight, padding: '4px 12px', borderRadius: '20px' }}>
                          {isFreeMode ? 'FREE MODE' : 'ACTIVATED'}
                        </span>
                      </div>

                      <div style={{ backgroundColor: colors.bg, borderRadius: '16px', padding: '24px', border: `1px solid ${colors.border}`, marginBottom: '24px' }}>
                        <p style={{ color: colors.textSecondary, fontSize: '14px', lineHeight: '1.6', marginBottom: '20px' }}>
                          Challenge yourself with a daily quick-fire quiz! The system selects <strong>10 to 15 random questions</strong> with 30 seconds allocated per question.
                        </p>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', marginBottom: '24px' }}>
                          <div style={{ backgroundColor: colors.surface, padding: '16px', borderRadius: '12px', border: `1px solid ${colors.border}` }}>
                            <div style={{ fontSize: '12px', color: colors.textMuted, fontWeight: 700, textTransform: 'uppercase' }}>Time Rate</div>
                            <div style={{ fontSize: '20px', fontWeight: 800, color: colors.primary, marginTop: '4px' }}>30 Sec / Question</div>
                          </div>
                          <div style={{ backgroundColor: colors.surface, padding: '16px', borderRadius: '12px', border: `1px solid ${colors.border}` }}>
                            <div style={{ fontSize: '12px', color: colors.textMuted, fontWeight: 700, textTransform: 'uppercase' }}>Question Count</div>
                            <div style={{ fontSize: '20px', fontWeight: 800, color: colors.success, marginTop: '4px' }}>10 – 15 Questions</div>
                          </div>
                          <div style={{ backgroundColor: colors.surface, padding: '16px', borderRadius: '12px', border: `1px solid ${colors.border}` }}>
                            <div style={{ fontSize: '12px', color: colors.textMuted, fontWeight: 700, textTransform: 'uppercase' }}>Submission</div>
                            <div style={{ fontSize: '20px', fontWeight: 800, color: colors.text, marginTop: '4px' }}>Auto-Advance on Choice</div>
                          </div>
                        </div>

                        <button
                          style={{ ...styles.btn, ...styles.btnPrimary, ...styles.btnLg, width: '100%', justifyContent: 'center', fontWeight: 800, fontSize: '16px', padding: '16px' }}
                          onClick={startDailyQuizSession}
                        >
                          Launch Daily Quiz
                        </button>
                      </div>
                    </div>
                  )}

                  {/* --- Mode: ANALYTICS --- */}
                  {dashboardMode === 'ANALYTICS' && (
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                        <h3 style={{ fontSize: '16px', fontWeight: 700, margin: 0 }}>Performance Analytics &amp; Mastery Breakdown</h3>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', marginBottom: '24px' }}>
                        <div style={styles.statCard}>
                          <div style={styles.statLabel}>Total Exams</div>
                          <div style={styles.statValue}>{historyResults.length}</div>
                        </div>
                        <div style={styles.statCard}>
                          <div style={styles.statLabel}>Cumulative Average</div>
                          <div style={{ ...styles.statValue, color: colors.success }}>
                            {historyResults.length > 0 ? (historyResults.reduce((acc, r) => acc + r.percentage, 0) / historyResults.length).toFixed(1) : '0'}%
                          </div>
                        </div>
                        <div style={styles.statCard}>
                          <div style={styles.statLabel}>Top Score</div>
                          <div style={{ ...styles.statValue, color: colors.primary }}>
                            {historyResults.length > 0 ? Math.max(...historyResults.map(r => r.percentage)).toFixed(1) : '0'}%
                          </div>
                        </div>
                      </div>

                      {/* Charts: Donut, Line & Bar Charts */}
                      {(() => {
                        let totalCorrect = 0;
                        let totalQuestions = 0;

                        historyResults.forEach(r => {
                          totalCorrect += (r.score || 0);
                          totalQuestions += (r.total_questions || 0);
                        });

                        const totalIncorrect = Math.max(0, totalQuestions - totalCorrect);
                        const correctPct = totalQuestions > 0 ? (totalCorrect / totalQuestions) * 100 : 75;

                        // Donut Chart calculations
                        const rad = 80;
                        const cx = 100;
                        const cy = 100;
                        const angle = (correctPct / 100) * 360;
                        const radians = (angle - 90) * (Math.PI / 180);
                        const x = cx + rad * Math.cos(radians);
                        const y = cy + rad * Math.sin(radians);
                        const largeArcFlag = angle > 180 ? 1 : 0;

                        const pathData = totalQuestions === 0 || correctPct === 100
                          ? `M ${cx} ${cy - rad} A ${rad} ${rad} 0 1 1 ${cx - 0.01} ${cy - rad} Z`
                          : `M ${cx} ${cy} L ${cx} ${cy - rad} A ${rad} ${rad} 0 ${largeArcFlag} 1 ${x} ${y} Z`;

                        // Line Chart Data (Performance over time - up to last 10 attempts)
                        const recentHistory = [...historyResults].reverse().slice(-10);
                        const linePoints = recentHistory.map((h, idx) => {
                          const px = 20 + (idx / Math.max(1, recentHistory.length - 1)) * 260;
                          const py = 120 - (h.percentage / 100) * 100;
                          return `${px},${py}`;
                        }).join(' ');

                        return (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px', marginBottom: '24px' }}>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px' }}>
                              {/* 1. Accuracy Donut Chart */}
                              <div style={{ backgroundColor: colors.bg, padding: '20px', borderRadius: '16px', border: `1px solid ${colors.border}`, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                                <h4 style={{ fontSize: '14px', fontWeight: 800, color: colors.text, marginBottom: '12px' }}>Pass/Fail &amp; Accuracy Split</h4>
                                <svg width="200" height="200" viewBox="0 0 200 200">
                                  <circle cx={cx} cy={cy} r={rad} fill={colors.danger}>
                                    <title>{`Incorrect / Unanswered: ${totalIncorrect} (${(100 - correctPct).toFixed(1)}%)`}</title>
                                  </circle>
                                  <path d={pathData} fill={colors.success}>
                                    <title>{`Correct Answers: ${totalCorrect} (${correctPct.toFixed(1)}%)`}</title>
                                  </path>
                                  <circle cx={cx} cy={cy} r="45" fill={colors.surface} />
                                  <text x={cx} y={cy - 2} textAnchor="middle" dominantBaseline="middle" fill={colors.text} fontSize="18" fontWeight="800">
                                    {totalQuestions > 0 ? `${correctPct.toFixed(0)}%` : '75%'}
                                  </text>
                                  <text x={cx} y={cy + 16} textAnchor="middle" dominantBaseline="middle" fill={colors.textMuted} fontSize="10" fontWeight="700">
                                    Accuracy
                                  </text>
                                </svg>
                                <div style={{ display: 'flex', gap: '16px', marginTop: '12px', fontSize: '12px', fontWeight: 700 }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: colors.success }}></span>
                                    Correct ({totalQuestions > 0 ? totalCorrect : '75%'})
                                  </div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: colors.danger }}></span>
                                    Incorrect ({totalQuestions > 0 ? totalIncorrect : '25%'})
                                  </div>
                                </div>
                              </div>

                              {/* 2. Performance Over Time Line Chart */}
                              <div style={{ backgroundColor: colors.bg, padding: '20px', borderRadius: '16px', border: `1px solid ${colors.border}`, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                                <h4 style={{ fontSize: '14px', fontWeight: 800, color: colors.text, marginBottom: '12px' }}>Performance Over Time</h4>
                                {recentHistory.length === 0 ? (
                                  <p style={{ color: colors.textMuted, fontSize: '12px', margin: 'auto' }}>Take exams to plot performance trajectory.</p>
                                ) : (
                                  <svg width="100%" height="160" viewBox="0 0 300 140" style={{ overflow: 'visible' }}>
                                    <line x1="20" y1="20" x2="280" y2="20" stroke={colors.border} strokeDasharray="3 3" />
                                    <line x1="20" y1="70" x2="280" y2="70" stroke={colors.border} strokeDasharray="3 3" />
                                    <line x1="20" y1="120" x2="280" y2="120" stroke={colors.border} />
                                    {recentHistory.length > 1 && (
                                      <polyline fill="none" stroke={colors.primary} strokeWidth="3" points={linePoints} />
                                    )}
                                    {recentHistory.map((h, idx) => {
                                      const px = 20 + (idx / Math.max(1, recentHistory.length - 1)) * 260;
                                      const py = 120 - (h.percentage / 100) * 100;
                                      const dateStr = h.submitted_at ? new Date(h.submitted_at).toLocaleDateString() : 'Recent';
                                      return (
                                        <g key={idx}>
                                          <circle cx={px} cy={py} r="5" fill={h.percentage >= 50 ? colors.success : colors.danger}>
                                            <title>{`Attempt ${idx + 1}: ${h.percentage.toFixed(1)}% (${h.score}/${h.total_questions}) on ${dateStr}`}</title>
                                          </circle>
                                          <text x={px} y={py - 10} fontSize="10" fontWeight="700" fill={colors.text} textAnchor="middle">{h.percentage.toFixed(1)}%</text>
                                        </g>
                                      );
                                    })}
                                  </svg>
                                )}
                              </div>
                            </div>

                            {/* Attempt History List */}
                            <div style={{ backgroundColor: colors.bg, padding: '20px', borderRadius: '16px', border: `1px solid ${colors.border}` }}>
                              <h4 style={{ fontSize: '15px', fontWeight: 800, marginBottom: '12px', color: colors.text }}>
                                Exam Attempt History &amp; Breakdown
                              </h4>
                              <div style={{ maxHeight: '260px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                {historyResults.length === 0 ? (
                                  <p style={{ color: colors.textMuted, fontSize: '13px' }}>
                                    No completed exam records found. Take an exam or practice test to view detailed history!
                                  </p>
                                ) : (
                                  historyResults.map((r, i) => (
                                    <div key={r.id || i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', backgroundColor: colors.surface, padding: '12px 16px', borderRadius: '10px', border: `1px solid ${colors.border}` }}>
                                      <div>
                                        <div style={{ fontWeight: 700, fontSize: '14px', color: colors.text }}>
                                          {r.exam_type || examType} Test ({r.score} / {r.total_questions} Correct)
                                        </div>
                                        <div style={{ fontSize: '11px', color: colors.textMuted }}>
                                          Submitted: {r.submitted_at ? new Date(r.submitted_at).toLocaleString() : 'Recently'}
                                        </div>
                                      </div>

                                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                        <span style={{ fontWeight: 800, fontSize: '16px', color: r.percentage >= 50 ? colors.success : colors.danger }}>
                                          {r.percentage.toFixed(1)}%
                                        </span>
                                        <button
                                          style={{ ...styles.btn, ...styles.btnSecondary, ...styles.btnSm, fontSize: '12px', fontWeight: 700 }}
                                          onClick={() => {
                                            setActiveResult(r);
                                            setScreen('REVIEW');
                                          }}
                                        >
                                          Inspect Answers
                                        </button>
                                      </div>
                                    </div>
                                  ))
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  )}
                </div>
              </div>

              {/* Right Panel: Software Updates & Sync */}
              <div style={{ width: '340px', flexShrink: 0, display: 'flex', flexDirection: 'column', gap: '24px' }}>
                <div style={styles.card}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <h3 style={{ fontSize: '14px', fontWeight: 800, textTransform: 'uppercase', color: colors.textMuted, margin: 0, letterSpacing: '0.5px' }}>UPDATES</h3>
                      {softwareUpdates.length > 0 && (
                        <span style={{ fontSize: '11px', fontWeight: 800, backgroundColor: colors.primary, color: 'white', padding: '2px 8px', borderRadius: '12px' }}>
                          {softwareUpdates.length} New
                        </span>
                      )}
                    </div>
                    <button
                      onClick={handleCheckUpdatesRealtime}
                      disabled={isCheckingUpdates || !isNetworkOnline}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '4px 10px',
                        fontSize: '11px',
                        fontWeight: 700,
                        borderRadius: '6px',
                        border: `1px solid ${colors.border}`,
                        backgroundColor: isDarkMode ? '#1e293b' : '#f1f5f9',
                        color: colors.primary,
                        cursor: isCheckingUpdates || !isNetworkOnline ? 'not-allowed' : 'pointer',
                        opacity: isCheckingUpdates || !isNetworkOnline ? 0.6 : 1,
                        transition: 'all 0.15s ease'
                      }}
                      title="Check for software updates in real-time"
                    >
                      <RefreshCw size={12} className={isCheckingUpdates ? 'spin' : ''} />
                      {isCheckingUpdates ? 'Checking...' : 'Check Updates'}
                    </button>
                  </div>

                  <div style={{ maxHeight: '350px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {softwareUpdates.length === 0 ? (
                      <div style={{ padding: '16px 12px', textAlign: 'center', backgroundColor: isDarkMode ? '#1e293b' : '#f8fafc', borderRadius: '10px', border: `1px solid ${colors.border}` }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13px', fontWeight: 800, color: colors.success }}>
                           Software is Up to Date
                        </div>
                        <p style={{ color: colors.textMuted, fontSize: '12px', margin: '6px 0 0', lineHeight: 1.4 }}>
                          You are currently running the latest version of Fillop CBT Guru.
                        </p>
                      </div>
                    ) : (
                      softwareUpdates.map(upd => (
                        <div
                          key={upd.id}
                          onClick={() => handleCheckUpdatesRealtime()}
                          style={{
                            padding: '12px',
                            borderRadius: '10px',
                            backgroundColor: isDarkMode ? '#1e293b' : '#f8fafc',
                            border: `1px solid ${colors.border}`,
                            cursor: 'pointer',
                            transition: 'all 0.15s ease'
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                            <span style={{ fontSize: '13px', fontWeight: 800, color: colors.primary }}>
                              {upd.version}
                            </span>
                            <span style={{ fontSize: '10px', fontWeight: 700, backgroundColor: colors.primaryLight, color: colors.primary, padding: '2px 6px', borderRadius: '4px' }}>
                              {upd.firmware}
                            </span>
                          </div>
                          <div style={{ fontSize: '12px', color: colors.text, lineHeight: 1.4, marginBottom: '6px' }}>
                            {upd.improvements}
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11px', color: colors.textMuted }}>
                            <span>Size: {upd.size.includes('MB') ? upd.size : `${upd.size} MB`}</span>
                            <span style={{ color: colors.primary, fontWeight: 700 }}>
                              Download Update ↗
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div style={styles.card}>
                  <h3 style={{ fontSize: '14px', fontWeight: 700, textTransform: 'uppercase', color: colors.textMuted, marginBottom: '16px', letterSpacing: '0.5px' }}>Sync Log</h3>
                  <div style={{ maxHeight: '250px', overflowY: 'auto' }}>
                    {syncStatus.logs.length === 0 ? (
                      <p style={{ color: colors.textMuted, fontSize: '13px' }}>No synchronization entries.</p>
                    ) : (
                      syncStatus.logs.map((log) => (
                        <div style={styles.logItem} key={log.id}>
                          <div style={styles.logMeta}>
                            <span style={styles.logEvent}>{log.event_type}</span>
                            <span style={{ ...styles.logStatus, backgroundColor: log.status === 'SUCCESS' ? colors.successLight : colors.dangerLight }}>{log.status}</span>
                          </div>
                          <div style={styles.logText}>{log.message}</div>
                          <div style={styles.logTime}>
                            {log.timestamp ? new Date(log.timestamp).toLocaleString() : ''}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================= PROFILE SCREEN ================= */}
          {screen === 'PROFILE' && (
            <div style={{ maxWidth: '800px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '24px' }}>
              <div style={styles.card}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                  <div>
                    <h2 style={{ fontSize: '20px', fontWeight: 800, margin: 0 }}>Candidate Profile &amp; Saved Logins</h2>
                    <p style={{ color: colors.textSecondary, fontSize: '13px', margin: '4px 0 0' }}>Manage your active session and saved passcode profiles on this terminal.</p>
                  </div>
                  <button style={{ ...styles.btn, ...styles.btnSecondary }} onClick={() => setScreen('DASHBOARD')}>
                    ← Back to Dashboard
                  </button>
                </div>

                <div style={{ backgroundColor: colors.bg, padding: '20px', borderRadius: '12px', border: `1px solid ${colors.border}`, marginBottom: '24px' }}>
                  <div style={{ display: 'flex', gap: '20px', alignItems: 'center', marginBottom: '20px' }}>
                    <div style={{ position: 'relative', width: '90px', height: '90px', borderRadius: '50%', overflow: 'hidden', border: `3px solid ${colors.primary}`, backgroundColor: colors.surface, flexShrink: 0 }}>
                      <img
                        src={activation?.profile_picture || "https://th.bing.com/th/id/OIP.7O4_GREtLbxqPdJCTmfatQHaHa?r=0&o=7rm=3&rs=1&pid=ImgDetMain&o=7&rm=3"}
                        alt="Profile Avatar"
                        onError={(e) => {
                          (e.target as HTMLElement).setAttribute('src', "https://i.pravatar.cc/150?img=12");
                        }}
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    </div>
                    <div>
                      <h3 style={{ fontSize: '16px', fontWeight: 800, margin: '0 0 4px', color: colors.text }}>
                        {activation ? (activation.user_name || activation.email) : 'Candidate (Free Mode)'}
                      </h3>
                      <p style={{ fontSize: '12px', color: colors.textMuted, margin: '0 0 10px' }}>
                        Upload or change your profile picture to customize your candidate identity across exams and reports.
                      </p>
                      {activation && (
                        <div>
                          <input
                            type="file"
                            accept="image/*"
                            id="profilePicUpload"
                            style={{ display: 'none' }}
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              if (file.size > 5 * 1024 * 1024) {
                                alert("Image size exceeds 5MB limit.");
                                return;
                              }

                              try {
                                const formData = new FormData();
                                formData.append('file', file);
                                formData.append('upload_preset', 'futyApp');

                                const cRes = await fetch('https://api.cloudinary.com/v1_1/dguvkirdr/image/upload', {
                                  method: 'POST',
                                  body: formData
                                });
                                const cData = await cRes.json();
                                const uploadedUrl = cData.secure_url;

                                if (uploadedUrl && window.api && window.api.updateProfilePicture) {
                                  const res = await window.api.updateProfilePicture(uploadedUrl);
                                  if (res.success) {
                                    setActivation(prev => prev ? { ...prev, profile_picture: uploadedUrl } : null);
                                    alert("Profile picture updated and synced successfully!");
                                  }
                                }
                              } catch (err: any) {
                                alert("Failed to upload image: " + err.message);
                              }
                            }}
                          />
                          <label
                            htmlFor="profilePicUpload"
                            style={{ ...styles.btn, ...styles.btnPrimary, ...styles.btnSm, cursor: 'pointer' }}
                          >
                             Upload Profile Photo
                          </label>
                        </div>
                      )}
                    </div>
                  </div>

                  <h3 style={{ fontSize: '15px', fontWeight: 700, color: colors.primary, marginBottom: '12px' }}>Current Active Session</h3>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', fontSize: '14px', marginBottom: '16px' }}>
                    <div><strong>Account Email:</strong> {activation ? activation.email : 'Free Mode (Unactivated)'}</div>
                    <div><strong>Passcode:</strong> {activation ? activation.passcode : 'None'}</div>
                    <div><strong>Exam Category:</strong> {activation?.exam_category || 'N/A'}</div>
                    <div><strong>Passcode Expiry Date:</strong> {activation?.expiry_date ? new Date(activation.expiry_date).toLocaleString() : 'Lifetime / N/A'}</div>
                    <div><strong>Activation Date:</strong> {activation?.activated_at ? new Date(activation.activated_at).toLocaleString() : 'N/A'}</div>
                  </div>

                  {/* Registered Subjects Table */}
                  <div style={{ marginTop: '16px' }}>
                    <h4 style={{ fontSize: '13px', fontWeight: 700, color: colors.textSecondary, marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Registered Subjects by Exam Category</h4>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                      <thead>
                        <tr style={{ backgroundColor: colors.surface, borderBottom: `2px solid ${colors.border}`, textAlign: 'left' }}>
                          <th style={{ padding: '8px 12px', color: colors.primary }}>Category</th>
                          <th style={{ padding: '8px 12px', color: colors.primary }}>Allowed / Registered Subjects</th>
                        </tr>
                      </thead>
                      <tbody>
                        {activation ? (
                          (activation.exam_category || 'JAMB').split(',').map((cat) => {
                            const trimmedCat = cat.trim().toUpperCase();
                            const catSubjs = allCategoriesSubjectsMap[trimmedCat] || subjectsList.filter(s => s.exam_type === trimmedCat);
                            const allowedList = activation.allowed_subjects
                              ? activation.allowed_subjects.split(',').map(s => s.trim().toUpperCase())
                              : [];
                            const activeSubjs = allowedList.length > 0
                              ? catSubjs.filter(s => allowedList.includes(s.name.toUpperCase()) || allowedList.includes(s.id.toString()))
                              : catSubjs;
                            return (
                              <tr key={trimmedCat} style={{ borderBottom: `1px solid ${colors.border}` }}>
                                <td style={{ padding: '8px 12px', fontWeight: 700 }}>{trimmedCat}</td>
                                <td style={{ padding: '8px 12px' }}>
                                  {activeSubjs.length > 0
                                    ? activeSubjs.map(s => s.name).join(', ')
                                    : (activation.allowed_subjects || 'All Available Subjects')}
                                </td>
                              </tr>
                            );
                          })
                        ) : (
                          <tr>
                            <td style={{ padding: '8px 12px', fontWeight: 700 }}>Free Mode</td>
                            <td style={{ padding: '8px 12px' }}>Mathematics, English Language (Max 30 Questions/Session)</td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                <h3 style={{ fontSize: '16px', fontWeight: 800, marginBottom: '16px' }}>Saved Passcode Accounts</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {savedLoginsList.length === 0 ? (
                    <p style={{ color: colors.textMuted, fontSize: '13px' }}>No saved accounts stored on this device. Log in with a passcode to save it here.</p>
                  ) : (
                    savedLoginsList.map((item) => {
                      const isActive = activation?.passcode === item.passcode;
                      return (
                        <div key={item.passcode} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: isActive ? colors.primaryLight : colors.bg, padding: '16px', borderRadius: '12px', border: `1px solid ${isActive ? colors.primary : colors.border}` }}>
                          <div>
                            <div style={{ fontWeight: 800, fontSize: '15px', color: colors.text }}>
                              {item.email} {isActive && <span style={{ fontSize: '11px', color: colors.success, backgroundColor: colors.successLight, padding: '2px 8px', borderRadius: '10px', marginLeft: '8px' }}>ACTIVE</span>}
                            </div>
                            <div style={{ fontSize: '12px', fontFamily: 'monospace', color: colors.primary, marginTop: '4px' }}>
                              Passcode: {item.passcode}
                            </div>
                            <div style={{ fontSize: '11px', color: colors.textMuted, marginTop: '2px' }}>
                              Category: {item.exam_category || 'ALL'} • Expiry: {item.expiry_date ? new Date(item.expiry_date).toLocaleDateString() : 'Lifetime / N/A'} • Last used: {new Date(item.last_used_at).toLocaleDateString()}
                            </div>
                          </div>

                          <div style={{ display: 'flex', gap: '8px' }}>
                            {!isActive && (
                              <button style={{ ...styles.btn, ...styles.btnPrimary, ...styles.btnSm }} onClick={() => handleSwitchSavedAccount(item.passcode)}>
                                Switch to Account
                              </button>
                            )}
                            <button style={{ ...styles.btn, ...styles.btnDanger, ...styles.btnSm }} onClick={() => handleDeleteSavedAccount(item.passcode)}>
                              Remove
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

{/* ================= INSTRUCTIONS SCREEN ================= */}
{screen === 'INSTRUCTIONS' && (
<div style={{ display: 'flex', height: '100%', backgroundColor: colors.bg, overflow: 'hidden', fontFamily: 'Inter, system-ui, -apple-system, sans-serif' }}>

  {/* ---------- MAIN COLUMN ---------- */}
  <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>

    {/* Top bar: subjects / calculator / timer */}
    <div style={{
      minHeight: '58px', backgroundColor: colors.surface, display: 'flex', alignItems: 'center',
      justifyContent: 'space-between', padding: '8px 24px', flexShrink: 0,
      borderBottom: `1px solid ${colors.border}`, gap: '16px'
    }}>
      <div style={{ display: 'flex', gap: '6px', flexWrap: 'nowrap', overflowX: 'auto' }}>
        {examSubjects.map((sub) => (
          <div key={sub.id} style={{
            backgroundColor: colors.primary, color: '#fff', fontWeight: 700, fontSize: '11px',
            padding: '6px 12px', borderRadius: '20px', letterSpacing: '0.3px', whiteSpace: 'nowrap', flexShrink: 0
          }}>
            {sub.name.toUpperCase()}
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '20px', flexShrink: 0 }}>
        <div onClick={() => setIsCalcOpen(!isCalcOpen)} style={{ cursor: 'pointer', textAlign: 'center' }} title="Open calculator">
          <div style={{
            backgroundColor: colors.primary, width: '34px', height: '34px', borderRadius: '9px',
            display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto'
          }}>
            <Calculator size={17} color="white" />
          </div>
          <div style={{ color: colors.textSecondary, fontSize: '10px', fontWeight: 600, marginTop: '2px' }}>Calculator</div>
        </div>

        <div style={{
          display: 'flex', alignItems: 'center', gap: '8px', color: colors.primary,
          fontWeight: 800, fontSize: '16px', fontFamily: 'monospace',
          backgroundColor: colors.primaryLight, padding: '6px 14px', borderRadius: '10px'
        }}>
          <Clock size={16} />
          {timeLeft > 0 ? formatTimer(timeLeft) : 'Untimed'}
        </div>
      </div>
    </div>

    {/* Body */}
    <div style={{ flex: 1, display: 'flex', gap: '24px', padding: '20px 24px', overflow: 'hidden', minHeight: 0 }}>

      {/* Instructions panel */}
      <div style={{
        flex: 1, overflowY: 'auto', minWidth: 0,
        backgroundColor: colors.surface, borderRadius: '16px', border: `1px solid ${colors.border}`,
        padding: '26px 30px', boxShadow: '0 2px 8px rgba(0,0,0,0.04)'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', flexWrap: 'wrap', gap: '10px' }}>
          <h1 style={{ fontSize: '22px', fontWeight: 800, color: colors.text, margin: 0 }}>
            {isPracticeMode ? 'Study Session Instructions' : isQuizMode ? 'Daily Quiz Instructions' : 'Examination Instructions'}
          </h1>
          <span style={{
            fontSize: '11px', fontWeight: 800, letterSpacing: '0.6px', textTransform: 'uppercase',
            padding: '4px 14px', borderRadius: '20px',
            backgroundColor: isPracticeMode ? colors.successLight : isQuizMode ? colors.primaryLight : colors.warningLight,
            color: isPracticeMode ? colors.success : isQuizMode ? colors.primary : colors.warning
          }}>
            {isPracticeMode ? 'Study Mode' : isQuizMode ? 'Daily Quiz Mode' : 'Exam Mode'}
          </span>
        </div>
        <div style={{ height: '3px', width: '64px', backgroundColor: colors.primary, borderRadius: '2px', marginBottom: '18px' }} />

        <div style={{ fontSize: '14px', color: colors.text, lineHeight: '1.8' }}>
          {isPracticeMode ? (
            appInstructions.study_instructions ? (
              <div><MathRenderer text={appInstructions.study_instructions} /></div>
            ) : (
              <>
                <p style={{ margin: '0 0 12px' }}>Read the instructions below carefully before you begin study mode.</p>
                <p style={{ margin: '0 0 12px' }}>1. Study mode allows you to practice questions at your own pace without pressure.</p>
                <p style={{ margin: '0 0 12px' }}>2. Each question has four options (A, B, C, D). Click an option or press A, B, C, or D to select your choice.</p>
                <p style={{ margin: '0 0 12px' }}>3. Click &lsquo;STUDY THIS QUESTION&rsquo; to reveal the correct answer, detailed solution, and topic insights.</p>
                <p style={{ margin: '0 0 12px' }}>4. Use N to navigate to the next question and P to go back.</p>
                <p style={{ margin: 0 }}>Click Start Study when you are ready. Good luck!</p>
              </>
            )
          ) : (
            appInstructions.exam_instructions ? (
              <div><MathRenderer text={appInstructions.exam_instructions} /></div>
            ) : (
              <>
                <p style={{ margin: '0 0 12px' }}>Read the instructions below carefully before you begin.</p>
                <p style={{ margin: '0 0 12px' }}>1. The time limit is shown at the top of your screen. The timer starts when you click Start and cannot be paused.</p>
                <p style={{ margin: '0 0 12px' }}>2. Each question has four options (A, B, C, D). Click an option or press A, B, C, or D to select it. You can change your answer before you submit.</p>
                <p style={{ margin: '0 0 12px' }}>3. Use N to move to the next question and P to go back. Use the ↑ and ↓ keys to scroll.</p>
                <p style={{ margin: '0 0 12px' }}>4. Answer every question. Unanswered questions score zero.</p>
                <p style={{ margin: '0 0 12px' }}>5. When you finish, press S to submit, then Y to confirm. The quiz also submits automatically when time runs out.</p>
                <p style={{ margin: 0 }}>Click Start when you are ready. Good luck!</p>
              </>
            )
          )}
        </div>
      </div>

      {/* Keyboard usage panel */}
      <div style={{ width: '280px', flexShrink: 0, display: 'flex', flexDirection: 'column', gap: '16px', minHeight: 0 }}>
        <div style={{
          backgroundColor: colors.surface, borderRadius: '16px', border: `1px solid ${colors.border}`,
          padding: '18px 20px', boxShadow: '0 2px 8px rgba(0,0,0,0.04)'
        }}>
          <div style={{ fontSize: '13px', fontWeight: 800, color: colors.text, marginBottom: '14px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            ⌨ Keyboard Usage
          </div>
          {[
            ['A', 'Select option A'], ['B', 'Select option B'], ['C', 'Select option C'], ['D', 'Select option D'],
            ['N', 'Next / Forward'], ['P', 'Previous / Back'], ['↑', 'Move up'], ['↓', 'Move down'],
            ['S', isPracticeMode ? 'Complete Study' : 'Submit / End Exam'], ['Y', isPracticeMode ? 'Confirm / End Study' : 'Confirm / End Exam'],
          ].map(([key, label], i) => (
            <div key={key} style={{
              display: 'flex', alignItems: 'center', gap: '12px', padding: '7px 0',
              borderTop: i === 0 ? 'none' : `1px solid ${colors.border}`
            }}>
              <div style={{
                minWidth: '28px', height: '24px', padding: '0 6px', display: 'flex', alignItems: 'center', justifyContent: 'center',
                backgroundColor: key === 'S' ? colors.danger : colors.text, color: 'white',
                fontSize: '11px', fontWeight: 800, borderRadius: '6px', flexShrink: 0
              }}>
                {key}
              </div>
              <div style={{ fontSize: '12.5px', color: colors.textSecondary, fontWeight: 600 }}>{label}</div>
            </div>
          ))}
        </div>

        {/* Action buttons */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <button
            onClick={() => { setScreen('EXAM'); startTimer(timeLeft); }}
            style={{
              backgroundColor: colors.primary, color: 'white', padding: '14px', fontSize: '15px',
              fontWeight: 800, border: 'none', borderRadius: '12px', cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(29, 48, 144, 0.35)', letterSpacing: '0.3px'
            }}
          >
            {isPracticeMode ? 'START STUDY' : isQuizMode ? 'START QUIZ' : 'START EXAM'} →
          </button>
          <button
            onClick={() => {
              if (window.api && window.api.setExamActive) {
                window.api.setExamActive(false);
              }
              setScreen('DASHBOARD');
            }}
            style={{
              backgroundColor: 'transparent', color: colors.danger, padding: '12px', fontSize: '14px',
              fontWeight: 700, border: `2px solid ${colors.danger}`, borderRadius: '12px', cursor: 'pointer'
            }}
          >
            CANCEL
          </button>
        </div>
      </div>
    </div>
  </div>

  {/* ---------- RIGHT SIDEBAR: candidate ID ---------- */}
  <div style={{
    width: '250px', flexShrink: 0,
    background: `linear-gradient(180deg, ${colors.primary} 0%, ${colors.primaryDark} 100%)`,
    display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '28px 20px',
    boxShadow: '-2px 0 10px rgba(0,0,0,0.1)'
  }}>
    <div style={{ backgroundColor: 'white', padding: '8px', width: '132px', height: '132px', borderRadius: '12px', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.15)' }}>
      <img
        src={`https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(
          activation?.email
            ? `${activation.email}|${activation.passcode}`
            : 'Candidate-Free'
        )}`}
        alt="QR code"
        style={{ width: '100%', height: '100%', objectFit: 'contain' }}
      />
    </div>

    <div style={{ color: 'white', fontSize: '12px', fontWeight: 800, marginTop: '16px', marginBottom: '14px', letterSpacing: '0.8px', textTransform: 'uppercase' }}>
      Candidate Details
    </div>

    <div style={{ backgroundColor: 'white', width: '120px', height: '130px', overflow: 'hidden', borderRadius: '12px', border: '3px solid white', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.15)' }}>
      <img
        src={activation?.profile_picture || "https://th.bing.com/th/id/OIP.7O4_GREtLbxqPdJCTmfatQHaHa?r=0&o=7rm=3&rs=1&pid=ImgDetMain&o=7&rm=3"}
        alt="Candidate Profile"
        onError={(e) => {
          (e.target as HTMLElement).setAttribute('src', "https://i.pravatar.cc/150?img=12");
        }}
        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
      />
    </div>

    <div style={{ color: '#ffffff', fontSize: '16px', fontWeight: 800, marginTop: '14px', textAlign: 'center', lineHeight: '1.3', wordBreak: 'break-word', padding: '0 8px' }}>
      {activation ? (activation.user_name || activation.email.split('@')[0]) : 'Candidate (Free)'}
      {activation?.email && (
        <div style={{ fontSize: '11px', fontWeight: 500, color: '#c7d2fe', marginTop: '3px' }}>
          {activation.email}
        </div>
      )}
    </div>

    <div style={{ marginTop: '16px', textAlign: 'center', backgroundColor: 'rgba(255,255,255,0.14)', padding: '10px 16px', borderRadius: '10px', width: '85%' }}>
      <div style={{ color: '#c7d2fe', fontSize: '10px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Passcode</div>
      <div style={{ color: '#ffffff', fontSize: '18px', fontWeight: 800, fontFamily: 'monospace', letterSpacing: '1px', marginTop: '3px' }}>
        {activation ? activation.passcode : 'FREE-MODE'}
      </div>
    </div>

    <div style={{ flex: 1, minHeight: '16px' }} />
    <div style={{ color: 'white', fontWeight: 800, fontSize: '14px' }}>FILLOP TECH</div>
    <div style={{ color: '#c7d2fe', fontSize: '10px' }}>...simplifying your tech world</div>
  </div>
</div>
)}

    {/* ================= EXAM SCREEN ================= */}
{screen === 'EXAM' && examQuestions.length > 0 && (() => {
  const curQ = examQuestions[currentIdx];
  const curSubId = curQ?.subject_id;
  const curSubName = curQ?.subject_name || examSubjects.find(s => s.id === curSubId)?.name;

  // Filter questions that belong ONLY to the active subject tab
  const activeSubjectQuestions = examQuestions.filter(q => curSubId ? q.subject_id === curSubId : true);
  const activeSubIndex = activeSubjectQuestions.findIndex(q => q.id === curQ?.id);
  const activeSubAttemptedCount = activeSubjectQuestions.filter(q => !!answers[q.id]).length;

  if (isQuizMode) {
    const answeredCount = Object.keys(answers).length;
    const remainingCount = examQuestions.length - answeredCount;
    const topicName = (curQ as any)?.topic_name || (curQ as any)?.topic_description || 'General Subject Topic';

    return (
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%', backgroundColor: colors.bg, overflow: 'hidden', fontFamily: 'Inter, system-ui, -apple-system, sans-serif' }}>

        {/* Header: title + answered counter + timer */}
        <div style={{
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          padding: '12px 24px', backgroundColor: colors.surface,
          borderBottom: `1px solid ${colors.border}`, flexShrink: 0
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{
              width: '38px', height: '38px', borderRadius: '10px', backgroundColor: colors.primaryLight,
              display: 'flex', alignItems: 'center', justifyContent: 'center', color: colors.primary
            }}>
             
            </div>
            <div>
              <div style={{ fontSize: '17px', fontWeight: 800, color: colors.text, lineHeight: 1.1 }}>Daily Quiz</div>
              <div style={{ fontSize: '11px', color: colors.textMuted, fontWeight: 600 }}>{curSubName || ''}{curSubName ? ' • ' : ''}{topicName}</div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{ fontSize: '12px', fontWeight: 700, color: colors.textSecondary, textAlign: 'right' }}>
              <span style={{ color: colors.success }}>{answeredCount} answered</span>
              <span style={{ margin: '0 6px', color: colors.textMuted }}>•</span>
              <span>{remainingCount} remaining</span>
            </div>
            <div style={{
              backgroundColor: colors.primaryDark, color: '#fff', borderRadius: '10px',
              padding: '6px 16px', textAlign: 'center', minWidth: '110px'
            }}>
              <div style={{ fontSize: '9px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px', opacity: 0.75 }}>Time Left</div>
              <div style={{ fontSize: '18px', fontWeight: 800, fontFamily: 'monospace', lineHeight: 1.15 }}>{formatTimer(timeLeft)}</div>
            </div>
          </div>
        </div>

        {/* Progress bar */}
        <div style={{ height: '5px', backgroundColor: colors.border, flexShrink: 0 }}>
          <div style={{
            width: `${((currentIdx + 1) / examQuestions.length) * 100}%`,
            height: '100%', backgroundColor: colors.primary, transition: 'width 0.25s ease'
          }} />
        </div>

        {/* Question card - fits one screen */}
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '14px 24px', minHeight: 0 }}>
          <div style={{
            width: '100%', maxWidth: '780px', height: '100%', maxHeight: '100%',
            backgroundColor: colors.surface, borderRadius: '14px', border: `1px solid ${colors.border}`,
            boxShadow: '0 2px 8px rgba(0,0,0,0.05)', padding: '20px 28px',
            display: 'flex', flexDirection: 'column', overflow: 'hidden'
          }}>
            {/* Subject / topic badge */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px', flexWrap: 'wrap', flexShrink: 0 }}>
              <span style={{ fontSize: '11px', fontWeight: 800, color: colors.primary, backgroundColor: colors.primaryLight, padding: '3px 10px', borderRadius: '20px', textTransform: 'uppercase' }}>
                {curSubName || 'Subject'}
              </span>
              <span style={{ fontSize: '11px', fontWeight: 600, color: colors.textSecondary, backgroundColor: colors.bg, padding: '3px 10px', borderRadius: '20px', border: `1px solid ${colors.border}` }}>
                {topicName}
              </span>
            </div>

            {/* Question text - scrolls internally if long */}
            <div style={{ flexShrink: 1, overflowY: 'auto', marginBottom: '12px', minHeight: 0 }}>
              <QuestionImage key={`quiz-img-${curQ.id}`} imageUrl={curQ.image_url} isDarkMode={isDarkMode} />
              <div style={{ fontSize: '16px', fontWeight: 600, color: colors.text, lineHeight: 1.45 }}>
                <MathRenderer text={formatQuestionWithFormula(curQ.question_text, curQ.formula)} />
              </div>
            </div>

            {/* Options - full-width clickable radio rows */}
            <div style={{ flexShrink: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {[
                { key: 'A', text: curQ.option_a },
                { key: 'B', text: curQ.option_b },
                { key: 'C', text: curQ.option_c },
                { key: 'D', text: curQ.option_d },
              ].map((opt) => {
                const isSelected = answers[curQ.id] === opt.key;
                return (
                  <div
                    key={opt.key}
                    role="button"
                    onClick={() => selectAnswer(opt.key as any)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '14px',
                      padding: '10px 16px', borderRadius: '10px',
                      border: isSelected ? `2px solid ${colors.primary}` : `1px solid ${colors.border}`,
                      backgroundColor: isSelected ? colors.primaryLight : colors.surface,
                      cursor: 'pointer', userSelect: 'none', transition: 'all 0.15s ease'
                    }}
                  >
                    {/* Radio */}
                    <span style={{
                      width: '20px', height: '20px', borderRadius: '50%', flexShrink: 0,
                      border: `2px solid ${isSelected ? colors.primary : colors.textMuted}`,
                      backgroundColor: isSelected ? colors.primary : 'transparent',
                      display: 'inline-flex', alignItems: 'center', justifyContent: 'center'
                    }}>
                      {isSelected && <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#fff' }} />}
                    </span>
                    {/* Label */}
                    <span style={{
                      width: '26px', height: '26px', borderRadius: '8px', flexShrink: 0,
                      backgroundColor: isSelected ? colors.primary : colors.bg,
                      color: isSelected ? '#fff' : colors.primary,
                      fontSize: '13px', fontWeight: 800,
                      display: 'inline-flex', alignItems: 'center', justifyContent: 'center'
                    }}>
                      {opt.key}
                    </span>
                    <span style={{ fontSize: '14px', fontWeight: isSelected ? 600 : 500, color: colors.text, lineHeight: 1.4 }}>
                      <MathRenderer text={opt.text} inline={true} />
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Bottom bar: navigation + question count */}
        <div style={{
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          padding: '10px 24px', backgroundColor: colors.surface,
          borderTop: `1px solid ${colors.border}`, flexShrink: 0, gap: '12px'
        }}>
          <button
            disabled={currentIdx === 0}
            onClick={() => setCurrentIdx(prev => prev - 1)}
            style={{
              padding: '9px 18px', borderRadius: '8px', border: `1px solid ${colors.border}`,
              backgroundColor: colors.surface, color: currentIdx === 0 ? colors.textMuted : colors.text,
              fontSize: '13px', fontWeight: 700, cursor: currentIdx === 0 ? 'not-allowed' : 'pointer',
              opacity: currentIdx === 0 ? 0.5 : 1, flexShrink: 0
            }}
          >
            ← Previous
          </button>

          {/* Question count at the bottom */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <div style={{ display: 'flex', gap: '5px', overflowX: 'auto', maxWidth: '340px' }}>
              {examQuestions.map((q, idx) => {
                const isCur = idx === currentIdx;
                const isAns = !!answers[q.id];
                return (
                  <button
                    key={q.id}
                    onClick={() => setCurrentIdx(idx)}
                    title={`Question ${idx + 1}`}
                    style={{
                      minWidth: '26px', height: '26px', borderRadius: '7px', flexShrink: 0,
                      border: isCur ? `2px solid ${colors.primary}` : `1px solid ${colors.border}`,
                      backgroundColor: isCur ? colors.primary : isAns ? colors.successLight : colors.bg,
                      color: isCur ? '#fff' : isAns ? colors.success : colors.textSecondary,
                      fontSize: '11px', fontWeight: 800, cursor: 'pointer',
                      display: 'flex', alignItems: 'center', justifyContent: 'center'
                    }}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
            <span style={{ fontSize: '13px', fontWeight: 800, color: colors.text, whiteSpace: 'nowrap' }}>
              Question {currentIdx + 1} of {examQuestions.length}
            </span>
          </div>

          {currentIdx < examQuestions.length - 1 ? (
            <button
              onClick={() => setCurrentIdx(prev => prev + 1)}
              style={{
                padding: '9px 22px', borderRadius: '8px', border: 'none',
                backgroundColor: colors.primary, color: '#fff',
                fontSize: '13px', fontWeight: 700, cursor: 'pointer', flexShrink: 0
              }}
            >
              Next →
            </button>
          ) : (
            <button
              onClick={manualSubmitExam}
              style={{
                padding: '9px 22px', borderRadius: '8px', border: 'none',
                backgroundColor: colors.success, color: '#fff',
                fontSize: '13px', fontWeight: 700, cursor: 'pointer', flexShrink: 0
              }}
            >
              Complete Quiz ✓
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', height: '100%', backgroundColor: '#d7ecf7',  overflow: 'hidden', fontFamily: 'Georgia, "Times New Roman", serif' }}>

      {/* ---------- MAIN COLUMN ---------- */}
      <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>

        {/* Top bar: subjects / calculator / timer / submit */}
        <div style={{ minHeight: '54px', backgroundColor: '#c3e2ed', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '4px 20px', flexShrink: 0 }}>
          <div style={{ display: 'flex', gap: '4px', flexWrap: 'nowrap', overflowX: 'auto' }}>
            {examSubjects.map((sub) => {
              const isActive = sub.id === curSubId;
              return (
                <button
                  key={sub.id}
                  onClick={() => {
                    const targetIdx = examQuestions.findIndex(q => q.subject_id === sub.id);
                    if (targetIdx !== -1) setCurrentIdx(targetIdx);
                  }}
                  style={{
                    backgroundColor: isActive ? '#1e4620' : '#2f6fb0',
                    color: 'white',
                    fontWeight: 700,
                    fontSize: '13px',
                    padding: '8px 14px',
                    borderRadius: '4px',
                    letterSpacing: '0.3px',
                    fontFamily: 'Arial, sans-serif',
                    whiteSpace: 'nowrap',
                    border: 'none',
                    cursor: 'pointer',
                  }}
                >
                  {sub.name.toUpperCase()}
                </button>
              );
            })}
          </div>

          <div onClick={() => setIsCalcOpen(!isCalcOpen)} style={{ cursor: 'pointer', textAlign: 'center' }} title="Open interactive scientific calculator">
            <div style={{ backgroundColor: '#2f6fb0', width: '36px', height: '36px', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto' }}>
              <Calculator size={18} color="white" />
            </div>
            <div style={{ color: '#1e3a5f', fontSize: '11px', fontFamily: 'Arial, sans-serif', marginTop: '4px' }}>Calculator</div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#1e3a5f', fontWeight: 700, fontSize: '17px', fontFamily: 'Arial, sans-serif' }}>
            <Clock size={18} />
            {formatTimer(timeLeft)}
          </div>

          <button
            onClick={manualSubmitExam}
            style={{ background: 'none', border: 'none', color: '#b3261e', fontSize: '17px', fontWeight: 700, fontFamily: 'Georgia, serif', textDecoration: 'underline', cursor: 'pointer' }}
          >
            Submit
          </button>
        </div>

        {/* Subject / question label + MODE badge */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', padding: '12px 20px 0' }}>
          <div>
            <div style={{ fontSize: '20px', fontWeight: 700, color: '#1e6b3c', fontFamily: 'Arial, sans-serif' }}>
              {curSubName ? curSubName.toUpperCase() : ''}
            </div>
            <div style={{ fontSize: '14px', color: '#374151', marginTop: '6px', lineHeight: 1.2 }}>
              Question {activeSubIndex !== -1 ? activeSubIndex + 1 : currentIdx + 1}
            </div>
          </div>
          <div style={{ backgroundColor: '#e8623f', color: 'white', fontWeight: 700, fontSize: '12px', padding: '6px 14px', borderRadius: '4px', letterSpacing: '0.5px', fontFamily: 'Arial, sans-serif' }}>
            {isPracticeMode ? 'STUDY MODE' : isQuizMode ? 'DAILY QUIZ MODE' : 'EXAM MODE'}
          </div>
        </div>

        {/* Question + options */}
       <div id="examQuestionContentPanel" style={{ flex: 1, overflowY: 'auto', padding: '0 20px 8px' }}> <style>{`
                  #examQuestionContentPanel img {
                    position: static !important;
                    float: none !important;
                    display: block;
                    max-width: 220px;
                    max-height: 160px;
                    width: auto;
                    height: auto;
                    object-fit: contain;
                    margin: 6px 0;
                  }
                `}</style>  <QuestionImage key={`curq-img-${curQ.id}`} imageUrl={curQ.image_url} isDarkMode={isDarkMode} />

         <div style={{ fontSize: '16px', lineHeight: 1.3, color: isDarkMode ? colors.text : '#1a1a1a', marginTop: '2px', marginBottom: '12px' }}>    <MathRenderer text={formatQuestionWithFormula(curQ.question_text, curQ.formula)} />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
            {[
              { key: 'A', text: curQ.option_a },
              { key: 'B', text: curQ.option_b },
              { key: 'C', text: curQ.option_c },
              { key: 'D', text: curQ.option_d },
            ].map((opt) => {
              const isSelected = answers[curQ.id] === opt.key;
              const isLockedInStudy = isPracticeMode && (revealExplanation || !!revealedQuestions[curQ.id]);
              const handleOptionClick = (e: React.MouseEvent) => {
                e.stopPropagation();
                if (isLockedInStudy) return;
                selectAnswer(opt.key as any);
              };
              return (
                <div
                  key={opt.key}
                  style={{
                    display: 'flex', alignItems: 'center', gap: '10px', padding: '3px 0',
                    fontSize: '14px', lineHeight: 1.3, color: '#1a1a1a',
                    opacity: isLockedInStudy && !isSelected ? 0.6 : 1
                  }}
                >
                  <span
                    onClick={handleOptionClick}
                    style={{ fontWeight: 700, cursor: isLockedInStudy ? 'not-allowed' : 'pointer', userSelect: 'none' }}
                  >
                    ({opt.key})
                  </span>
                  <span
                    onClick={handleOptionClick}
                    style={{
                      width: '16px', height: '16px', borderRadius: '50%',
                      border: `2px solid ${isSelected ? '#1e4620' : '#4b5563'}`,
                      backgroundColor: isSelected ? '#1e4620' : 'transparent',
                      display: 'inline-block', flexShrink: 0,
                      cursor: isLockedInStudy ? 'not-allowed' : 'pointer'
                    }}
                  />
                  <span
                    onClick={handleOptionClick}
                    style={{ cursor: isLockedInStudy ? 'not-allowed' : 'pointer' }}
                  >
                    <MathRenderer text={opt.text} inline={true} />
                  </span>
                </div>
              );
            })}
          </div>

          {/* Practice Mode: Toggle View Answer / Explanation */}
          {isPracticeMode && (
            <div style={{ marginTop: '24px', borderTop: '1px dashed rgba(0,0,0,0.15)', paddingTop: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <button
                  disabled={!answers[curQ?.id]}
                  onClick={() => {
                    if (!revealExplanation && curQ?.id) {
                      setRevealedQuestions(prev => ({ ...prev, [curQ.id]: true }));
                    }
                    setRevealExplanation(!revealExplanation);
                  }}
                  style={{
                    fontFamily: 'Arial, sans-serif', fontWeight: 700, fontSize: '13px',
                    padding: '10px 16px', borderRadius: '6px', border: 'none',
                    backgroundColor: revealExplanation ? '#fde8d3' : '#dbeafe',
                    color: revealExplanation ? '#b45309' : '#1d4ed8',
                    opacity: answers[curQ?.id] ? 1 : 0.5,
                    cursor: answers[curQ?.id] ? 'pointer' : 'not-allowed',
                  }}
                >
                  {revealExplanation ? 'Hide Study Notes' : 'STUDY THIS QUESTION'}
                </button>

                {!answers[curQ?.id] && (
                  <span style={{ fontSize: '12px', color: '#6b7280', fontFamily: 'Arial, sans-serif' }}>
                    (Select an option first to study this question)
                  </span>
                )}
              </div>

              {revealExplanation && answers[curQ?.id] && (
                <div style={{ marginTop: '14px', padding: '16px', backgroundColor: 'white', borderRadius: '10px', fontFamily: 'Arial, sans-serif', fontSize: '13px' }}>
                  <div style={{ display: 'flex', gap: '16px', marginBottom: '10px', alignItems: 'center' }}>
                    <span style={{ fontWeight: 800, color: '#1e6b3c' }}>
                      Correct Answer: Option {curQ.correct_answer}
                    </span>
                    <span style={{ fontSize: '12px', padding: '2px 8px', borderRadius: '12px', backgroundColor: '#f3f4f6', border: '1px solid #e5e7eb', textTransform: 'uppercase', fontWeight: 700, color: '#4b5563' }}>
                      Difficulty: {curQ.difficulty || 'medium'}
                    </span>
                  </div>

                  {curQ.correct_explanation && (
                    <div style={{ marginBottom: '8px' }}>
                      <strong>EXPLANATION:</strong> <MathRenderer text={curQ.correct_explanation} />
                    </div>
                  )}

                  {curQ.wrong_explanations && (
                    <div style={{ marginBottom: '8px', color: '#991b1b' }}>
                      <strong>WHY THESE OPTIONS ARE WRONG:</strong> <MathRenderer text={curQ.wrong_explanations} />
                    </div>
                  )}

                  {curQ.topic_explanation && (
                    <div style={{ color: '#4b5563' }}>
                      <strong>Topic Insight:</strong> <MathRenderer text={curQ.topic_explanation} />
                    </div>
                  )}

                  {curQ.external_link && (
                    <div style={{ marginTop: '10px', fontSize: '13px', color: '#2563eb', fontWeight: 600 }}>
                      <strong>Reference / External Link:</strong>{' '}
                      <a
                        href={curQ.external_link}
                        target="_blank"
                        rel="noreferrer"
                        style={{ color: '#2563eb', textDecoration: 'underline' }}
                        onClick={(e) => {
                          if (window.api && window.api.openExternal) {
                            e.preventDefault();
                            window.api.openExternal(curQ.external_link!);
                          }
                        }}
                      >
                        {curQ.external_link} ↗
                      </a>
                    </div>
                  )}

                  <div style={{ marginTop: '14px', paddingTop: '10px', borderTop: '1px solid #e5e7eb', display: 'flex', justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      onClick={() => setViewTopicModalData({
                        name: (curQ as any).topic_name || 'Topic Details',
                        description: (curQ as any).topic_description,
                        content: (curQ as any).topic_content
                      })}
                      style={{
                        padding: '6px 14px',
                        backgroundColor: '#1d3090',
                        color: '#ffffff',
                        border: 'none',
                        borderRadius: '6px',
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px'
                      }}
                    >
                      View Topic
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* PREVIOUS / NEXT */}
        <div style={{ display: 'flex', gap: '12px', padding: '6px 20px', flexShrink: 0 }}>
          <button
            disabled={currentIdx === 0}
            onClick={() => setCurrentIdx(prev => prev - 1)}
            style={{
              backgroundColor: '#2f6fb0', color: 'white', padding: '12px 28px', fontSize: '14px', fontWeight: 700,
              border: 'none', borderRadius: '6px', cursor: currentIdx === 0 ? 'not-allowed' : 'pointer',
              opacity: currentIdx === 0 ? 0.5 : 1, fontFamily: 'Arial, sans-serif', letterSpacing: '0.3px',
            }}
          >
            PREVIOUS
          </button>
          {currentIdx < examQuestions.length - 1 ? (
            <button
              onClick={() => setCurrentIdx(prev => prev + 1)}
              style={{ backgroundColor: '#2f6fb0', color: 'white', padding: '12px 28px', fontSize: '14px', fontWeight: 700, border: 'none', borderRadius: '6px', cursor: 'pointer', fontFamily: 'Arial, sans-serif', letterSpacing: '0.3px' }}
            >
              NEXT
            </button>
          ) : (
            <button
              onClick={manualSubmitExam}
              style={{ backgroundColor: '#d8362b', color: 'white', padding: '12px 28px', fontSize: '14px', fontWeight: 700, border: 'none', borderRadius: '6px', cursor: 'pointer', fontFamily: 'Arial, sans-serif', letterSpacing: '0.3px' }}
            >
              {isPracticeMode ? 'COMPLETE STUDY' : isQuizMode ? 'COMPLETE QUIZ' : 'COMPLETE EXAM'}
            </button>
          )}
        </div>

        {/* Question palette - Filtered to Active Subject ONLY */}
        <div style={{ padding: '8px 20px 4px', flexShrink: 0 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
            {activeSubjectQuestions.map((q, subIdx) => {
              const globalIdx = examQuestions.findIndex(gq => gq.id === q.id);
              const isCurrent = globalIdx === currentIdx;
              const isAnswered = !!answers[q.id];
              const bg = isCurrent ? '#2563eb' : isAnswered ? '#16a34a' : '#dc2626';
              return (
                <button
                  key={q.id}
                  onClick={() => setCurrentIdx(globalIdx)}
                  style={{
                    width: '30px', height: '26px', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    backgroundColor: bg, color: 'white', fontSize: '12px', fontWeight: 700, borderRadius: '3px',
                    border: 'none', cursor: 'pointer', fontFamily: 'Arial, sans-serif',
                  }}
                >
                  {subIdx + 1}
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer: info + active question details */}
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', padding: '6px 20px', flexShrink: 0, marginTop: 'auto' }}>
          <button
            type="button"
            title="View detailed question syllabus metadata, subject attempt stats, and topic info"
            onClick={() => {
              const topicDesc = (curQ as any)?.topic_description ? `\n\nTopic Description:\n${(curQ as any).topic_description}` : '';
              const infoText = `Active Question Information:\n\n` +
                `Subject: ${curSubName ? curSubName.toUpperCase() : 'N/A'}\n` +
                `Question Number: Question ${activeSubIndex !== -1 ? activeSubIndex + 1 : currentIdx + 1} of ${activeSubjectQuestions.length}\n` +
                `Subject Attempted: ${activeSubAttemptedCount} of ${activeSubjectQuestions.length}\n` +
                `Overall Session: Question ${currentIdx + 1} of ${examQuestions.length}\n` +
                `Topic: ${(curQ as any)?.topic_name || 'General Syllabus'}` +
                topicDesc +
                `\n\nExam Source: ${(curQ as any)?.year || '2025'} ${(curQ as any)?.exam_type || examType}`;

              setInfoModalData({
                text: infoText,
                link: curQ.external_link || undefined
              });
            }}
            style={{
              border: '1px solid #1e3a8a',
              backgroundColor: '#1e3a8a',
              color: '#ffffff',
              borderRadius: '4px',
              padding: '4px 12px',
              fontSize: '11px',
              fontWeight: 800,
              fontFamily: 'Arial, sans-serif',
              cursor: 'pointer',
              boxShadow: '0 1px 3px rgba(0,0,0,0.1)'
            }}
          >
            INFO
          </button>
          <div style={{ fontSize: '13px', color: '#1f2937', lineHeight: 1.5 }}>
            <div>
              Question {activeSubIndex !== -1 ? activeSubIndex + 1 : currentIdx + 1} of {activeSubjectQuestions.length} (Attempted {activeSubAttemptedCount} of {activeSubjectQuestions.length})
            </div>
            <div>
              {curSubName ? `${curSubName.toUpperCase()}` : ''}
              {(curQ as any)?.topic_name ? ` • ${(curQ as any).topic_name}` : ''}
              {` • Extract of ${(curQ as any)?.year || '2025'} ${(curQ as any)?.exam_type || examType} past questions`}
            </div>
          </div>
        </div>
      </div>

      {/* ---------- RIGHT SIDEBAR: candidate ID ---------- */}
      <div style={{ width: '250px', flexShrink: 0, backgroundColor: '#2f6fb0', display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '32px 20px', boxShadow: '-2px 0 10px rgba(0,0,0,0.1)' }}>
        <div style={{ backgroundColor: 'white', padding: '8px', width: '140px', height: '140px', borderRadius: '12px', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)' }}>
          <img
            src={`https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(
              activation?.email
                ? `${activation.email}|${activation.passcode}`
                : 'Candidate-Free'
            )}`}
            alt="QR code"
            style={{ width: '100%', height: '100%', objectFit: 'contain' }}
          />
        </div>

        <div style={{ color: 'white', fontSize: '14px', fontWeight: 700, marginTop: '18px', marginBottom: '16px', letterSpacing: '0.8px', textTransform: 'uppercase', fontFamily: 'Arial, sans-serif' }}>
          Your Details...
        </div>

        <div style={{ backgroundColor: 'white', width: '130px', height: '140px', overflow: 'hidden', borderRadius: '12px', border: '3px solid white', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)' }}>
          <img
            src={activation?.profile_picture || "https://th.bing.com/th/id/OIP.7O4_GREtLbxqPdJCTmfatQHaHa?r=0&o=7rm=3&rs=1&pid=ImgDetMain&o=7&rm=3"}
            alt="Candidate Profile"
            onError={(e) => {
              (e.target as HTMLElement).setAttribute('src', "https://i.pravatar.cc/150?img=12");
            }}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        </div>

        <div style={{ color: '#ffffff', fontSize: '17px', fontWeight: 800, marginTop: '16px', textAlign: 'center', lineHeight: '1.3', wordBreak: 'break-word', padding: '0 8px' }}>
          {activation ? (activation.user_name || activation.email.split('@')[0]) : 'Candidate (Free)'}
          {activation?.email && (
            <div style={{ fontSize: '11.5px', fontWeight: 500, color: '#e0f2fe', marginTop: '3px' }}>
              {activation.email}
            </div>
          )}
        </div>

        <div style={{ marginTop: '18px', textAlign: 'center', backgroundColor: 'rgba(255,255,255,0.15)', padding: '12px 16px', borderRadius: '10px', width: '85%' }}>
          <div style={{ color: '#e0f2fe', fontSize: '10.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Passcode</div>
          <div style={{ color: '#ffffff', fontSize: '19px', fontWeight: 800, fontFamily: 'monospace', letterSpacing: '1px', marginTop: '4px' }}>
            {activation ? activation.passcode : 'FREE-MODE'}
          </div>
        </div>

        <div style={{ flex: 1, minHeight: '20px' }} />
        <div style={{ color: 'white', fontWeight: 800, fontSize: '15px', fontFamily: 'Arial, sans-serif' }}>FILLOP TECH</div>
        <div style={{ color: '#cfe0f0', fontSize: '10px', fontFamily: 'Arial, sans-serif' }}>...simplifying your tech world</div>
      </div>
    </div>
  );
})()}

          {/* ================= RESULT SCREEN ================= */}
          {screen === 'RESULT' && (
            <div style={{ maxWidth: '560px', margin: '40px auto' }}>
              <div style={styles.card}>
                <div style={{ textAlign: 'center', marginBottom: '32px' }}>
                  <h1 style={{ fontSize: '26px', fontWeight: 800, color: colors.success }}>
                    {isPracticeMode ? 'Study Session Completed' : isQuizMode ? 'Daily Quiz Completed' : 'Exam Completed'}
                  </h1>
                </div>

                {(() => {
                  const displayPct = activeResult && typeof activeResult.percentage === 'number'
                    ? activeResult.percentage.toFixed(1)
                    : activeResult && activeResult.percentage != null
                    ? (Number(activeResult.percentage) || 0).toFixed(1)
                    : '0.0';
                  return (
                    <div style={{ ...styles.resultCircle, borderColor: colors.success }}>
                      <span style={{ fontSize: '36px', fontWeight: 800 }}>{displayPct}%</span>
                      <span style={{ fontSize: '12px', color: colors.textMuted }}>Score</span>
                    </div>
                  );
                })()}

                <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', marginTop: '32px' }}>
                  <button style={{ ...styles.btn, ...styles.btnSuccess }} onClick={() => setScreen('REVIEW')}>
                    View Correct Answers &amp; Review
                  </button>
                  <button style={{ ...styles.btn, ...styles.btnSecondary }} onClick={() => setScreen('DASHBOARD')}>
                    Back to Dashboard
                  </button>
                </div>

                {/* Result Share Options */}
                <div style={{ marginTop: '24px', borderTop: `1px solid ${colors.border}`, paddingTop: '16px', textAlign: 'center' }}>
                  <div style={{ fontSize: '13px', fontWeight: 700, color: colors.textSecondary, marginBottom: '12px' }}>
                    Share Competition / Test Result
                  </div>
                  <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
                    <button
                      style={{ ...styles.btn, backgroundColor: '#25D366', color: 'white' }}
                      onClick={() => {
                        const scoreStr = activeResult ? `${activeResult.score}/${activeResult.total_questions}` : '0/0';
                        const pctStr = activeResult && activeResult.percentage != null ? Number(activeResult.percentage).toFixed(1) : '0.0';
                        const examTypeStr = activeResult?.exam_type || 'Quiz';
                        const resId = activeResult?.id || '';
                        const shareUrl = `https://cbt.filloptech.com/results.php?result=${resId}`;
                        const text = `I scored ${scoreStr} (${pctStr}%) in my ${examTypeStr} test on Fillop CBT Guru! View full result online: ${shareUrl}`;
                        window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
                      }}
                    >
                      <Share2 size={14} /> WhatsApp
                    </button>
                    <button
                      style={{ ...styles.btn, ...styles.btnSecondary }}
                      onClick={() => {
                        const scoreStr = activeResult ? `${activeResult.score}/${activeResult.total_questions}` : '0/0';
                        const pctStr = activeResult && activeResult.percentage != null ? Number(activeResult.percentage).toFixed(1) : '0.0';
                        const examTypeStr = activeResult?.exam_type || 'Quiz';
                        const resId = activeResult?.id || '';
                        const shareUrl = `https://cbt.filloptech.com/results.php?result=${resId}`;
                        const text = `I scored ${scoreStr} (${pctStr}%) in my ${examTypeStr} test on Fillop CBT Guru!\n\nView full result online: ${shareUrl}`;
                        window.open(`mailto:?subject=Fillop CBT Result&body=${encodeURIComponent(text)}`, '_blank');
                      }}
                    >
                      Email
                    </button>
                    <button
                      style={{ ...styles.btn, ...styles.btnSecondary }}
                      onClick={() => {
                        const scoreStr = activeResult ? `${activeResult.score}/${activeResult.total_questions}` : '0/0';
                        const pctStr = activeResult && activeResult.percentage != null ? Number(activeResult.percentage).toFixed(1) : '0.0';
                        const examTypeStr = activeResult?.exam_type || 'Quiz';
                        const text = `I scored ${scoreStr} (${pctStr}%) in my ${examTypeStr} test on Fillop CBT Guru!`;
                        navigator.clipboard.writeText(text);
                        alert("Result summary copied to clipboard!");
                      }}
                    >
                      Copy Text
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================= REVIEW SCREEN ================= */}
          {screen === 'REVIEW' && activeResult && (
            <div style={{ maxWidth: '860px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h1 style={{ fontSize: '24px', fontWeight: 800 }}>Detailed Question &amp; Answer Review</h1>
                  <p style={{ color: colors.textSecondary, fontSize: '14px' }}>
                    Score: <strong style={{ color: colors.primary }}>{activeResult.percentage.toFixed(1)}%</strong> ({activeResult.score} / {activeResult.total_questions} Correct)
                  </p>
                </div>
                <button style={{ ...styles.btn, ...styles.btnPrimary }} onClick={() => setScreen('DASHBOARD')}>
                  Return to Dashboard
                </button>
              </div>

              {(() => {
                let parsedDetails: any[] = [];
                try {
                  parsedDetails = typeof activeResult.details === 'string' ? JSON.parse(activeResult.details) : (activeResult.details || []);
                } catch (e) {
                  parsedDetails = [];
                }

                if (parsedDetails.length === 0) {
                  return <div style={styles.card}>No detailed question records available for this exam.</div>;
                }

                // Extract subject categories
                const reviewSubjectMap = new Map<number, string>();
                parsedDetails.forEach((q: any) => {
                  if (q.subject_id) {
                    reviewSubjectMap.set(q.subject_id, q.subject_name || `Subject ${q.subject_id}`);
                  }
                });
                const reviewSubjectList = Array.from(reviewSubjectMap.entries()).map(([id, name]) => ({ id, name }));

                const filteredDetails = parsedDetails.filter((q: any) => {
                  if (reviewSubjectId !== 'ALL' && q.subject_id !== reviewSubjectId) return false;
                  if (reviewOnlyWrong && q.is_correct) return false;
                  return true;
                });

                return (
                  <>
                    {/* Subject Category Tabs & Wrong Answer Filter */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', backgroundColor: colors.surface, padding: '16px', borderRadius: '12px', border: `1px solid ${colors.border}` }}>
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                        <span style={{ fontSize: '12px', fontWeight: 700, color: colors.textMuted, textTransform: 'uppercase' }}>Subject Category:</span>
                        <button
                          onClick={() => setReviewSubjectId('ALL')}
                          style={{
                            padding: '6px 14px',
                            borderRadius: '8px',
                            border: 'none',
                            fontSize: '13px',
                            fontWeight: 700,
                            cursor: 'pointer',
                            backgroundColor: reviewSubjectId === 'ALL' ? colors.primary : colors.bg,
                            color: reviewSubjectId === 'ALL' ? '#ffffff' : colors.text
                          }}
                        >
                          All Subjects ({parsedDetails.length})
                        </button>
                        {reviewSubjectList.map(s => {
                          const subCount = parsedDetails.filter((q: any) => q.subject_id === s.id).length;
                          const subWrong = parsedDetails.filter((q: any) => q.subject_id === s.id && !q.is_correct).length;
                          return (
                            <button
                              key={s.id}
                              onClick={() => setReviewSubjectId(s.id)}
                              style={{
                                padding: '6px 14px',
                                borderRadius: '8px',
                                border: 'none',
                                fontSize: '13px',
                                fontWeight: 700,
                                cursor: 'pointer',
                                backgroundColor: reviewSubjectId === s.id ? colors.primary : colors.bg,
                                color: reviewSubjectId === s.id ? '#ffffff' : colors.text
                              }}
                            >
                              {s.name} ({subCount}{subWrong > 0 ? ` • ${subWrong} Wrong` : ''})
                            </button>
                          );
                        })}
                      </div>

                      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: 700, color: colors.danger, cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={reviewOnlyWrong}
                          onChange={(e) => setReviewOnlyWrong(e.target.checked)}
                          style={{ width: '16px', height: '16px', accentColor: colors.danger, cursor: 'pointer' }}
                        />
                        Show Wrong Answers Only
                      </label>
                    </div>

                    {filteredDetails.length === 0 ? (
                      <div style={{ ...styles.card, textAlign: 'center', color: colors.textMuted, padding: '32px' }}>
                        {reviewOnlyWrong ? 'Great job! No wrong answers found for this selection.' : 'No questions match the selected subject category filter.'}
                      </div>
                    ) : (
                      filteredDetails.map((q: any, idx: number) => {
                        const isCorrect = q.is_correct;
                        const userAns = q.user_answer;
                        const correctAns = q.correct_answer;

                        return (
                          <div
                            key={q.id || idx}
                            style={{
                              ...styles.reviewCard,
                              borderLeftColor: isCorrect ? colors.success : colors.danger
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
                              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                                <span style={{ fontSize: '13px', fontWeight: 700, color: colors.textMuted }}>
                                  Question {idx + 1}
                                </span>
                                {q.subject_name && (
                                  <span style={{ fontSize: '11px', padding: '2px 8px', borderRadius: '10px', backgroundColor: colors.primaryLight, color: colors.primary, fontWeight: 700 }}>
                                    {q.subject_name}
                                  </span>
                                )}
                              </div>
                              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                                <span style={{ fontSize: '11px', padding: '2px 8px', borderRadius: '10px', backgroundColor: colors.bg, border: `1px solid ${colors.border}`, textTransform: 'uppercase', fontWeight: 600 }}>
                                  Difficulty: {q.difficulty || 'Medium'}
                                </span>
                                <span style={{ ...styles.badge, ...(isCorrect ? styles.badgeSuccess : styles.badgeDanger) }}>
                                  {isCorrect ? 'Correct' : userAns ? 'Incorrect' : 'Unanswered'}
                                </span>
                              </div>
                            </div>

                            <QuestionImage key={`review-img-${q.id}`} imageUrl={q.image_url} isDarkMode={isDarkMode} />

                            <div style={{ fontSize: '16px', fontWeight: 600, lineHeight: 1.6, marginBottom: '20px' }}>
                              <MathRenderer text={formatQuestionWithFormula(q.question_text, q.formula)} />
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '16px' }}>
                              {[
                                { key: 'A', text: q.option_a },
                                { key: 'B', text: q.option_b },
                                { key: 'C', text: q.option_c },
                                { key: 'D', text: q.option_d },
                              ].map(opt => {
                                const isUserChoice = userAns === opt.key;
                                const isRightChoice = correctAns === opt.key;

                                let optionBg = colors.bg;
                                let optionBorder = colors.border;
                                let labelText = '';

                                if (isRightChoice) {
                                  optionBg = colors.successLight;
                                  optionBorder = colors.success;
                                  labelText = ' ✓ Correct Answer';
                                } else if (isUserChoice && !isCorrect) {
                                  optionBg = colors.dangerLight;
                                  optionBorder = colors.danger;
                                  labelText = ' ✗ Your Choice';
                                }

                                return (
                                  <div
                                    key={opt.key}
                                    style={{
                                      padding: '12px 16px',
                                      borderRadius: '10px',
                                      border: `1px solid ${optionBorder}`,
                                      backgroundColor: optionBg,
                                      fontSize: '14px',
                                      fontWeight: (isRightChoice || isUserChoice) ? 700 : 400
                                    }}
                                  >
                                    <strong>{opt.key}.</strong> <MathRenderer text={opt.text} inline={true} />
                                    {labelText && <span style={{ fontSize: '12px', marginLeft: '6px' }}>{labelText}</span>}
                                  </div>
                                );
                              })}
                            </div>

                            {!isQuizMode && (q.correct_explanation || q.wrong_explanations || q.topic_explanation || q.external_link) && (
                              <div style={{ ...styles.explanationBox, marginTop: '12px' }}>
                                {q.correct_explanation && (
                                  <div style={{ marginBottom: '6px' }}>
                                    <strong>EXPLANATION:</strong> <MathRenderer text={q.correct_explanation} />
                                  </div>
                                )}
                                {q.wrong_explanations && (
                                  <div style={{ marginBottom: '6px', color: colors.danger }}>
                                    <strong>WHY THESE OPTIONS ARE WRONG:</strong> <MathRenderer text={q.wrong_explanations} />
                                  </div>
                                )}
                                {q.topic_explanation && (
                                  <div style={{ fontSize: '13px', color: colors.textSecondary }}>
                                    <strong>Topic Detail:</strong> <MathRenderer text={q.topic_explanation} />
                                  </div>
                                )}
                                {q.external_link && (
                                  <div style={{ marginTop: '8px', fontSize: '13px', color: colors.primary, fontWeight: 700 }}>
                                    <strong>External Reference:</strong>{' '}
                                    <a
                                      href={q.external_link}
                                      target="_blank"
                                      rel="noreferrer"
                                      style={{ color: colors.primary, textDecoration: 'underline' }}
                                      onClick={(e) => {
                                        if (window.api && window.api.openExternal) {
                                          e.preventDefault();
                                          window.api.openExternal(q.external_link);
                                        }
                                      }}
                                    >
                                      {q.external_link} ↗
                                    </a>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </>
                );
              })()}
            </div>
          )}
                  {/* ================= QUIZ SUMMARY SCREEN ================= */}
          {screen === 'QUIZ_SUMMARY' && activeResult && (() => {
            let quizDetails: any[] = [];
            try {
              quizDetails = typeof activeResult.details === 'string' ? JSON.parse(activeResult.details) : (activeResult.details || []);
            } catch (e) {
              quizDetails = [];
            }
            const correctOnes = quizDetails.filter((q: any) => q.is_correct).length;
            const wrongOnes = quizDetails.length - correctOnes;

            return (
              <div style={{ maxWidth: '860px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '20px' }}>
                {/* Score header */}
                <div style={{ ...styles.card, textAlign: 'center', padding: '28px' }}>
                  <h1 style={{ fontSize: '22px', fontWeight: 800, color: colors.success, margin: '0 0 18px' }}>
                    Daily Quiz Completed — Summary
                  </h1>
                  <div style={{
                    ...styles.resultCircle, width: '140px', height: '140px',
                    borderColor: activeResult.percentage >= 50 ? colors.success : colors.danger
                  }}>
                    <span style={{ fontSize: '32px', fontWeight: 800, color: colors.text }}>
                      {activeResult.percentage != null ? Number(activeResult.percentage).toFixed(1) : '0.0'}%
                    </span>
                    <span style={{ fontSize: '12px', color: colors.textMuted }}>Score</span>
                  </div>
                  <div style={{ display: 'flex', gap: '14px', justifyContent: 'center', marginBottom: '22px', flexWrap: 'wrap' }}>
                    <span style={{ ...styles.badge, ...styles.badgeSuccess, fontSize: '13px', padding: '6px 16px' }}>
                      <CheckCircle2 size={14} style={{ marginRight: '6px' }} /> {correctOnes} Correct
                    </span>
                    <span style={{ ...styles.badge, ...styles.badgeDanger, fontSize: '13px', padding: '6px 16px' }}>
                      <XCircle size={14} style={{ marginRight: '6px' }} /> {wrongOnes} Wrong / Skipped
                    </span>
                    <span style={{ ...styles.badge, backgroundColor: colors.primaryLight, color: colors.primary, fontSize: '13px', padding: '6px 16px' }}>
                      {activeResult.score} / {activeResult.total_questions} Total
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
                    <button style={{ ...styles.btn, ...styles.btnPrimary }} onClick={() => setScreen('DASHBOARD')}>
                      Back to Dashboard
                    </button>
                    <button style={{ ...styles.btn, ...styles.btnSecondary }} onClick={() => setScreen('REVIEW')}>
                      Full Answer Review
                    </button>
                  </div>
                </div>

                {/* Per-question explanations */}
                <h2 style={{ fontSize: '17px', fontWeight: 800, color: colors.text, margin: '4px 0 0' }}>
                  Question-by-Question Explanations
                </h2>
                {quizDetails.map((q: any, idx: number) => (
                  <div
                    key={q.id || idx}
                    style={{
                      ...styles.reviewCard,
                      borderLeftColor: q.is_correct ? colors.success : colors.danger
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
                      <span style={{ fontSize: '13px', fontWeight: 700, color: colors.textMuted }}>
                        Question {idx + 1} {q.subject_name ? `• ${q.subject_name}` : ''}
                      </span>
                      <span style={{ ...styles.badge, ...(q.is_correct ? styles.badgeSuccess : styles.badgeDanger) }}>
                        {q.is_correct ? 'Correct' : q.user_answer ? 'Incorrect' : 'Skipped'}
                      </span>
                    </div>

                    <QuestionImage key={`quizsum-img-${q.id}`} imageUrl={q.image_url} isDarkMode={isDarkMode} />

                    <div style={{ fontSize: '15px', fontWeight: 600, lineHeight: 1.55, marginBottom: '14px' }}>
                      <MathRenderer text={formatQuestionWithFormula(q.question_text, q.formula)} />
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '12px' }}>
                      {[
                        { key: 'A', text: q.option_a },
                        { key: 'B', text: q.option_b },
                        { key: 'C', text: q.option_c },
                        { key: 'D', text: q.option_d },
                      ].map(opt => {
                        const isUserChoice = q.user_answer === opt.key;
                        const isRightChoice = q.correct_answer === opt.key;
                        let optionBg = colors.bg;
                        let optionBorder = colors.border;
                        let note = '';
                        if (isRightChoice) {
                          optionBg = colors.successLight;
                          optionBorder = colors.success;
                          note = ' ✓ Correct';
                        } else if (isUserChoice && !q.is_correct) {
                          optionBg = colors.dangerLight;
                          optionBorder = colors.danger;
                          note = ' ✗ Your answer';
                        }
                        return (
                          <div key={opt.key} style={{
                            padding: '10px 14px', borderRadius: '10px',
                            border: `1px solid ${optionBorder}`, backgroundColor: optionBg,
                            fontSize: '13.5px', fontWeight: (isRightChoice || isUserChoice) ? 700 : 400
                          }}>
                            <strong>{opt.key}.</strong> <MathRenderer text={opt.text} inline={true} />
                            {note && <span style={{ fontSize: '11px', marginLeft: '6px' }}>{note}</span>}
                          </div>
                        );
                      })}
                    </div>

                    {(q.correct_explanation || q.wrong_explanations || q.topic_explanation) && (
                      <div style={{ ...styles.explanationBox, marginTop: '8px' }}>
                        {q.correct_explanation && (
                          <div style={{ marginBottom: '6px' }}>
                            <strong style={{ color: colors.success }}>WHY THE CORRECT OPTION IS RIGHT:</strong>{' '}
                            <MathRenderer text={q.correct_explanation} />
                          </div>
                        )}
                        {q.wrong_explanations && (
                          <div style={{ marginBottom: '6px', color: colors.danger }}>
                            <strong>WHY THE OTHER OPTIONS ARE WRONG:</strong>{' '}
                            <MathRenderer text={q.wrong_explanations} />
                          </div>
                        )}
                        {q.topic_explanation && (
                          <div style={{ fontSize: '13px', color: colors.textSecondary }}>
                            <strong>Topic Insight:</strong> <MathRenderer text={q.topic_explanation} />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            );
          })()}

</main>
      </div>

      {/* First Activation Welcome Modal */}
      {showWelcomeModal && (
        <div
          onClick={(e) => { if (e.target === e.currentTarget) setShowWelcomeModal(false); }}
          style={{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100000, padding: '20px'
          }}
        >
          <div style={{ backgroundColor: colors.surface, borderRadius: '20px', maxWidth: '520px', width: '100%', padding: '32px', position: 'relative', border: `1px solid ${colors.border}` }}>
            <button
              onClick={() => setShowWelcomeModal(false)}
              style={{ position: 'absolute', top: '16px', right: '16px', background: 'none', border: 'none', fontSize: '20px', fontWeight: 'bold', cursor: 'pointer', color: colors.textMuted }}
            >
              ✕
            </button>
            <div style={{ textAlign: 'center', marginBottom: '20px' }}>
              <div style={{ width: '56px', height: '56px', borderRadius: '50%', backgroundColor: colors.primaryLight, color: colors.primary, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
                <Trophy size={28} />
              </div>
              <h2 style={{ fontSize: '20px', fontWeight: 800, color: colors.text, margin: '0 0 8px' }}>
                Welcome to Fillop CBT Guru!
              </h2>
              <p style={{ fontSize: '13px', color: colors.textSecondary, lineHeight: 1.5, margin: 0 }}>
                Your subscription has been successfully activated. Prepare fully offline for your JAMB, WAEC, or NECO examinations.
              </p>
            </div>

            <div style={{ backgroundColor: colors.bg, padding: '16px', borderRadius: '12px', border: `1px solid ${colors.border}`, marginBottom: '24px', fontSize: '13px', color: colors.text, lineHeight: 1.6 }}>
              <strong style={{ display: 'block', marginBottom: '8px', color: colors.primary }}>Quick Instructions:</strong>
              <ul style={{ margin: 0, paddingLeft: '20px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <li>Select Practice Mode to study topic-by-topic with detailed explanations.</li>
                <li>Take timed Mock Exams to simulate real exam hall conditions.</li>
                <li>Check your Performance Analytics to track score progress over time.</li>
                <li>All question banks and past papers function 100% offline.</li>
              </ul>
            </div>

            <button
              style={{ ...styles.btn, ...styles.btnPrimary, width: '100%', justifyContent: 'center', padding: '12px', fontWeight: 700 }}
              onClick={() => setShowWelcomeModal(false)}
            >
              Get Started
            </button>
          </div>
        </div>
      )}

      {/* ================= DAILY QUIZ PREVIOUS SUMMARY MODAL ================= */}
      {showDailyQuizSummaryModal && dailyQuizResultToday && (
        <div
          onClick={(e) => { if (e.target === e.currentTarget) setShowDailyQuizSummaryModal(false); }}
          style={{
            position: 'fixed',
            top: 0, left: 0, right: 0, bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.6)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 100000,
            padding: '20px'
          }}
        >
          <div style={{
            backgroundColor: colors.surface,
            borderRadius: '20px',
            maxWidth: '500px',
            width: '100%',
            padding: '32px',
            textAlign: 'center',
            position: 'relative',
            border: `1px solid ${colors.border}`,
            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.3)'
          }}>
            <button
              onClick={() => setShowDailyQuizSummaryModal(false)}
              style={{ position: 'absolute', top: '16px', right: '16px', background: 'none', border: 'none', fontSize: '20px', fontWeight: 'bold', cursor: 'pointer', color: colors.textMuted }}
            >
              ✕
            </button>
            <div style={{
              width: '56px', height: '56px', borderRadius: '50%', backgroundColor: colors.primaryLight,
              color: colors.primary, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: '16px'
            }}>
              <Zap size={28} />
            </div>

            <h2 style={{ fontSize: '20px', fontWeight: 800, color: colors.text, marginBottom: '8px' }}>
              Daily Quiz Completed Today
            </h2>
            <p style={{ fontSize: '13px', color: colors.textSecondary, marginBottom: '24px' }}>
              You have already taken today's Daily Quiz ({new Date().toLocaleDateString()}). You can take the quiz again tomorrow!
            </p>

            <div style={{
              backgroundColor: colors.bg, borderRadius: '16px', padding: '20px',
              border: `1px solid ${colors.border}`, marginBottom: '24px'
            }}>
              <div style={{ fontSize: '12px', color: colors.textMuted, fontWeight: 700, textTransform: 'uppercase', marginBottom: '4px' }}>
                Today's Quiz Score Summary
              </div>
              <div style={{ fontSize: '32px', fontWeight: 900, color: dailyQuizResultToday.percentage >= 50 ? colors.success : colors.danger, marginBottom: '4px' }}>
                {dailyQuizResultToday.percentage ? Number(dailyQuizResultToday.percentage).toFixed(1) : '0'}%
              </div>
              <div style={{ fontSize: '14px', fontWeight: 700, color: colors.text }}>
                {dailyQuizResultToday.score} / {dailyQuizResultToday.total_questions} Questions Correct
              </div>
              <div style={{ fontSize: '11px', color: colors.textMuted, marginTop: '8px' }}>
                Submitted at: {dailyQuizResultToday.submitted_at ? new Date(dailyQuizResultToday.submitted_at).toLocaleTimeString() : 'Today'}
              </div>
            </div>

            <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
              <button
                style={{ ...styles.btn, ...styles.btnPrimary }}
                onClick={() => {
                  setShowDailyQuizSummaryModal(false);
                  setActiveResult(dailyQuizResultToday);
                  setScreen('REVIEW');
                }}
              >
                Inspect Quiz Answers
              </button>
              <button
                style={{ ...styles.btn, ...styles.btnSecondary }}
                onClick={() => setShowDailyQuizSummaryModal(false)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= LEADERBOARD MODAL ================= */}
      {showLeaderboard && (
        <div
          onClick={(e) => { if (e.target === e.currentTarget) setShowLeaderboard(false); }}
          style={{
            position: 'fixed',
            top: 0, left: 0, right: 0, bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.6)',
            backdropFilter: 'blur(5px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 100000,
            padding: '20px'
          }}
        >
          <div style={{
            backgroundColor: colors.surface,
            borderRadius: '24px',
            maxWidth: '680px',
            width: '100%',
            maxHeight: '90vh',
            overflowY: 'auto',
            padding: '28px 32px',
            position: 'relative',
            border: `1px solid ${colors.border}`,
            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.3)'
          }}>
            {/* Header / Title Bar */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ width: '40px', height: '40px', borderRadius: '12px', backgroundColor: colors.primaryLight, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Trophy size={22} color={colors.primary} />
                </div>
                <div>
                  <h2 style={{ fontSize: '20px', fontWeight: 800, margin: 0, color: colors.text }}>Candidate Leaderboard</h2>
                  <span style={{ fontSize: '12px', color: colors.textSecondary }}>Top performing candidates on Fillop CBT</span>
                </div>
              </div>
              <button
                onClick={() => setShowLeaderboard(false)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: colors.textMuted,
                  fontSize: '22px',
                  fontWeight: 'bold',
                  cursor: 'pointer',
                  padding: '4px 8px'
                }}
              >
                ✕
              </button>
            </div>

            {/* Timeframe Filter Tabs */}
            <div style={{ display: 'flex', justifyContent: 'center', gap: '12px', marginBottom: '24px' }}>
              {['Week', 'Month', 'Year', 'All time'].map((tf) => {
                const isActive = (leaderboardTimeframe.toLowerCase().includes('week') && tf === 'Week') ||
                  (leaderboardTimeframe.toLowerCase().includes('all') && tf === 'All time') ||
                  (leaderboardTimeframe === tf);
                return (
                  <button
                    key={tf}
                    style={{
                      padding: '8px 20px',
                      borderRadius: '20px',
                      border: 'none',
                      fontSize: '13px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      backgroundColor: isActive ? colors.primary : (isDarkMode ? '#2d2d2d' : '#f1f5f9'),
                      color: isActive ? '#ffffff' : colors.textSecondary,
                      transition: 'all 0.2s ease'
                    }}
                    onClick={() => setLeaderboardTimeframe(tf)}
                  >
                    {tf}
                  </button>
                );
              })}
            </div>

            {leaderboardLoading ? (
              <div style={{ padding: '60px 0', textAlign: 'center', color: colors.textMuted, fontSize: '14px' }}>
                Fetching live performance rankings...
              </div>
            ) : leaderboardData.length === 0 ? (
              <div style={{ padding: '40px 0', textAlign: 'center', color: colors.textMuted, fontSize: '14px' }}>
                No leaderboard entries available for this period.
              </div>
            ) : (
              <>
                {/* Podium Cards for Top 3 */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px', marginBottom: '32px' }}>
                  {[1, 0, 2].map((rankIdx) => {
                    const candidate = leaderboardData[rankIdx];
                    if (!candidate) return <div key={rankIdx} />;
                    const rankNum = rankIdx + 1;
                    const isFirst = rankNum === 1;
                    const crownBg = isFirst ? '#f59e0b' : rankNum === 2 ? '#94a3b8' : '#cd7f32';
                    const name = candidate.email ? candidate.email.split('@')[0] : 'Candidate';
                    const avgPct = candidate.average_percentage ? Number(candidate.average_percentage).toFixed(1) : '0';

                    return (
                      <div
                        key={rankIdx}
                        style={{
                          backgroundColor: isFirst ? colors.primary : (isDarkMode ? '#27272a' : '#e0e7ff'),
                          color: isFirst ? '#ffffff' : colors.text,
                          borderRadius: '20px',
                          padding: '20px 14px',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          textAlign: 'center',
                          position: 'relative',
                          boxShadow: isFirst ? '0 10px 20px -3px rgba(29, 48, 144, 0.4)' : 'none',
                          transform: isFirst ? 'scale(1.05)' : 'none',
                          zIndex: isFirst ? 2 : 1
                        }}
                      >
                        {/* Crown Badge */}
                        <div style={{
                          position: 'relative',
                          marginBottom: '12px'
                        }}>
                          <div style={{
                            width: '28px',
                            height: '20px',
                            backgroundColor: crownBg,
                            clipPath: 'polygon(0% 100%, 0% 20%, 25% 60%, 50% 0%, 75% 60%, 100% 20%, 100% 100%)',
                            margin: '0 auto 4px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: '10px',
                            fontWeight: 900,
                            color: '#fff'
                          }} />
                          <div style={{
                            width: '56px',
                            height: '56px',
                            borderRadius: '50%',
                            overflow: 'hidden',
                            border: `3px solid ${isFirst ? '#ffffff' : crownBg}`,
                            backgroundColor: colors.surface
                          }}>
                            <img
                              src={`https://i.pravatar.cc/150?u=${encodeURIComponent(candidate.email)}`}
                              alt={name}
                              onError={(e) => {
                                (e.target as HTMLElement).setAttribute('src', "https://th.bing.com/th/id/OIP.7O4_GREtLbxqPdJCTmfatQHaHa?r=0&o=7rm=3&rs=1&pid=ImgDetMain&o=7&rm=3");
                              }}
                              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                            />
                          </div>
                        </div>

                        <div style={{ fontWeight: 800, fontSize: '15px', marginBottom: '2px', wordBreak: 'break-word', width: '100%' }}>
                          {name}
                        </div>
                        <div style={{ fontSize: '11px', opacity: 0.8, marginBottom: '8px' }}>
                          {candidate.exam_type || 'JAMB'} • {candidate.total_exams || 1} Tests
                        </div>
                        <div style={{
                          backgroundColor: isFirst ? 'rgba(255, 255, 255, 0.2)' : 'rgba(29, 48, 144, 0.12)',
                          color: isFirst ? '#ffffff' : colors.primary,
                          padding: '4px 12px',
                          borderRadius: '12px',
                          fontSize: '13px',
                          fontWeight: 800
                        }}>
                          {avgPct}% Avg
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Remaining Rankings List (4+) */}
                {leaderboardData.length > 3 && (
                  <div>
                    <h3 style={{ fontSize: '15px', fontWeight: 800, color: colors.text, marginBottom: '14px' }}>
                      Other Featured Candidates ›
                    </h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {leaderboardData.slice(3).map((candidate, idx) => {
                        const rankNum = idx + 4;
                        const name = candidate.email ? candidate.email.split('@')[0] : 'Candidate';
                        const avgPct = candidate.average_percentage ? Number(candidate.average_percentage).toFixed(1) : '0';

                        return (
                          <div
                            key={idx}
                            style={{
                              backgroundColor: isDarkMode ? '#27272a' : '#f8fafc',
                              border: `1px solid ${colors.border}`,
                              borderRadius: '16px',
                              padding: '12px 18px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between'
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                              <div style={{ width: '42px', height: '42px', borderRadius: '50%', overflow: 'hidden', backgroundColor: colors.border, flexShrink: 0 }}>
                                <img
                                  src={`https://i.pravatar.cc/150?u=${encodeURIComponent(candidate.email)}`}
                                  alt={name}
                                  onError={(e) => {
                                    (e.target as HTMLElement).setAttribute('src', "https://th.bing.com/th/id/OIP.7O4_GREtLbxqPdJCTmfatQHaHa?r=0&o=7rm=3&rs=1&pid=ImgDetMain&o=7&rm=3");
                                  }}
                                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                />
                              </div>
                              <div>
                                <div style={{ fontWeight: 800, fontSize: '14px', color: colors.text }}>{name}</div>
                                <div style={{ fontSize: '11px', color: colors.textMuted }}>
                                  Average Score: <strong style={{ color: colors.primary }}>{avgPct}%</strong> • Total Tests: {candidate.total_exams || 1}
                                </div>
                              </div>
                            </div>

                            <div style={{
                              width: '32px',
                              height: '32px',
                              borderRadius: '8px',
                              backgroundColor: colors.primaryLight,
                              color: colors.primary,
                              fontWeight: 800,
                              fontSize: '13px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center'
                            }}>
                              {rankNum}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* ================= UPGRADE / SUBSCRIBE MODAL ================= */}
      {/* Software Update Modal */}
      {updateModalData && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            zIndex: 999999,
            backgroundColor: 'rgba(0, 0, 0, 0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px'
          }}
          onClick={(e) => { if (e.target === e.currentTarget) setUpdateModalData(null); }}
        >
          <div
            style={{
              backgroundColor: isDarkMode ? '#1e293b' : '#ffffff',
              color: colors.text,
              borderRadius: '16px',
              maxWidth: '480px',
              width: '100%',
              padding: '28px',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.5)',
              border: `1px solid ${colors.border}`,
              position: 'relative'
            }}
          >
            <button
              onClick={() => setUpdateModalData(null)}
              style={{
                position: 'absolute',
                top: '16px',
                right: '16px',
                background: 'none',
                border: 'none',
                fontSize: '18px',
                color: colors.textMuted,
                cursor: 'pointer',
                fontWeight: 700
              }}
            >
              ✕
            </button>

            {downloadProgress.status === 'downloading' ? (
              <div style={{ padding: '8px 0' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
                  <div style={{ width: '42px', height: '42px', borderRadius: '10px', backgroundColor: colors.primaryLight, display: 'flex', alignItems: 'center', justifyContent: 'center', color: colors.primary }}>
                    <RefreshCw size={24} className="spin" />
                  </div>
                  <div>
                    <h3 style={{ fontSize: '18px', fontWeight: 800, margin: 0, color: colors.text }}>Downloading Software Update...</h3>
                    <p style={{ fontSize: '12px', color: colors.textMuted, margin: '2px 0 0' }}>Downloading update file directly from server</p>
                  </div>
                </div>

                <div style={{ backgroundColor: isDarkMode ? '#1e293b' : '#f8fafc', padding: '20px', borderRadius: '12px', border: `1px solid ${colors.border}`, marginBottom: '20px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                    <span style={{ fontSize: '13px', fontWeight: 700, color: colors.text }}>Progress: {downloadProgress.percent}%</span>
                    <span style={{ fontSize: '12px', fontWeight: 600, color: colors.primary }}>{formatSpeed(downloadProgress.bytesPerSecond)}</span>
                  </div>

                  <div style={{ height: '10px', backgroundColor: isDarkMode ? '#334155' : '#e2e8f0', borderRadius: '5px', overflow: 'hidden', marginBottom: '10px' }}>
                    <div style={{ width: `${downloadProgress.percent}%`, height: '100%', backgroundColor: colors.primary, transition: 'width 0.2s ease', borderRadius: '5px' }} />
                  </div>

                  {downloadProgress.total > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: colors.textMuted }}>
                      <span>Downloaded: {formatMb(downloadProgress.transferred)}</span>
                      <span>Total: {formatMb(downloadProgress.total)}</span>
                    </div>
                  )}
                </div>

                <p style={{ fontSize: '12px', color: colors.textMuted, margin: 0, textAlign: 'center' }}>
                  Keep the application open. You will be prompted to restart once complete.
                </p>
              </div>
            ) : downloadProgress.status === 'ready' ? (
              <div style={{ padding: '8px 0' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
                  <div style={{ width: '42px', height: '42px', borderRadius: '10px', backgroundColor: colors.successLight, display: 'flex', alignItems: 'center', justifyContent: 'center', color: colors.success }}>
                    <Trophy size={24} />
                  </div>
                  <div>
                    <h3 style={{ fontSize: '18px', fontWeight: 800, margin: 0, color: colors.text }}>Update Download Complete!</h3>
                    <p style={{ fontSize: '12px', color: colors.textMuted, margin: '2px 0 0' }}>Fillop CBT Guru version v{downloadProgress.version || updateModalData.latestVersion} is ready</p>
                  </div>
                </div>

                <div style={{ backgroundColor: colors.successLight, padding: '16px', borderRadius: '12px', border: `1px solid ${colors.success}`, marginBottom: '24px', color: colors.text }}>
                  <p style={{ fontSize: '13px', margin: 0, lineHeight: 1.5, fontWeight: 600 }}>
                    The software update package has been downloaded successfully. Click below to restart Fillop CBT Guru and complete the update installation now.
                  </p>
                </div>

                <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
                  <button
                    onClick={() => { setUpdateModalData(null); setDownloadProgress({ status: 'idle', percent: 0, bytesPerSecond: 0, transferred: 0, total: 0 }); }}
                    style={{
                      padding: '10px 18px',
                      borderRadius: '8px',
                      border: `1px solid ${colors.border}`,
                      backgroundColor: 'transparent',
                      color: colors.text,
                      fontSize: '13px',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    Restart Later
                  </button>
                  <button
                    onClick={() => {
                      if (window.updater && window.updater.install) {
                        window.updater.install();
                      }
                    }}
                    style={{
                      padding: '10px 20px',
                      borderRadius: '8px',
                      border: 'none',
                      backgroundColor: colors.success,
                      color: 'white',
                      fontSize: '13px',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    Restart &amp; Install Now
                  </button>
                </div>
              </div>
            ) : downloadProgress.status === 'error' ? (
              <div style={{ padding: '8px 0' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
                  <div style={{ width: '42px', height: '42px', borderRadius: '10px', backgroundColor: colors.dangerLight, display: 'flex', alignItems: 'center', justifyContent: 'center', color: colors.danger }}>
                    <Zap size={24} />
                  </div>
                  <div>
                    <h3 style={{ fontSize: '18px', fontWeight: 800, margin: 0, color: colors.text }}>Update Download Issue</h3>
                    <p style={{ fontSize: '12px', color: colors.textMuted, margin: '2px 0 0' }}>An error occurred during automatic download</p>
                  </div>
                </div>

                <div style={{ backgroundColor: colors.dangerLight, padding: '16px', borderRadius: '12px', border: `1px solid ${colors.danger}`, marginBottom: '24px', color: colors.text }}>
                  <p style={{ fontSize: '13px', margin: '0 0 8px', fontWeight: 700, color: colors.danger }}>
                    {downloadProgress.errorMessage || 'Unable to download update package directly.'}
                  </p>
                  <p style={{ fontSize: '12px', margin: 0, lineHeight: 1.4, color: colors.textSecondary }}>
                    You can download the update installer manually directly from our server in your browser.
                  </p>
                </div>

                <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
                  <button
                    onClick={() => { setUpdateModalData(null); setDownloadProgress({ status: 'idle', percent: 0, bytesPerSecond: 0, transferred: 0, total: 0 }); }}
                    style={{
                      padding: '10px 18px',
                      borderRadius: '8px',
                      border: `1px solid ${colors.border}`,
                      backgroundColor: 'transparent',
                      color: colors.text,
                      fontSize: '13px',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    Close
                  </button>
                  <button
                    onClick={() => {
                      const url = updateModalData.downloadUrl || 'https://cbt.filloptech.com/downloads/';
                      if (window.api && window.api.openExternal) {
                        window.api.openExternal(url);
                      } else {
                        window.open(url, '_blank');
                      }
                      setUpdateModalData(null);
                      setDownloadProgress({ status: 'idle', percent: 0, bytesPerSecond: 0, transferred: 0, total: 0 });
                    }}
                    style={{
                      padding: '10px 20px',
                      borderRadius: '8px',
                      border: 'none',
                      backgroundColor: colors.primary,
                      color: 'white',
                      fontSize: '13px',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    Download Installer via Browser ↗
                  </button>
                </div>
              </div>
            ) : updateModalData.hasUpdate ? (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
                  <div style={{ width: '42px', height: '42px', borderRadius: '10px', backgroundColor: colors.primaryLight, display: 'flex', alignItems: 'center', justifyContent: 'center', color: colors.primary }}>
                    <Zap size={24} />
                  </div>
                  <div>
                    <h3 style={{ fontSize: '18px', fontWeight: 800, margin: 0, color: colors.text }}>Software Update Available!</h3>
                    <p style={{ fontSize: '12px', color: colors.textMuted, margin: '2px 0 0' }}>A new version of Fillop CBT Guru is ready</p>
                  </div>
                </div>

                <div style={{ backgroundColor: isDarkMode ? '#1e293b' : '#f8fafc', padding: '16px', borderRadius: '12px', border: `1px solid ${colors.border}`, marginBottom: '20px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', fontSize: '13px' }}>
                    <span style={{ color: colors.textMuted }}>Current Version:</span>
                    <strong style={{ color: colors.text }}>v{updateModalData.currentVersion}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', fontSize: '13px' }}>
                    <span style={{ color: colors.textMuted }}>New Version:</span>
                    <strong style={{ color: colors.primary, fontWeight: 800 }}>v{updateModalData.latestVersion}</strong>
                  </div>
                  {updateModalData.sizeMb && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px' }}>
                      <span style={{ color: colors.textMuted }}>Download Size:</span>
                      <strong style={{ color: colors.text }}>{updateModalData.sizeMb} MB</strong>
                    </div>
                  )}
                </div>

                <p style={{ fontSize: '13px', color: colors.textSecondary, lineHeight: 1.5, marginBottom: '24px' }}>
                  Would you like to automatically download and install this new update now?
                </p>

                <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
                  <button
                    onClick={() => setUpdateModalData(null)}
                    style={{
                      padding: '10px 18px',
                      borderRadius: '8px',
                      border: `1px solid ${colors.border}`,
                      backgroundColor: 'transparent',
                      color: colors.text,
                      fontSize: '13px',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    Later
                  </button>
                  <button
                    onClick={handleStartUpdateDownload}
                    disabled={isDownloadingUpdate}
                    style={{
                      padding: '10px 20px',
                      borderRadius: '8px',
                      border: 'none',
                      backgroundColor: colors.primary,
                      color: 'white',
                      fontSize: '13px',
                      fontWeight: 700,
                      cursor: isDownloadingUpdate ? 'not-allowed' : 'pointer',
                      opacity: isDownloadingUpdate ? 0.7 : 1,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px'
                    }}
                  >
                    {isDownloadingUpdate ? 'Downloading...' : 'Yes, Download Now'}
                  </button>
                </div>
              </>
            ) : (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
                  <div style={{ width: '42px', height: '42px', borderRadius: '10px', backgroundColor: colors.successLight, display: 'flex', alignItems: 'center', justifyContent: 'center', color: colors.success }}>
                    <Trophy size={24} />
                  </div>
                  <div>
                    <h3 style={{ fontSize: '18px', fontWeight: 800, margin: 0, color: colors.text }}>Up to Date!</h3>
                    <p style={{ fontSize: '12px', color: colors.textMuted, margin: '2px 0 0' }}>You are running the latest version</p>
                  </div>
                </div>

                <p style={{ fontSize: '13px', color: colors.textSecondary, lineHeight: 1.5, marginBottom: '24px' }}>
                  Your software is currently running version <strong>v{updateModalData.currentVersion}</strong>. No new updates are required at this time.
                </p>

                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    onClick={() => setUpdateModalData(null)}
                    style={{
                      padding: '10px 20px',
                      borderRadius: '8px',
                      border: 'none',
                      backgroundColor: colors.primary,
                      color: 'white',
                      fontSize: '13px',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    OK
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Exam Trick Modal */}
      {showExamTrickModal && (
        <div
          onClick={(e) => { if (e.target === e.currentTarget) setShowExamTrickModal(false); }}
          style={{
            position: 'fixed',
            top: 0, left: 0, right: 0, bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.6)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 100000,
            padding: '20px'
          }}
        >
          <div style={{
            backgroundColor: colors.surface,
            borderRadius: '16px',
            maxWidth: '480px',
            width: '100%',
            padding: '32px',
            textAlign: 'center',
            position: 'relative',
            border: `1px solid ${colors.border}`
          }}>
            <button
              onClick={() => setShowExamTrickModal(false)}
              style={{ position: 'absolute', top: '16px', right: '16px', background: 'none', border: 'none', fontSize: '20px', fontWeight: 'bold', cursor: 'pointer', color: colors.textMuted }}
            >
              ✕
            </button>
            
            <h2 style={{ fontSize: '22px', fontWeight: 800, color: colors.text, marginBottom: '12px' }}>
              Exam Tricks & Strategies
            </h2>
            <p style={{ fontSize: '15px', color: colors.textSecondary, lineHeight: '1.6', marginBottom: '24px', fontWeight: 500 }}>
              This feature isn't yet available for your plan.
            </p>
            <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
              <button
                style={{ ...styles.btn, ...styles.btnSecondary, minWidth: '120px' }}
                onClick={() => setShowExamTrickModal(false)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {showUpgradeModal && (
        <div
          onClick={(e) => { if (e.target === e.currentTarget) setShowUpgradeModal(false); }}
          style={{
            position: 'fixed',
            top: 0, left: 0, right: 0, bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.6)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 100000,
            padding: '20px'
          }}
        >
          <div style={{
            backgroundColor: colors.surface,
            borderRadius: '16px',
            maxWidth: '460px',
            width: '100%',
            padding: '32px',
            textAlign: 'center',
            position: 'relative',
            border: `1px solid ${colors.border}`
          }}>
            <button
              onClick={() => setShowUpgradeModal(false)}
              style={{ position: 'absolute', top: '16px', right: '16px', background: 'none', border: 'none', fontSize: '20px', fontWeight: 'bold', cursor: 'pointer', color: colors.textMuted }}
            >
              ✕
            </button>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '16px' }}>
              
            </div>
            <h2 style={{ fontSize: '20px', fontWeight: 500, color: colors.text, marginBottom: '12px' }}>
              Subscription Upgrade Required
            </h2>
            <p style={{ fontSize: '14px', color: colors.textSecondary, lineHeight: 1.5, marginBottom: '24px' }}>
              {upgradeModalMessage || "Selected subject or feature is restricted under your current activation. Please select and purchase your subject combination online."}
            </p>
            <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
              <button
                onClick={() => {
                  setShowUpgradeModal(false);
                  triggerBuyPasscodeOnline();
                }}
                style={{ ...styles.btn, ...styles.btnPrimary }}
              >
                Buy Now / Upgrade 
              </button>
              <button
                onClick={() => setShowUpgradeModal(false)}
                style={{ ...styles.btn, ...styles.btnSecondary }}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= SUBMIT CONFIRM OVERLAY ================= */}
      {showSubmitConfirm && (
        <div
          onClick={(e) => { if (e.target === e.currentTarget) setShowSubmitConfirm(false); }}
          style={{
            position: 'fixed',
            top: 0, left: 0, right: 0, bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 100000
          }}
        >
          <div style={{ backgroundColor: colors.surface, padding: '32px', borderRadius: '16px', textAlign: 'center', maxWidth: '400px', position: 'relative' }}>
            <button
              onClick={() => setShowSubmitConfirm(false)}
              style={{ position: 'absolute', top: '16px', right: '16px', background: 'none', border: 'none', fontSize: '20px', fontWeight: 'bold', cursor: 'pointer', color: colors.textMuted }}
            >
              ✕
            </button>
            <h2>{isPracticeMode ? 'Complete Study Session?' : isQuizMode ? 'Submit Daily Quiz?' : 'Submit Exam?'}</h2>
            <p style={{ margin: '16px 0', fontSize: '14px', color: colors.textSecondary }}>
              You are currently taking a {isPracticeMode ? 'study session' : isQuizMode ? 'daily quiz' : 'mock exam'}. You must submit before leaving this page.
            </p>
            <button onClick={() => { setShowSubmitConfirm(false); processSubmission(); }} style={{ ...styles.btn, ...styles.btnSuccess, marginRight: '10px' }}>
              Submit Now (Y)
            </button>
            <button onClick={() => setShowSubmitConfirm(false)} style={{ ...styles.btn, ...styles.btnSecondary }}>
              Cancel (ESC)
            </button>
          </div>
        </div>
      )}

      {/* ================= SCIENTIFIC CALCULATOR MODAL ================= */}
      {isCalcOpen && (
        <div
          style={{
            position: 'fixed',
            left: `${calcPos.x}px`,
            top: `${calcPos.y}px`,
            width: '320px',
            backgroundColor: '#1e293b',
            borderRadius: '12px',
            boxShadow: '0 20px 25px -5px rgba(0,0,0,0.5), 0 8px 10px -6px rgba(0,0,0,0.5)',
            zIndex: 999999,
            overflow: 'hidden',
            border: '1px solid #334155',
            userSelect: 'none'
          }}
        >
          {/* Header / Drag Bar */}
          <div
            onMouseDown={(e) => setDragStart({ x: e.clientX - calcPos.x, y: e.clientY - calcPos.y })}
            style={{
              padding: '10px 14px',
              backgroundColor: '#0f172a',
              color: '#f8fafc',
              display: 'flex',
              justify: 'space-between',
              alignItems: 'center',
              cursor: 'grab',
              fontSize: '13px',
              fontWeight: 700,
              position: 'relative'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span>Scientific Calculator</span>
            </div>
            <button
              onClick={() => setIsCalcOpen(false)}
              style={{
                position: 'absolute',
                top: '10px',
                right: '12px',
                background: 'none',
                border: 'none',
                color: '#94a3b8',
                cursor: 'pointer',
                fontSize: '18px',
                fontWeight: 'bold'
              }}
            >
              ✕
            </button>
          </div>

          {/* Display */}
          <div style={{ padding: '12px 14px', backgroundColor: '#0f172a', borderBottom: '1px solid #334155' }}>
            <div style={{ color: '#94a3b8', fontSize: '11px', height: '14px', textAlign: 'right', overflow: 'hidden' }}>
              {calcDisplay || '0'}
            </div>
            <input
              type="text"
              readOnly
              value={calcDisplay || '0'}
              style={{
                width: '100%',
                backgroundColor: 'transparent',
                border: 'none',
                color: '#f8fafc',
                fontSize: '22px',
                fontWeight: 700,
                textAlign: 'right',
                outline: 'none',
                fontFamily: 'monospace'
              }}
            />
          </div>

          {/* Keypad */}
          <div style={{ padding: '10px', display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px' }}>
            {[
              'sin(', 'cos(', 'tan(', 'C',
              'sqrt(', 'log(', 'ln(', 'DEL',
              'π', 'e', '^', '/',
              '7', '8', '9', '×',
              '4', '5', '6', '-',
              '1', '2', '3', '+',
              '(', '0', '.', '='
            ].map((btn) => {
              const isOp = ['/', '×', '-', '+', '='].includes(btn);
              const isAction = ['C', 'DEL'].includes(btn);
              const isFunc = ['sin(', 'cos(', 'tan(', 'sqrt(', 'log(', 'ln(', 'π', 'e', '^'].includes(btn);

              return (
                <button
                  key={btn}
                  onClick={() => handleCalcInput(btn)}
                  style={{
                    padding: '10px 4px',
                    borderRadius: '6px',
                    border: 'none',
                    backgroundColor: isAction ? '#ef4444' : isOp ? '#0284c7' : isFunc ? '#334155' : '#475569',
                    color: '#ffffff',
                    fontSize: isFunc ? '11px' : '13px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    transition: 'opacity 0.1s',
                    boxShadow: '0 1px 2px rgba(0,0,0,0.2)'
                  }}
                >
                  {btn}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* TOP-RIGHT SYNC TOAST NOTIFICATIONS WITH SOUND */}
      <div style={{
        position: 'fixed',
        top: '20px',
        right: '20px',
        zIndex: 999999,
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
        maxWidth: '360px',
        width: '90%',
        pointerEvents: 'none'
      }}>
        {syncToasts.map(toast => (
          <div
            key={toast.id}
            style={{
              pointerEvents: 'auto',
              backgroundColor: colors.primary,
              color: '#ffffff',
              padding: '14px 18px',
              borderRadius: '12px',
              boxShadow: '0 10px 25px rgba(0,0,0,0.3)',
              border: '2px solid #60a5fa',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: '14px', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Zap size={16} color="#60a5fa" /> {toast.title}
              </strong>
              <button
                onClick={() => setSyncToasts(prev => prev.filter(t => t.id !== toast.id))}
                style={{ background: 'none', border: 'none', color: '#93c5fd', cursor: 'pointer', fontSize: '16px', fontWeight: 'bold' }}
              >
                ✕
              </button>
            </div>
            <p style={{ fontSize: '12px', color: '#e0f2fe', margin: 0, lineHeight: 1.4 }}>
              {toast.message}
            </p>
          </div>
        ))}
      </div>

      {/* ================= QUESTION INFO MODAL ================= */}
      {infoModalData && (
        <div
          onClick={(e) => { if (e.target === e.currentTarget) setInfoModalData(null); }}
          style={{
            position: 'fixed',
            top: 0, left: 0, right: 0, bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.6)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 100000,
            padding: '20px'
          }}
        >
          <div style={{
            backgroundColor: colors.surface,
            borderRadius: '16px',
            maxWidth: '500px',
            width: '100%',
            padding: '28px',
            position: 'relative',
            border: `1px solid ${colors.border}`,
            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.3)'
          }}>
            <button
              onClick={() => setInfoModalData(null)}
              style={{ position: 'absolute', top: '16px', right: '16px', background: 'none', border: 'none', fontSize: '20px', fontWeight: 'bold', cursor: 'pointer', color: colors.textMuted }}
            >
              ✕
            </button>
            <h3 style={{ fontSize: '18px', fontWeight: 800, color: colors.text, marginBottom: '16px', marginTop: 0 }}>
              Question Details &amp; Metadata
            </h3>
            <div style={{ fontSize: '13px', lineHeight: 1.6, color: colors.text, backgroundColor: colors.bg, padding: '16px', borderRadius: '10px', border: `1px solid ${colors.border}`, marginBottom: infoModalData.link ? '16px' : '24px', whiteSpace: 'pre-wrap' }}>
              <MathRenderer text={infoModalData.text} />
            </div>

            {infoModalData.link && (
              <div style={{ backgroundColor: colors.primaryLight, padding: '14px', borderRadius: '10px', border: `1px solid ${colors.border}`, marginBottom: '24px' }}>
                <div style={{ fontSize: '12px', fontWeight: 800, color: colors.primary, marginBottom: '4px', textTransform: 'uppercase' }}>
                  External Reference Link
                </div>
                <a
                  href={infoModalData.link}
                  target="_blank"
                  rel="noreferrer"
                  style={{ color: colors.primary, fontSize: '13px', fontWeight: 700, wordBreak: 'break-all', textDecoration: 'underline' }}
                  onClick={(e) => {
                    if (window.api && window.api.openExternal) {
                      e.preventDefault();
                      window.api.openExternal(infoModalData.link!);
                    }
                  }}
                >
                  {infoModalData.link} ↗
                </a>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                style={{ ...styles.btn, ...styles.btnPrimary }}
                onClick={() => setInfoModalData(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= STUDY TOPIC SELECTION MODAL ================= */}
      {showTopicModal && (
        <div
          onClick={(e) => { if (e.target === e.currentTarget) setShowTopicModal(false); }}
          style={{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            zIndex: 100000, padding: '20px'
          }}
        >
          <div style={{
            backgroundColor: colors.surface, borderRadius: '16px', maxWidth: '560px',
            width: '100%', maxHeight: '80vh', display: 'flex', flexDirection: 'column',
            padding: '24px', position: 'relative', border: `1px solid ${colors.border}`,
            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.3)'
          }}>
            <button
              onClick={() => setShowTopicModal(false)}
              style={{ position: 'absolute', top: '16px', right: '16px', background: 'none', border: 'none', fontSize: '20px', fontWeight: 'bold', cursor: 'pointer', color: colors.textMuted }}
            >
              ✕
            </button>
            <h3 style={{ fontSize: '18px', fontWeight: 800, color: colors.text, margin: '0 0 4px' }}>
              Filter Topics
            </h3>
            <p style={{ fontSize: '13px', color: colors.textSecondary, margin: '0 0 16px' }}>
              Select specific topics to focus your study session, or leave all selected for full coverage.
            </p>

            {topicsList.length > 0 && (
              <div style={{ display: 'flex', gap: '14px', marginBottom: '12px' }}>
                <button
                  type="button"
                  onClick={() => setPracticeTopics(topicsList.map(t => t.id))}
                  style={{ background: 'none', border: 'none', color: colors.primary, fontSize: '12px', fontWeight: 800, cursor: 'pointer', padding: 0 }}
                >
                  ✓ Select All
                </button>
                <button
                  type="button"
                  onClick={() => setPracticeTopics([])}
                  style={{ background: 'none', border: 'none', color: colors.textMuted, fontSize: '12px', fontWeight: 800, cursor: 'pointer', padding: 0 }}
                >
                  ✕ Clear
                </button>
              </div>
            )}

            <div style={{
              ...styles.checkboxGrid, maxHeight: '320px', marginBottom: '20px', backgroundColor: colors.bg
            }}>
              {[...topicsList].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })).map(t => {
                const isChecked = practiceTopics.includes(t.id);
                return (
                  <label
                    key={t.id}
                    style={{
                      ...styles.checkboxLabel,
                      backgroundColor: isChecked ? colors.primaryLight : colors.surface,
                      padding: '8px 12px',
                      borderRadius: '8px',
                      border: `1px solid ${isChecked ? colors.primary : colors.border}`,
                      fontWeight: isChecked ? 700 : 500,
                      color: colors.text,
                      fontSize: '13px'
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => {
                        if (isChecked) {
                          setPracticeTopics(prev => prev.filter(id => id !== t.id));
                        } else {
                          setPracticeTopics(prev => [...prev, t.id]);
                        }
                      }}
                      style={{ width: '16px', height: '16px', accentColor: colors.primary, cursor: 'pointer' }}
                    />
                    <span>{t.name}</span>
                  </label>
                );
              })}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button style={{ ...styles.btn, ...styles.btnSecondary }} onClick={() => setShowTopicModal(false)}>
                Cancel
              </button>
              <button style={{ ...styles.btn, ...styles.btnPrimary }} onClick={() => setShowTopicModal(false)}>
                Done ({practiceTopics.length > 0 ? `${practiceTopics.length} selected` : 'All topics'})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= VIEW TOPIC MODAL ================= */}
      {viewTopicModalData && (
        <div
          onClick={(e) => { if (e.target === e.currentTarget) setViewTopicModalData(null); }}
          style={{
            position: 'fixed',
            top: 0, left: 0, right: 0, bottom: 0,
            backgroundColor: 'rgba(0,0,0,0.6)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 100000,
            padding: '20px'
          }}
        >
          <div style={{
            backgroundColor: colors.surface,
            borderRadius: '16px',
            maxWidth: '640px',
            width: '100%',
            maxHeight: '85vh',
            overflowY: 'auto',
            padding: '28px',
            position: 'relative',
            border: `1px solid ${colors.border}`,
            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.3)'
          }}>
            <button
              onClick={() => setViewTopicModalData(null)}
              style={{ position: 'absolute', top: '16px', right: '16px', background: 'none', border: 'none', fontSize: '20px', fontWeight: 'bold', cursor: 'pointer', color: colors.textMuted }}
            >
              ✕
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
              <h3 style={{ fontSize: '20px', fontWeight: 800, color: colors.primary, margin: 0 }}>
                {viewTopicModalData.name}
              </h3>
            </div>

            {viewTopicModalData.description && (
              <div style={{ marginBottom: '16px', fontSize: '14px', color: colors.textSecondary, lineHeight: '1.6', backgroundColor: colors.bg, padding: '14px', borderRadius: '10px', border: `1px solid ${colors.border}` }}>
                <strong>Description:</strong>
                <div style={{ marginTop: '4px' }}>
                  <MathRenderer text={viewTopicModalData.description} />
                </div>
              </div>
            )}

            {viewTopicModalData.content ? (
              <div style={{ fontSize: '14px', color: colors.text, lineHeight: '1.7', backgroundColor: colors.surface, padding: '16px', borderRadius: '10px', border: `1px solid ${colors.border}` }}>
                <strong>Study Notes &amp; Content:</strong>
                <div style={{ marginTop: '8px' }}>
                  <MathRenderer text={viewTopicModalData.content} />
                </div>
              </div>
            ) : !viewTopicModalData.description ? (
              <p style={{ fontSize: '13px', color: colors.textMuted, fontStyle: 'italic' }}>
                No additional study material recorded for this topic.
              </p>
            ) : null}

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '24px' }}>
              <button
                style={{ ...styles.btn, ...styles.btnPrimary }}
                onClick={() => setViewTopicModalData(null)}
              >
                Close Topic
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
