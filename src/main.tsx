import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import './index.css';
import { AppProvider } from './state/AppContext';
import { seedDatabase } from './data/seed';

async function bootstrap() {
  try {
    await seedDatabase();
  } catch (error) {
    console.error('LANTERN could not seed sample data', error);
  }

  const container = document.getElementById('root');
  if (!container) throw new Error('Root element missing');

  ReactDOM.createRoot(container).render(
    <React.StrictMode>
      <AppProvider>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </AppProvider>
    </React.StrictMode>,
  );

  registerSW({ immediate: true });
}

void bootstrap();
