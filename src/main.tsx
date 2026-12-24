import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import './theme-light.css';
import './responsive-polish.css';
import {applyTheme, getTheme} from './lib/theme';

applyTheme(getTheme());

createRoot(document.getElementById('root')!).render(<App />);
