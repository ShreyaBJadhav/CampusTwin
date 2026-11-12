import { Activity, Building2, CircleHelp, DoorOpen, LayoutDashboard, SlidersHorizontal } from 'lucide-react'
import { NavLink } from 'react-router-dom'

type CampusNavItem = 'overview' | 'buildings' | 'utilization' | 'simulation'

interface CampusNavigationProps {
  activeItem: CampusNavItem
  onNavigate: (item: CampusNavItem) => void
  showWorkspaceSections?: boolean
}

const pages = [
  { path: '/overview', label: 'Overview', icon: LayoutDashboard },
  { path: '/rooms', label: 'Rooms', icon: DoorOpen },
  { path: '/about', label: 'About', icon: CircleHelp },
]

const items: Array<{ id: CampusNavItem; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Campus Overview', icon: LayoutDashboard },
  { id: 'buildings', label: 'Buildings', icon: Building2 },
  { id: 'utilization', label: 'Room Utilization', icon: Activity },
  { id: 'simulation', label: 'Simulation', icon: SlidersHorizontal },
]

export function CampusNavigation({ activeItem, onNavigate, showWorkspaceSections = true }: CampusNavigationProps) {
  return (
    <nav className="campus-navigation" aria-label="Campus navigation">
      <p className="campus-navigation__title">PAGES</p>
      {pages.map(({ path, label, icon: Icon }) => (
        <NavLink key={path} to={path} end className={({ isActive }) => `campus-navigation__item${isActive ? ' is-active' : ''}`}>
          <Icon size={16} strokeWidth={1.8} /><span>{label}</span>
        </NavLink>
      ))}
      {showWorkspaceSections && (
        <>
          <p className="campus-navigation__title campus-navigation__title--workspace">WORKSPACE</p>
          {items.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" className={`campus-navigation__item${activeItem === id ? ' is-active' : ''}`} aria-current={activeItem === id ? 'page' : undefined} onClick={() => onNavigate(id)}>
              <Icon size={16} strokeWidth={1.8} /><span>{label}</span>
            </button>
          ))}
        </>
      )}
      <div className="campus-navigation__footer"><span className="nav-status-dot" />DIGITAL TWIN<br />MODEL READY</div>
    </nav>
  )
}
