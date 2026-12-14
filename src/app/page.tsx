'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Stethoscope,
  GitBranch,
  Microscope,
  ClipboardList,
  Pill,
  AlertTriangle,
  Activity,
  Lightbulb,
  Siren,
  Eye,
  BookOpen,
  Brain,
  Tags,
  Search,
  Heart,
  Bookmark,
  ChevronRight,
  StickyNote,
  Zap,
  GraduationCap,
  Hospital,
  Skull,
  AlertOctagon,
  ShieldAlert,
  Menu,
  Loader2,
  HelpCircle,
  Home as HomeIcon,
} from 'lucide-react';

import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';

import TopicQuiz from '@/components/TopicQuiz';
import SystemQuizView from '@/components/SystemQuizView';

import {
  ACUITY_META,
  WARD_SECTION_META,
  STUDY_SECTION_META,
  resolveSections,
  type ClinicalEntry,
  type EntryMode,
  type SectionMeta,
  type Acuity,
  type QuizManifestEntry,
} from '@/lib/types';
import { buildRouteUrl, parseRoute } from '@/lib/url-state';
import {
  buildSearchIndex,
  contentMatches,
  tokenizeQuery,
  MIN_QUERY_LENGTH,
  type SearchIndex,
  type SearchIndexRow,
} from '@/lib/search';
import { STORAGE_KEYS } from '@/lib/storage';
import { usePersistentState } from '@/hooks/use-persistent-state';

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  Stethoscope,
  GitBranch,
  Microscope,
  ClipboardList,
  Pill,
  AlertTriangle,
  Activity,
  Lightbulb,
  Siren,
  Eye,
  BookOpen,
  Brain,
  Tags,
  Skull,
  AlertOctagon,
  ShieldAlert,
};

interface TopicListItem {
  slug: string;
  title: string;
  system: string;
  subSystem: string;
  acuity: Acuity;
  highYield: boolean;
}

interface TopicGroup {
  system: string;
  topics: TopicListItem[];
}

/* ------------------------------------------------------------------ */
/* HOME — root component                                              */
/* ------------------------------------------------------------------ */

export default function Home() {
  const [query, setQuery] = useState('');
  const [notesByTopic, setNotesByTopic] = usePersistentState<Record<string, string>>(
    STORAGE_KEYS.notes,
    {},
  );
  const [bookmarks, setBookmarks] = usePersistentState<Record<string, boolean>>(
    STORAGE_KEYS.bookmarks,
    {},
  );
  const [mode, setMode] = useState<EntryMode>('WARD');
  const [activeSlug, setActiveSlug] = useState<string | null>(null);
  const [selectedSystem, setSelectedSystem] = useState<string | null>(null);
  const [quizSystem, setQuizSystem] = useState<string | null>(null); // system-wide "Practice All" overlay

  // Mobile sheet state
  const [topicsSheetOpen, setTopicsSheetOpen] = useState(false);
  const [notesSheetOpen, setNotesSheetOpen] = useState(false);

  // ---- Runtime data loading ----
  const [topicList, setTopicList] = useState<TopicListItem[] | null>(null);
  const [manifestLoading, setManifestLoading] = useState(true);
  const [quizManifest, setQuizManifest] = useState<QuizManifestEntry[]>([]);
  const [quizManifestReady, setQuizManifestReady] = useState(false);
  const [manifestError, setManifestError] = useState<string | null>(null);
  const [searchIndex, setSearchIndex] = useState<SearchIndex | null>(null);

  const [loadedBundle, setLoadedBundle] = useState<{ ward: ClinicalEntry; study: ClinicalEntry } | null>(null);
  const [entryLoading, setEntryLoading] = useState(false);
  const entryCacheRef = useRef<Map<string, { ward: ClinicalEntry; study: ClinicalEntry }>>(new Map());

  // 1. Load manifest on mount
  useEffect(() => {
    fetch('/data/manifest.json')
      .then(r => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data: TopicListItem[]) => {
        setTopicList(data);
        setManifestLoading(false);
      })
      .catch(err => {
        console.error('Failed to load manifest:', err);
        setManifestError(err.message);
        setManifestLoading(false);
      });

    // Quiz coverage is optional — if it fails to load, Quiz mode just stays hidden.
    fetch('/data/questions-manifest.json')
      .then(r => (r.ok ? r.json() : []))
      .then((data: QuizManifestEntry[]) => setQuizManifest(data))
      .catch(() => {})
      .finally(() => setQuizManifestReady(true));
  }, []);

  // 1b. Deep links: the URL is the source of truth on first load and on
  // back/forward, so a topic link survives a refresh and can be shared.
  const routeReady = useRef(false);
  const userNavigated = useRef(false);
  const routeRef = useRef({ topic: activeSlug, system: selectedSystem, quiz: quizSystem, mode });

  // Declared before the sync effects so they always read the current route.
  useEffect(() => {
    routeRef.current = { topic: activeSlug, system: selectedSystem, quiz: quizSystem, mode };
  });

  useEffect(() => {
    const applyRoute = () => {
      const route = parseRoute(window.location.search);
      setActiveSlug(route.topic);
      setSelectedSystem(route.system);
      setQuizSystem(route.quiz);
      setMode(route.mode);
    };
    applyRoute();
    routeReady.current = true;
    window.addEventListener('popstate', applyRoute);
    return () => window.removeEventListener('popstate', applyRoute);
  }, []);

  // The URL is only rewritten in response to a reader's action. Applying an
  // incoming deep link, or a Back/Forward jump, must never overwrite the URL
  // with state that has not caught up yet.
  const syncUrl = useCallback((historyMode: 'push' | 'replace') => {
    if (!routeReady.current || !userNavigated.current) return;
    const url = buildRouteUrl(window.location.pathname, routeRef.current);
    if (url === window.location.pathname + window.location.search) return;
    window.history[historyMode === 'push' ? 'pushState' : 'replaceState'](null, '', url);
  }, []);

  // Navigating to a topic/system/quiz creates a history entry...
  useEffect(() => {
    syncUrl('push');
  }, [activeSlug, selectedSystem, quizSystem, syncUrl]);

  // ...switching between Ward/Study/Quiz does not.
  useEffect(() => {
    syncUrl('replace');
  }, [mode, syncUrl]);

  // 2. Fetch topic content when activeSlug changes
  useEffect(() => {
    if (!activeSlug) {
      setLoadedBundle(null);
      setEntryLoading(false);
      return;
    }

    // Check cache first (instant for previously viewed topics)
    const cached = entryCacheRef.current.get(activeSlug);
    if (cached) {
      setLoadedBundle(cached);
      setEntryLoading(false);
      return;
    }

    setEntryLoading(true);
    let cancelled = false;
    const slug = encodeURIComponent(activeSlug);

    Promise.all([
      fetch(`/data/entries/${slug}.ward.json`).then(r => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      }),
      fetch(`/data/entries/${slug}.study.json`).then(r => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      }),
    ])
      .then(([ward, study]) => {
        if (cancelled) return;
        const bundle = { ward, study };
        entryCacheRef.current.set(activeSlug, bundle);
        setLoadedBundle(bundle);
        setEntryLoading(false);
      })
      .catch(err => {
        if (cancelled) return;
        console.error('Failed to load topic:', activeSlug, err);
        setLoadedBundle(null);
        setEntryLoading(false);
      });

    return () => { cancelled = true; };
  }, [activeSlug]);

  // 2b. Which topics/systems have a generated quiz (from questions-manifest.json)
  const quizSlugSet = useMemo(() => new Set(quizManifest.map(m => m.slug)), [quizManifest]);
  const quizCountBySystem = useMemo(() => {
    return quizManifest.reduce((acc, m) => {
      acc[m.system] = (acc[m.system] ?? 0) + m.count;
      return acc;
    }, {} as Record<string, number>);
  }, [quizManifest]);

  // 2c. Quiz mode only makes sense for topics with generated questions —
  // fall back to Ward if the newly-selected topic doesn't have any.
  // Wait for the coverage manifest: until it loads every topic looks quiz-less,
  // and a `?mode=quiz` deep link would be demoted to Ward before it could open.
  useEffect(() => {
    if (!quizManifestReady) return;
    if (mode === 'QUIZ' && (!activeSlug || !quizSlugSet.has(activeSlug))) {
      userNavigated.current = true;
      setMode('WARD');
    }
  }, [quizManifestReady, activeSlug, quizSlugSet, mode]);

  // 3. Derive data from topicList
  const topicsBySystem = useMemo(() => {
    if (!topicList) return {} as Record<string, TopicListItem[]>;
    return topicList.reduce((acc, t) => {
      if (!acc[t.system]) acc[t.system] = [];
      acc[t.system].push(t);
      return acc;
    }, {} as Record<string, TopicListItem[]>);
  }, [topicList]);

  const systemsOrdered = useMemo(() => {
    return Object.keys(topicsBySystem).sort();
  }, [topicsBySystem]);

  const allGroups = useMemo<TopicGroup[]>(() => {
    return systemsOrdered.map(sys => ({
      system: sys,
      topics: topicsBySystem[sys],
    }));
  }, [systemsOrdered, topicsBySystem]);

  const highYieldCount = useMemo(() => {
    if (!topicList) return 0;
    return topicList.filter(t => t.highYield).length;
  }, [topicList]);

  // 4. Derive current entry from loadedBundle and mode (instant mode switching)
  const entry = useMemo(() => {
    if (!loadedBundle) return null;
    return mode === 'WARD' ? loadedBundle.ward : loadedBundle.study;
  }, [loadedBundle, mode]);

  const sectionMeta: SectionMeta[] = mode === 'WARD' ? WARD_SECTION_META : STUDY_SECTION_META;

  // 5. Search: title/system matching works off the manifest we already have;
  // content matching needs the lazily-fetched token index.
  const trimmedQuery = query.trim();
  const searching = trimmedQuery.length >= MIN_QUERY_LENGTH;
  const searchTokens = useMemo(() => tokenizeQuery(trimmedQuery), [trimmedQuery]);

  useEffect(() => {
    if (!searching || searchIndex) return;
    let cancelled = false;
    fetch('/data/search-index.json')
      .then(r => (r.ok ? r.json() : []))
      .then((rows: SearchIndexRow[]) => {
        if (!cancelled) setSearchIndex(buildSearchIndex(rows));
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [searching, searchIndex]);

  const matchesLabel = useCallback(
    (t: TopicListItem) => {
      const q = trimmedQuery.toLowerCase();
      return (
        t.title.toLowerCase().includes(q) ||
        t.system.toLowerCase().includes(q) ||
        (t.subSystem ?? '').toLowerCase().includes(q)
      );
    },
    [trimmedQuery],
  );

  // Topics found only inside the entry text, so the sidebar can say why they matched.
  const contentMatchedSlugs = useMemo(() => {
    const matched = new Set<string>();
    if (!searching || !topicList) return matched;
    for (const topic of topicList) {
      if (matchesLabel(topic)) continue;
      if (contentMatches(searchIndex, topic.slug, searchTokens)) matched.add(topic.slug);
    }
    return matched;
  }, [searching, topicList, matchesLabel, searchIndex, searchTokens]);

  // 6. Filtered groups (for sidebar + system search)
  const filteredGroups = useMemo<TopicGroup[]>(() => {
    if (!searching) return allGroups;
    return systemsOrdered
      .map(sys => ({
        system: sys,
        topics: topicsBySystem[sys].filter(
          t => matchesLabel(t) || contentMatchedSlugs.has(t.slug),
        ),
      }))
      .filter(g => g.topics.length > 0);
  }, [searching, allGroups, systemsOrdered, topicsBySystem, matchesLabel, contentMatchedSlugs]);

  const totalTopics = topicList ? topicList.length : 0;
  const totalSystems = systemsOrdered.length;
  const notes = activeSlug ? (notesByTopic[activeSlug] || '') : '';
  const bookmarked = activeSlug ? !!bookmarks[activeSlug] : false;

  const handleSelectTopic = (slug: string) => {
    userNavigated.current = true;
    setActiveSlug(slug);
    setSelectedSystem(null);
    setQuizSystem(null);
    setQuery('');
    setTopicsSheetOpen(false);
  };

  const handleSelectSystem = (system: string) => {
    userNavigated.current = true;
    setSelectedSystem(system);
    setActiveSlug(null);
    setQuizSystem(null);
    setQuery('');
    setTopicsSheetOpen(false);
  };

  const handlePracticeAllSystem = (system: string) => {
    userNavigated.current = true;
    setQuizSystem(system);
  };

  const handleLogoClick = () => {
    userNavigated.current = true;
    setActiveSlug(null);
    setSelectedSystem(null);
    setQuizSystem(null);
  };

  const handleNotesChange = useCallback(
    (val: string) => {
      if (!activeSlug) return;
      setNotesByTopic(prev => ({ ...prev, [activeSlug]: val }));
    },
    [activeSlug, setNotesByTopic],
  );

  const handleSetMode = (next: EntryMode) => {
    userNavigated.current = true;
    setMode(next);
  };

  const handleBookmark = () => {
    if (!activeSlug) return;
    setBookmarks(prev => ({ ...prev, [activeSlug]: !prev[activeSlug] }));
  };

  // ---- Manifest loading / error states ----
  if (manifestLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-8 h-8 animate-spin text-slate-400 mx-auto mb-3" />
          <p className="text-slate-500 text-sm">Loading clinical handbook&hellip;</p>
        </div>
      </div>
    );
  }

  if (manifestError) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4">
        <div className="text-center max-w-sm">
          <AlertTriangle className="w-12 h-12 text-red-400 mx-auto mb-4" />
          <p className="text-slate-700 font-semibold mb-1">Failed to load topic list</p>
          <p className="text-xs text-slate-500">{manifestError}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <Header
        query={query}
        setQuery={setQuery}
        totalTopics={totalTopics}
        onOpenTopics={() => setTopicsSheetOpen(true)}
        onOpenNotes={() => setNotesSheetOpen(true)}
        onLogoClick={handleLogoClick}
        isHome={!activeSlug && !selectedSystem && !quizSystem}
      />

      {quizSystem ? (
        <SystemQuizView system={quizSystem} onBack={() => setQuizSystem(null)} />
      ) : !activeSlug && !selectedSystem ? (
        <Dashboard
          totalTopics={totalTopics}
          totalSystems={totalSystems}
          filteredGroups={filteredGroups}
          query={query}
          onSelectSystem={handleSelectSystem}
          highYieldCount={highYieldCount}
          allGroups={allGroups}
        />
      ) : !activeSlug && selectedSystem ? (
        <SystemDashboard
          system={selectedSystem}
          topics={topicsBySystem[selectedSystem] || []}
          bookmarks={bookmarks}
          onSelectTopic={handleSelectTopic}
          onBack={() => setSelectedSystem(null)}
          quizCount={quizCountBySystem[selectedSystem] ?? 0}
          onPracticeAll={() => handlePracticeAllSystem(selectedSystem)}
        />
      ) : (
        <div className="flex-1 max-w-[1600px] mx-auto w-full px-3 sm:px-6 py-4 grid grid-cols-1 lg:grid-cols-[260px_1fr_320px] gap-4">
          {/* LEFT SIDEBAR (desktop only) */}
          <aside className="hidden lg:block bg-white rounded-lg border border-slate-200 p-3 h-[calc(100vh-140px)] overflow-hidden flex flex-col">
            <TopicBrowser
              filteredGroups={filteredGroups}
              query={query}
              activeSlug={activeSlug}
              bookmarks={bookmarks}
              contentMatchedSlugs={contentMatchedSlugs}
              onSelectTopic={handleSelectTopic}
              totalTopics={totalTopics}
            />
          </aside>

          {/* CENTER — Entry viewer */}
          <main className="bg-white rounded-lg border border-slate-200 overflow-hidden flex flex-col min-h-[60vh] lg:min-h-0">
            {entryLoading ? (
              <div className="flex-1 flex items-center justify-center">
                <Loader2 className="w-6 h-6 animate-spin text-slate-400" />
                <span className="ml-2 text-sm text-slate-500">Loading topic&hellip;</span>
              </div>
            ) : entry ? (
              <>
                <EntryHeader
                  entry={entry}
                  mode={mode}
                  setMode={handleSetMode}
                  bookmarked={bookmarked}
                  setBookmarked={handleBookmark}
                  hasQuiz={!!activeSlug && quizSlugSet.has(activeSlug)}
                />
                {mode === 'QUIZ' && activeSlug ? (
                  <TopicQuiz slug={activeSlug} />
                ) : (
                  <div className="flex-1 overflow-y-auto custom-scroll px-4 sm:px-8 py-5 sm:py-6">
                    <EntryBody entry={entry} sectionMeta={sectionMeta} />
                  </div>
                )}
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center gap-3 text-sm text-slate-400 px-6 text-center">
                <p>Topic not found.</p>
                <button
                  onClick={handleLogoClick}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-50"
                >
                  <HomeIcon className="w-3.5 h-3.5" />
                  Back to all systems
                </button>
              </div>
            )}
          </main>

          {/* RIGHT SIDEBAR (desktop only) */}
          <aside className="hidden lg:block bg-white rounded-lg border border-slate-200 p-3 h-[calc(100vh-140px)] overflow-hidden flex flex-col">
            {entry && (
              <NotesPanel
                entry={entry}
                notes={notes}
                onNotesChange={handleNotesChange}
              />
            )}
          </aside>
        </div>
      )}

      {/* MOBILE TOPICS SHEET */}
      <Sheet open={topicsSheetOpen} onOpenChange={setTopicsSheetOpen}>
        <SheetContent side="left" className="w-[85vw] max-w-sm p-0 bg-white">
          <SheetHeader className="px-4 py-3 border-b border-slate-100 flex-row items-center justify-between space-y-0">
            <SheetTitle className="text-sm font-semibold text-slate-700 flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-slate-500" />
              Topics by System
            </SheetTitle>
            <span className="text-[10px] text-slate-400 font-medium">
              {totalTopics} {totalTopics === 1 ? 'topic' : 'topics'}
            </span>
          </SheetHeader>
          <div className="flex-1 overflow-y-auto custom-scroll h-[calc(100vh-100px)]">
            <TopicBrowser
              filteredGroups={filteredGroups}
              query={query}
              activeSlug={activeSlug}
              bookmarks={bookmarks}
              contentMatchedSlugs={contentMatchedSlugs}
              onSelectTopic={handleSelectTopic}
              totalTopics={totalTopics}
            />
          </div>
        </SheetContent>
      </Sheet>

      {/* MOBILE NOTES SHEET */}
      <Sheet open={notesSheetOpen} onOpenChange={setNotesSheetOpen}>
        <SheetContent side="right" className="w-[90vw] max-w-md p-0 bg-white">
          <SheetHeader className="px-4 py-3 border-b border-slate-100 flex-row items-center justify-between space-y-0">
            <SheetTitle className="text-sm font-semibold text-slate-700 flex items-center gap-2">
              <StickyNote className="w-4 h-4 text-slate-500" />
              My Notes
            </SheetTitle>
            <span className="text-[10px] text-slate-400 truncate max-w-[150px]">
              {entry ? `· ${entry.title}` : ''}
            </span>
          </SheetHeader>
          <div className="p-4 h-[calc(100vh-100px)] overflow-y-auto custom-scroll">
            {entry && (
              <NotesPanel
                entry={entry}
                notes={notes}
                onNotesChange={handleNotesChange}
              />
            )}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* DASHBOARD — home page when no topic is selected                      */
/* ------------------------------------------------------------------ */

function Dashboard({
  totalTopics,
  totalSystems,
  filteredGroups,
  query,
  onSelectSystem,
  highYieldCount,
  allGroups,
}: {
  totalTopics: number;
  totalSystems: number;
  filteredGroups: TopicGroup[];
  query: string;
  onSelectSystem: (system: string) => void;
  highYieldCount: number;
  allGroups: TopicGroup[];
}) {
  const filtered = query.trim().length > 0;
  const groups = filtered ? filteredGroups : allGroups;
  return (
    <div className="flex-1 max-w-[1100px] mx-auto w-full px-4 sm:px-6 py-6 sm:py-10">
      {/* Hero */}
      <div className="text-center mb-8 sm:mb-12">
        <div className="inline-flex items-center justify-center w-14 h-14 sm:w-16 sm:h-16 rounded-xl bg-slate-900 text-white mb-5 shadow-lg shadow-slate-200">
          <Heart className="w-7 h-7 sm:w-8 sm:h-8 fill-white" />
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 mb-2">
          Clinical Handbook
        </h1>
        <p className="text-sm sm:text-base text-slate-500 max-w-lg mx-auto leading-relaxed">
          The 20% of medicine that covers 80% of ward work. Built by a junior doctor, for junior doctors.
        </p>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-3 gap-3 sm:gap-4 mb-8">
        <div className="bg-white rounded-lg border border-slate-200 p-4 text-center">
          <div className="text-2xl sm:text-3xl font-bold text-slate-900">{totalTopics}</div>
          <div className="text-[11px] sm:text-xs text-slate-500 mt-0.5">Topics</div>
        </div>
        <div className="bg-white rounded-lg border border-slate-200 p-4 text-center">
          <div className="text-2xl sm:text-3xl font-bold text-slate-900">{totalSystems}</div>
          <div className="text-[11px] sm:text-xs text-slate-500 mt-0.5">Systems</div>
        </div>
        <div className="bg-white rounded-lg border border-slate-200 p-4 text-center">
          <div className="text-2xl sm:text-3xl font-bold text-amber-600">{highYieldCount}</div>
          <div className="text-[11px] sm:text-xs text-slate-500 mt-0.5">High-Yield</div>
        </div>
      </div>

      {/* Systems grid */}
      <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400 mb-4">
        {filtered ? 'Matching Systems' : 'Browse by System'}
      </h2>
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2 sm:gap-3">
        {groups.map(group => (
          <button
            key={group.system}
            onClick={() => onSelectSystem(group.system)}
            className="bg-white rounded-lg border border-slate-200 p-3 sm:p-4 text-left hover:border-slate-400 hover:shadow-sm transition-all group"
          >
            <div className="text-xs sm:text-sm font-semibold text-slate-800 group-hover:text-slate-900 leading-tight mb-1">
              {group.system}
            </div>
            <div className="text-[10px] sm:text-[11px] text-slate-400">
              {group.topics.length} {group.topics.length === 1 ? 'topic' : 'topics'}
            </div>
          </button>
        ))}
        {filtered && groups.length === 0 && (
          <div className="col-span-full text-center py-10 text-sm text-slate-400">
            No topics match &ldquo;{query}&rdquo;
          </div>
        )}
      </div>

      {/* Footer hint */}
      <p className="text-center text-[11px] text-slate-400 mt-10">
        Select a system to browse topics, or search above.
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* SYSTEM DASHBOARD — shows topics within a selected system             */
/* ------------------------------------------------------------------ */

function SystemDashboard({
  system,
  topics,
  bookmarks,
  onSelectTopic,
  onBack,
  quizCount,
  onPracticeAll,
}: {
  system: string;
  topics: TopicListItem[];
  bookmarks: Record<string, boolean>;
  onSelectTopic: (slug: string) => void;
  onBack: () => void;
  quizCount: number;
  onPracticeAll: () => void;
}) {
  return (
    <div className="flex-1 max-w-[900px] mx-auto w-full px-4 sm:px-6 py-6 sm:py-8">
      {/* Back + title */}
      <button
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900 mb-6 transition-colors"
      >
        <ChevronRight className="w-4 h-4 rotate-180" />
        All Systems
      </button>
      <div className="flex items-start justify-between gap-3 flex-wrap mb-1">
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900">{system}</h1>
        {quizCount > 0 && (
          <button
            onClick={onPracticeAll}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white transition-opacity hover:opacity-90"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            Practice All ({quizCount})
          </button>
        )}
      </div>
      <p className="text-sm text-slate-500 mb-6">
        {topics.length} {topics.length === 1 ? 'topic' : 'topics'}
      </p>

      {/* Topic list */}
      <div className="space-y-2">
        {topics.map(t => {
          const isBookmarked = !!bookmarks[t.slug];
          return (
            <button
              key={t.slug}
              onClick={() => onSelectTopic(t.slug)}
              className="w-full text-left bg-white rounded-lg border border-slate-200 p-4 hover:border-slate-400 hover:shadow-sm transition-all flex items-center gap-4 group"
            >
              <div className="flex-1 min-w-0">
                <div className="text-sm font-semibold text-slate-800 group-hover:text-slate-900 flex items-center gap-2">
                  <span className="truncate">{t.title}</span>
                  {isBookmarked && (
                    <Bookmark className="w-3.5 h-3.5 flex-shrink-0 fill-amber-500 text-amber-500" />
                  )}
                </div>
                {t.subSystem && (
                  <div className="text-[11px] text-slate-400 mt-0.5">{t.subSystem}</div>
                )}
              </div>
              <div className="flex items-center gap-1.5 flex-shrink-0">
                <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium border ${ACUITY_META[t.acuity].className}`}>
                  {t.acuity}
                </span>
                {t.highYield && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded font-medium bg-amber-50 text-amber-700 border border-amber-200 flex items-center gap-0.5">
                    <Zap className="w-2.5 h-2.5" /> HY
                  </span>
                )}
                <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-slate-500" />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* TOPIC BROWSER (shared between desktop sidebar + mobile sheet)       */
/* ------------------------------------------------------------------ */

function TopicBrowser({
  filteredGroups,
  query,
  activeSlug,
  bookmarks,
  contentMatchedSlugs,
  onSelectTopic,
  totalTopics,
}: {
  filteredGroups: TopicGroup[];
  query: string;
  activeSlug: string | null;
  bookmarks: Record<string, boolean>;
  contentMatchedSlugs: Set<string>;
  onSelectTopic: (slug: string) => void;
  totalTopics: number;
}) {
  return (
    <>
      <div className="flex items-center gap-2 px-1 pb-3 border-b border-slate-100 lg:flex">
        <BookOpen className="w-4 h-4 text-slate-500" />
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Topics by System
        </span>
        <span className="ml-auto text-[10px] text-slate-400 font-medium">
          {totalTopics} {totalTopics === 1 ? 'topic' : 'topics'}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto mt-2 -mx-1 px-1 custom-scroll">
        {filteredGroups.map(group => (
          <div key={group.system} className="mb-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-2 py-1.5">
              {group.system}
            </div>
            <ul className="space-y-0.5">
              {group.topics.map(t => {
                const isActive = t.slug === activeSlug;
                const isBookmarked = !!bookmarks[t.slug];
                const matchedContent = contentMatchedSlugs.has(t.slug);
                return (
                  <li key={t.slug}>
                    <button
                      onClick={() => onSelectTopic(t.slug)}
                      className={`w-full text-left px-2 py-1.5 rounded-md group flex items-start gap-2 transition-colors ${
                        isActive
                          ? 'bg-slate-900 text-white'
                          : 'hover:bg-slate-100 text-slate-900'
                      }`}
                    >
                      <ChevronRight
                        className={`w-3.5 h-3.5 mt-0.5 flex-shrink-0 ${
                          isActive ? 'text-slate-300' : 'text-slate-400 group-hover:text-slate-600'
                        }`}
                      />
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium leading-tight flex items-center gap-1.5">
                          <span className="truncate">{t.title}</span>
                          {isBookmarked && (
                            <Bookmark
                              className={`w-3 h-3 flex-shrink-0 fill-current ${
                                isActive ? 'text-amber-300' : 'text-amber-500'
                              }`}
                            />
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded font-medium border ${
                              isActive
                                ? 'bg-white/15 text-white border-white/20'
                                : ACUITY_META[t.acuity].className
                            }`}
                          >
                            {t.acuity}
                          </span>
                          {t.highYield && (
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded font-medium flex items-center gap-0.5 border ${
                                isActive
                                  ? 'bg-white/15 text-white border-white/20'
                                  : 'bg-amber-50 text-amber-700 border-amber-200'
                              }`}
                            >
                              <Zap className="w-2.5 h-2.5" /> HY
                            </span>
                          )}
                          {matchedContent && (
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded font-medium border ${
                                isActive
                                  ? 'bg-white/15 text-white border-white/20'
                                  : 'bg-slate-50 text-slate-500 border-slate-200'
                              }`}
                            >
                              in text
                            </span>
                          )}
                          {t.subSystem && (
                            <span
                              className={`text-[10px] truncate ${
                                isActive ? 'text-slate-300' : 'text-slate-400'
                              }`}
                            >
                              · {t.subSystem}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
        {filteredGroups.length === 0 && (
          <div className="text-xs text-slate-400 px-2 py-6 text-center">
            No topics found for &ldquo;{query}&rdquo;
          </div>
        )}
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* NOTES PANEL (shared between desktop sidebar + mobile sheet)         */
/* ------------------------------------------------------------------ */

function NotesPanel({
  entry,
  notes,
  onNotesChange,
}: {
  entry: ClinicalEntry;
  notes: string;
  onNotesChange: (v: string) => void;
}) {
  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-2 px-1 pb-3 border-b border-slate-100">
        <StickyNote className="w-4 h-4 text-slate-500" />
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          My Notes
        </span>
        <span className="ml-auto text-[10px] text-slate-400 truncate max-w-[120px]">
          · {entry.title}
        </span>
      </div>

      <textarea
        value={notes}
        onChange={e => onNotesChange(e.target.value)}
        aria-label={`Notes for ${entry.title}`}
        placeholder={`Add your own annotations for ${entry.title}…\n\n(e.g. saw a case on ward 7, treated with X, responded well)`}
        className="flex-1 mt-2 w-full resize-none rounded-md border border-slate-200 p-2 text-xs font-mono text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-300 placeholder:text-slate-400 min-h-[200px]"
      />
      <p className="mt-2 text-[10px] text-slate-400">
        Saved in this browser. Notes are private to this device.
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* HEADER — with mobile menu + notes buttons                          */
/* ------------------------------------------------------------------ */

function Header({
  query,
  setQuery,
  totalTopics,
  onOpenTopics,
  onOpenNotes,
  onLogoClick,
  isHome,
}: {
  query: string;
  setQuery: (v: string) => void;
  totalTopics: number;
  onOpenTopics: () => void;
  onOpenNotes: () => void;
  onLogoClick: () => void;
  isHome: boolean;
}) {
  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
      <div className="max-w-[1600px] mx-auto px-3 sm:px-6 py-3 flex items-center gap-2 sm:gap-4">
        {/* Mobile menu button */}
        <button
          onClick={onOpenTopics}
          className="lg:hidden p-2 -ml-1 rounded-md text-slate-600 hover:bg-slate-100 flex-shrink-0"
          aria-label="Open topics menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <button
          onClick={onLogoClick}
          className="flex items-center gap-2 flex-shrink-0 hover:opacity-80 transition-opacity rounded-md -ml-1 px-1 py-0.5"
          aria-label="Go to home page"
        >
          <div className="w-8 h-8 rounded-md bg-slate-900 text-white flex items-center justify-center">
            <Heart className="w-4 h-4 fill-white" />
          </div>
          <div className="hidden sm:block text-left">
            <div className="text-sm font-semibold text-slate-900 leading-tight">Clinical Handbook</div>
            <div className="text-[10px] text-slate-500 leading-tight">
              {isHome ? 'Personal medical reference' : `${totalTopics} topics`}
            </div>
          </div>
        </button>

        <div className="flex-1 max-w-xl relative min-w-0">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search topics and text…"
            aria-label="Search topics"
            className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-300 focus:bg-white placeholder:text-slate-400"
          />
        </div>

        {/* Mobile notes button */}
        <button
          onClick={onOpenNotes}
          className="lg:hidden p-2 rounded-md text-slate-600 hover:bg-slate-100 flex-shrink-0"
          aria-label="Open notes"
        >
          <StickyNote className="w-5 h-5" />
        </button>
      </div>
    </header>
  );
}

/* ------------------------------------------------------------------ */
/* ENTRY HEADER                                                        */
/* ------------------------------------------------------------------ */

function EntryHeader({
  entry,
  mode,
  setMode,
  bookmarked,
  setBookmarked,
  hasQuiz,
}: {
  entry: ClinicalEntry;
  mode: EntryMode;
  setMode: (m: EntryMode) => void;
  bookmarked: boolean;
  setBookmarked: () => void;
  hasQuiz: boolean;
}) {
  const acuity = ACUITY_META[entry.acuity] ?? ACUITY_META.ROUTINE;
  return (
    <div className="border-b border-slate-200 bg-gradient-to-b from-slate-50 to-white px-4 sm:px-8 py-4 sm:py-5">
      <div className="flex items-center gap-2 text-[11px] text-slate-500 mb-2 flex-wrap">
        <span className="font-medium uppercase tracking-wider">{entry.system}</span>
        {entry.subSystem && (
          <>
            <ChevronRight className="w-3 h-3" />
            <span>{entry.subSystem}</span>
          </>
        )}
      </div>
      <div className="flex items-start justify-between gap-3 sm:gap-4 flex-wrap">
        <div className="flex-1 min-w-0">
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-slate-900 leading-tight">
            {entry.title}
          </h1>
          <p className={`mt-2 text-sm leading-relaxed ${entry.oneLiner ? 'text-slate-600' : 'text-slate-400 italic'}`}>
            {entry.oneLiner || 'No one-line summary for this topic yet.'}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <span className={`text-[11px] px-2.5 py-1 rounded-md border font-semibold ${acuity.className}`}>
            {acuity.label}
          </span>
          <button
            onClick={setBookmarked}
            aria-pressed={bookmarked}
            className={`p-2 rounded-md border transition-colors ${
              bookmarked
                ? 'bg-amber-50 border-amber-300 text-amber-600'
                : 'bg-white border-slate-200 text-slate-400 hover:text-slate-600 hover:bg-slate-50'
            }`}
            aria-label={bookmarked ? 'Remove bookmark' : 'Bookmark this topic'}
          >
            <Bookmark className={`w-4 h-4 ${bookmarked ? 'fill-amber-500' : ''}`} />
          </button>
        </div>
      </div>

      <div className="mt-4 flex items-center gap-2">
        <ModeToggle mode={mode} setMode={setMode} hasQuiz={hasQuiz} />
      </div>
    </div>
  );
}

function ModeToggle({
  mode,
  setMode,
  hasQuiz,
}: {
  mode: EntryMode;
  setMode: (m: EntryMode) => void;
  hasQuiz: boolean;
}) {
  const options: { value: EntryMode; icon: React.ComponentType<{ className?: string }>; label: string; hint: string }[] = [
    { value: 'WARD', icon: Hospital, label: 'Ward', hint: '· scannable' },
    { value: 'STUDY', icon: GraduationCap, label: 'Study', hint: '· deep' },
    ...(hasQuiz ? [{ value: 'QUIZ' as EntryMode, icon: HelpCircle, label: 'Quiz', hint: '· practice' }] : []),
  ];
  return (
    <div
      role="tablist"
      aria-label="Entry mode"
      className="inline-flex p-0.5 rounded-md bg-slate-100 border border-slate-200 text-xs font-medium w-full sm:w-auto"
    >
      {options.map(({ value, icon: Icon, label, hint }) => (
        <button
          key={value}
          role="tab"
          aria-selected={mode === value}
          onClick={() => setMode(value)}
          className={`flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-sm transition-colors flex-1 sm:flex-initial ${
            mode === value
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          <Icon className="w-3.5 h-3.5" />
          <span>{label}</span>
          <span className="hidden sm:inline text-[10px] text-slate-400 font-normal">{hint}</span>
        </button>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* ENTRY BODY                                                          */
/* ------------------------------------------------------------------ */

function EntryBody({
  entry,
  sectionMeta,
}: {
  entry: ClinicalEntry;
  sectionMeta: SectionMeta[];
}) {
  const resolved = useMemo(() => resolveSections(entry.sections ?? {}, sectionMeta), [entry, sectionMeta]);
  const present = resolved.filter(s => s.content).length;
  const metadata = entry.metadata;

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      {resolved.map(({ meta, content }) => {
        const Icon = ICONS[meta.iconName] || Stethoscope;

        if (!content) {
          return (
            <section
              key={meta.name}
              className="rounded-lg border border-dashed border-slate-200 bg-slate-50/40 p-4 sm:p-5"
            >
              <div className="flex items-center gap-2">
                <Icon className="w-4 h-4 text-slate-300" />
                <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
                  {meta.name}
                </h2>
              </div>
              <p className="mt-2 text-xs text-slate-400">
                Not written for this entry yet — check the source guideline or ask a senior.
              </p>
            </section>
          );
        }

        const cardBorder = meta.borderClass || 'border-slate-200';
        const cardBg = meta.bgClass || 'bg-white';
        return (
          <section
            key={meta.name}
            className={`rounded-lg border p-4 sm:p-5 ${cardBorder} ${cardBg}`}
          >
            <div className="flex items-center gap-2 mb-3">
              <Icon className={`w-4 h-4 ${meta.accent}`} />
              <h2 className={`text-sm font-semibold uppercase tracking-wider ${meta.accent}`}>
                {meta.name}
              </h2>
            </div>
            <div className="prose-clinical">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
            </div>
          </section>
        );
      })}

      <div className="pt-4 border-t border-slate-100 text-center">
        <p className="text-[11px] text-slate-400">
          {present} of {resolved.length} sections ·{' '}
          {entry.metadata?.mode === 'STUDY' ? 'Study mode' : 'Ward mode'}
          {metadata?.model ? ` · Generated by ${metadata.model}` : ''}
          {metadata?.tokensUsed?.total_tokens
            ? ` · ${metadata.tokensUsed.total_tokens.toLocaleString()} tokens`
            : ''}
          {metadata?.generatedAt ? ` · ${metadata.generatedAt.slice(0, 10)}` : ''}
        </p>
        <p className="text-[11px] text-slate-400 mt-1">
          Always verify dosing and protocols against local guidelines. AI-generated content may contain errors.
        </p>
      </div>
    </div>
  );
}
