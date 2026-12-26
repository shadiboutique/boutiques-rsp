import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {startTheme} from './lib/theme';
import './themes.css';

startTheme();

createRoot(document.getElementById('root')!).render(<App />);
