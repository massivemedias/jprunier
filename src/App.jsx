import { lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useParams } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import { LanguageProvider } from './context/LanguageContext';
import Header from './components/Header';
import Footer from './components/Footer';
import ScrollToTop from './components/ScrollToTop';
import SEO from './components/SEO';
import Home from './pages/Home';
import Services from './pages/Services';
import Contact from './pages/Contact';
import News from './pages/News';
import './styles/global.css';

// Visual editor ("Mon site") at /admin, full Sanity Studio at /admin/studio.
// Both are loaded only when visited.
const EditorPage = lazy(() => import('./editor/EditorPage'));
const StudioPage = lazy(() => import('./studio/StudioPage'));

function ServiceRedirect() {
  const { serviceId } = useParams();
  return <Navigate to={`/services#${serviceId}`} replace />;
}

function App() {
  if (typeof window !== 'undefined' && window.location.pathname.startsWith('/admin')) {
    const studio = window.location.pathname.startsWith('/admin/studio');
    return (
      <Suspense
        fallback={
          <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#0b1926', color: '#8b9aaa', fontFamily: 'system-ui' }}>
            Chargement de l’éditeur…
          </div>
        }
      >
        {studio ? <StudioPage /> : <EditorPage />}
      </Suspense>
    );
  }

  return (
    <HelmetProvider>
      <LanguageProvider>
        <Router>
          <SEO />
          <div className="app">
            <Header />
            <ScrollToTop />
            <main className="main-content">
              <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/services" element={<Services />} />
                <Route path="/services/:serviceId" element={<ServiceRedirect />} />
                <Route path="/contact" element={<Contact />} />
                <Route path="/news" element={<News />} />
              </Routes>
            </main>
            <Footer />
          </div>
        </Router>
      </LanguageProvider>
    </HelmetProvider>
  );
}

export default App;
