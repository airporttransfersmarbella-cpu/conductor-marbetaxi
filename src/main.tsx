import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import UpdateGate from './components/UpdateGate';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    <UpdateGate />
  </StrictMode>
);
