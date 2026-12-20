import { useCallback, useEffect, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { BrandMark } from '@/src/components/BrandMark';
import { useSettingsStore } from '@/src/store/settings';
import { cn } from '@/src/utils/cn';
import { SaveStatus } from './components/SaveStatus';
import { Sidebar } from './components/Sidebar';
import { AppearanceSection } from './sections/AppearanceSection';
import { EnginesSection } from './sections/EnginesSection';
import { ShortcutsSection } from './sections/ShortcutsSection';
import { SitesSection } from './sections/SitesSection';
import { PdfSection } from './sections/PdfSection';
import { YoutubeSection } from './sections/YoutubeSection';
import { ImageSection } from './sections/ImageSection';
import { SECTION_META, isSectionId, type SectionId } from './sections';

function readHashSection(): SectionId {
  const hash = window.location.hash.replace(/^#\/?/, '');
  return isSectionId(hash) ? hash : 'engines';
}

const SECTION_COMPONENTS: Record<SectionId, () => JSX.Element> = {
  engines: EnginesSection,
  appearance: AppearanceSection,
  shortcuts: ShortcutsSection,
  sites: SitesSection,
  pdf: PdfSection,
  youtube: YoutubeSection,
  image: ImageSection,
};

export function App() {
  const hydrate = useSettingsStore((state) => state.hydrate);
  const hydrated = useSettingsStore((state) => state.hydrated);
  const [active, setActive] = useState<SectionId>(readHashSection);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => {
    const onHashChange = () => setActive(readHashSection());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const selectSection = useCallback((section: SectionId) => {
    setActive(section);
    window.history.replaceState(null, '', `#${section}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  if (!hydrated) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#f5f5f2] text-slate-500">
        <BrandMark size="lg" />
        <LoaderCircle size={18} className="mt-5 animate-spin text-indigo-500" />
        <p className="mt-3 text-xs">正在读取本机配置…</p>
      </div>
    );
  }

  const activeMeta = SECTION_META.find((section) => section.id === active) ?? SECTION_META[0]!;
  const activeIndex = SECTION_META.findIndex((section) => section.id === active);
  const ActiveSection = SECTION_COMPONENTS[active];

  return (
    <div className="min-h-screen bg-[#f5f5f2] text-slate-900">
      <div className="mx-auto flex min-h-screen max-w-[1440px]">
        <Sidebar active={active} onSelect={selectSection} />
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 border-b border-slate-200/70 bg-[#f5f5f2]/85 backdrop-blur-md">
            <div className="flex h-16 items-center justify-between gap-3 px-5 lg:px-10">
              <div className="flex items-center gap-2.5 lg:hidden">
                <BrandMark size="sm" />
                <span className="text-sm font-semibold tracking-tight">沉浸式翻译</span>
              </div>
              <div className="hidden text-[12px] font-medium text-slate-400 lg:block">
                设置 <span className="mx-1.5 text-slate-300">/</span>
                <span className="text-slate-700">{activeMeta.label}</span>
              </div>
              <SaveStatus />
            </div>
            <nav
              aria-label="设置分区（移动端）"
              className="flex gap-1 overflow-x-auto border-t border-slate-200/50 px-4 py-2 lg:hidden"
            >
              {SECTION_META.map((section) => {
                const Icon = section.icon;
                const selected = section.id === active;
                return (
                  <button
                    key={section.id}
                    type="button"
                    onClick={() => selectSection(section.id)}
                    aria-current={selected ? 'page' : undefined}
                    className={cn(
                      'inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
                      selected
                        ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-200'
                        : 'text-slate-500 hover:text-slate-800',
                    )}
                  >
                    <Icon size={13} />
                    {section.label}
                  </button>
                );
              })}
            </nav>
          </header>

          <main className="mx-auto w-full max-w-[1060px] flex-1 px-5 pb-16 pt-8 lg:px-10 lg:pt-10">
            <div className="mb-7 max-w-2xl">
              <div className="flex items-center gap-2 text-[10.5px] font-semibold uppercase tracking-[0.18em] text-indigo-500">
                <span className="h-px w-5 bg-indigo-300" />
                Section {activeIndex + 1} / {SECTION_META.length}
              </div>
              <h1 className="mt-2.5 text-[26px] font-semibold tracking-tight text-slate-900">
                {activeMeta.label}
              </h1>
              <p className="mt-2 text-sm leading-6 text-slate-500">{activeMeta.description}</p>
            </div>
            <ActiveSection />
          </main>
        </div>
      </div>
    </div>
  );
}
