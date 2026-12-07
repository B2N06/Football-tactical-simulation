import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './styles/app.css'
import './styles/team-analysis.css'
import './styles/minimal-theme.css'
import './styles/mossnyx-theme.css'
import { applyFootballTheme, readSavedTheme } from './components/GalleryChrome'
import { createBrowserApi } from './platform/browserApi'

class AppErrorBoundary extends React.Component<{ children: React.ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null }
  static getDerivedStateFromError(error: Error) {
    return { error }
  }
  render() {
    if (this.state.error) {
      return (
        <main className="panel" style={{ maxWidth: 560, margin: '64px auto', padding: 28 }}>
          <span className="eyebrow">WORKBENCH RECOVERY</span>
          <h2>工作台遇到意外错误</h2>
          <p>{this.state.error.message || '界面渲染出现异常，可点击下方按钮恢复。'}</p>
          <button type="button" className="primary" onClick={() => window.location.reload()}>重新载入工作台</button>
        </main>
      )
    }
    return this.props.children
  }
}

if (!window.footballApi) window.footballApi = createBrowserApi()
applyFootballTheme(readSavedTheme())

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </React.StrictMode>,
)
