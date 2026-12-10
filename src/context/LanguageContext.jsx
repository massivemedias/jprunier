import { createContext, useContext, useEffect, useState, useMemo, Fragment } from 'react';

import contentEn from '../data/content.json';
import contentFr from '../data/content-fr.json';
import testimonialsEn from '../data/testimonials.json';
import testimonialsFr from '../data/testimonials-fr.json';
import newsEn from '../data/news.json';
import newsFr from '../data/news-fr.json';
import { uiStrings } from '../data/ui-strings';
import { fetchLiveContent, applyOverrides } from '../lib/sanity';
import { uiFromDoc, menuFromDocs } from '../cms/model';
import { getBridge, applyPageDocsMarked, uiMarked } from '../cms/visual';

/* Inside the visual editor (/admin), the site reads the editor's working copy. */
const bridge = getBridge();

const LanguageContext = createContext();

/* Detect language: explicit choice (localStorage) > browser language > 'en' */
function detectInitialLanguage() {
  if (typeof window === 'undefined') return 'en';
  const stored = localStorage.getItem('jprunier-lang');
  if (stored === 'en' || stored === 'fr') return stored;

  const candidates = [
    ...(navigator.languages || []),
    navigator.language,
    navigator.userLanguage,
  ].filter(Boolean);

  for (const lang of candidates) {
    if (lang.toLowerCase().startsWith('fr')) return 'fr';
    if (lang.toLowerCase().startsWith('en')) return 'en';
  }
  return 'en';
}

export function LanguageProvider({ children }) {
  const [language, setLanguage] = useState(() => (bridge ? bridge.lang : detectInitialLanguage()));
  // Sanity overrides — null until the first fetch resolves. Rendering the
  // page with the baked JSON first avoids a loading flash; the Sanity values
  // swap in once the fetch completes (usually <300ms from the CDN).
  const [overrides, setOverrides] = useState(() => (bridge ? bridge.overrides() : null));
  // Visual editor: a new version remounts the page with the latest changes
  const [version, setVersion] = useState(() => (bridge ? bridge.version : 0));

  useEffect(() => {
    if (bridge) {
      return bridge.subscribe((next) => {
        setLanguage(next.lang);
        setOverrides(next.overrides);
        setVersion(next.version);
      });
    }
    let cancelled = false;
    fetchLiveContent().then((data) => {
      if (!cancelled && data) setOverrides(data);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const changeLang = (lang) => {
    if (bridge) return bridge.setLang(lang);
    setLanguage(lang);
    localStorage.setItem('jprunier-lang', lang);
  };

  const value = useMemo(() => ({
    language,
    setLanguage: changeLang,
    overrides,
    editing: !!bridge,
  }), [language, overrides]);

  return (
    <LanguageContext.Provider value={value}>
      <Fragment key={version}>{children}</Fragment>
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}

export function useContent() {
  const { language, overrides } = useLanguage();
  return useMemo(() => {
    const baseContent = language === 'fr' ? contentFr : contentEn;
    const content = bridge
      ? applyPageDocsMarked(applyOverrides(baseContent, overrides && { ...overrides, pages: null }, language), overrides?.pages, language, bridge)
      : applyOverrides(baseContent, overrides, language);
    return {
      content,
      testimonials: language === 'fr' ? testimonialsFr : testimonialsEn,
      news: language === 'fr' ? newsFr : newsEn,
    };
  }, [language, overrides]);
}

export function useT() {
  const { language, overrides } = useLanguage();
  if (bridge) {
    return (key) =>
      uiMarked(overrides?.pages, key, language, bridge) || uiStrings[language]?.[key] || uiStrings.en[key] || key;
  }
  return (key) =>
    uiFromDoc(overrides?.pages, key, language) || uiStrings[language]?.[key] || uiStrings.en[key] || key;
}

/** Ordered ids of the visible top menu entries ("services", "news"). */
export function useMenu() {
  const { overrides } = useLanguage();
  return useMemo(() => menuFromDocs(overrides?.pages), [overrides]);
}
