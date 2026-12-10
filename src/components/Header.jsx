import { useState, useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, X, ChevronDown } from 'lucide-react';
import { useContent, useLanguage, useT, useMenu } from '../context/LanguageContext';
import './Header.css';

export default function Header() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [servicesOpen, setServicesOpen] = useState(false);
  const { content } = useContent();
  const { language, setLanguage } = useLanguage();
  const t = useT();
  const menu = useMenu();
  const location = useLocation();
  const servicesRef = useRef(null);

  const closeMobileMenu = () => { setMobileMenuOpen(false); setServicesOpen(false); };

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
    setServicesOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', 'dark');
  }, []);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (servicesRef.current && !servicesRef.current.contains(e.target)) {
        setServicesOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const isActive = (path) => location.pathname === path;
  const isServicesActive = location.pathname.startsWith('/services');

  return (
    <header className={`header ${scrolled ? 'header-scrolled' : ''}`}>
      <div className="container">
        <div className="header-content">
          <Link to="/" className="logo" onClick={() => { closeMobileMenu(); window.scrollTo(0, 0); }}>
            <span className="logo-text">JPrunier</span>
            <span className="logo-subtitle">AI-AV</span>
          </Link>

          <nav className={`nav ${mobileMenuOpen ? 'nav-open' : ''}`}>
            {/* Menu entries, in the order chosen in the editor */}
            {menu.map((id) => {
              if (id === 'services') return (
                <div
                  key="services"
                  className={`nav-dropdown ${isServicesActive ? 'nav-active' : ''}`}
                  ref={servicesRef}
                  onMouseEnter={() => setServicesOpen(true)}
                  onMouseLeave={() => setServicesOpen(false)}
                >
                  <Link
                    to="/services"
                    className={`nav-link nav-dropdown-trigger ${isServicesActive ? 'nav-active' : ''}`}
                    onClick={(e) => {
                      // On mobile, toggle dropdown instead of navigating
                      if (window.innerWidth <= 768) {
                        e.preventDefault();
                        setServicesOpen(!servicesOpen);
                      } else {
                        closeMobileMenu();
                      }
                    }}
                  >
                    {t('nav.services')}
                  </Link>
                  <div className={`dropdown-menu ${servicesOpen ? 'dropdown-menu-open' : ''}`}>
                    {content.services.main_services.map((service) => (
                      <Link
                        key={service.id}
                        to={`/services#${service.id}`}
                        className="dropdown-item"
                        onClick={closeMobileMenu}
                      >
                        {service.title}
                      </Link>
                    ))}
                  </div>
                </div>
              );
              if (id === 'news') return (
                <Link
                  key="news"
                  to="/news"
                  className={`nav-link ${isActive('/news') ? 'nav-active' : ''}`}
                  onClick={closeMobileMenu}
                >
                  {t('nav.news')}
                </Link>
              );
              return null;
            })}

            {/* Mobile-only: CTA + lang toggle */}
            <div className="mobile-nav-extras">
              <Link to="/contact" className="mobile-cta" onClick={closeMobileMenu}>
                {t('nav.schedule')}
              </Link>
              <div className="mobile-controls">
                <div className="lang-pill">
                  <button
                    className={`lang-option ${language === 'fr' ? 'lang-active' : ''}`}
                    onClick={() => setLanguage('fr')}
                  >
                    FR
                  </button>
                  <button
                    className={`lang-option ${language === 'en' ? 'lang-active' : ''}`}
                    onClick={() => setLanguage('en')}
                  >
                    EN
                  </button>
                </div>
              </div>
            </div>
          </nav>

          <div className="header-right">
            <div className="lang-pill">
              <button
                className={`lang-option ${language === 'fr' ? 'lang-active' : ''}`}
                onClick={() => setLanguage('fr')}
              >
                FR
              </button>
              <button
                className={`lang-option ${language === 'en' ? 'lang-active' : ''}`}
                onClick={() => setLanguage('en')}
              >
                EN
              </button>
            </div>

            <Link to="/contact" className="header-cta" onClick={closeMobileMenu}>
              {t('nav.schedule')}
            </Link>
          </div>

          <button
            className="mobile-menu-toggle"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Toggle mobile menu"
          >
            {mobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>
      </div>
    </header>
  );
}
