import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'
ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>)

// A stale tab can ask for a build file that a newer deployment replaced; reload once to pick up the new build.
window.addEventListener('vite:preloadError', () => { if (!sessionStorage.getItem('pdip.reloaded')) { sessionStorage.setItem('pdip.reloaded', '1'); location.reload() } })
