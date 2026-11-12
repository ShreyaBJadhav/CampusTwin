import { Building2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { CampusNavigation } from './CampusNavigation'

interface RoutePageFrameProps {
  title: string
  kicker: string
  children: ReactNode
}

export function RoutePageFrame({ title, kicker, children }: RoutePageFrameProps) {
  return (
    <div className="app-shell">
      <header className="topbar">
        <Link className="brand" to="/overview">
          <span className="brand-mark"><Building2 size={16} /></span>
          <span className="brand-name">CAMPUS<span>TWIN</span></span>
          <span className="brand-divider" />
          <span className="brand-project">ROOM DIRECTORY</span>
        </Link>
        <div className="topbar-right">
          <span className="model-state"><i />CONNECTED API</span>
        </div>
      </header>

      <div className="workspace-heading route-heading">
        <div className="workspace-title">
          <p className="title-kicker"><span>●</span> CAMPUS TWIN <span>/</span> {kicker}</p>
          <h1>{title}</h1>
        </div>
      </div>

      <section className="main-grid route-main-grid">
        <CampusNavigation activeItem="overview" onNavigate={() => undefined} showWorkspaceSections={false} />
        {children}
      </section>

      <footer className="app-footer">
        <span>CAMPUS TWIN <b>/</b> ROOM DIRECTORY</span>
        <span>LIVE DATA VIEW</span>
      </footer>
    </div>
  )
}
