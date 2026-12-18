import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';

// No StrictMode: it starts effects twice in development, which would open the camera twice.
createRoot(document.getElementById('root')).render(<App />);
