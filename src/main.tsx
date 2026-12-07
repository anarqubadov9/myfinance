
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { db } from './db/database';
import { initializeDatabase } from './db/initialize';

import App from './App';

import './index.css';

const rootElement =
  document.getElementById('root');

if (!rootElement) {
  throw new Error(
    'Application root element was not found.',
  );
}

const root = createRoot(rootElement);

root.render(
  <div className="mf-startup">
    <strong>MyFinance</strong>
  </div>,
);

async function startApplication() {
  try {
    await db.open();

    await initializeDatabase();

    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  } catch (reason) {
    console.error(
      'MyFinance startup error:',
      reason,
    );

    root.render(
      <div className="mf-startup-error">
        <h1>MyFinance</h1>

        <strong>
          Tətbiq açıla bilmədi
        </strong>

        <p>
          The application could not start.
        </p>

        <p>
          {reason instanceof Error
            ? reason.message
            : 'Unexpected database error.'}
        </p>

        <button
          type="button"
          onClick={() => {
            window.location.reload();
          }}
        >
          Yenidən yoxla / Retry
        </button>
      </div>,
    );
  }
}

void startApplication();
