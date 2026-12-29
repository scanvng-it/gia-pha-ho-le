import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import './touch-feedback.css';

// iPhone: bật bộ cỡ chữ dễ đọc riêng cho iOS; Android giữ nguyên giao diện hiện tại.
if (/iPhone|iPod/i.test(navigator.userAgent)) {
  document.documentElement.classList.add('ios-readable');
}

// Register PWA Service Worker for installability on iOS / Android / Windows / Mac
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err) => {
      console.warn('SW registration skipped:', err);
    });
  });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
