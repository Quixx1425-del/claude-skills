import '@fontsource-variable/archivo/wdth.css';
import '@fontsource-variable/dm-sans/index.css';
import '@fontsource-variable/fraunces/index.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-600.css';
import './styles.css';
import gsap from 'gsap';
import { createRoot } from 'react-dom/client';
import { App } from './App';

// Kamerafahrten dauern gleich lang, auch wenn ein Gerät nur wenige Bilder pro Sekunde schafft.
gsap.ticker.lagSmoothing(0);

createRoot(document.getElementById('root')!).render(<App />);

// Nur im Entwicklungsmodus: Zugriff auf die Stores für automatische Browsertests.
if (import.meta.env.DEV) {
  void Promise.all([import('./store/game'), import('./store/ui'), import('./store/settings')]).then(([g, u, s]) => Object.assign(window, { __game: g.useGame, __ui: u.useUi, __settings: s.useSettings }));
}
