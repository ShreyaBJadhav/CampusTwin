import { ChevronLeft, ChevronRight, CircleHelp, DoorOpen, LayoutDashboard, Navigation, SlidersHorizontal } from 'lucide-react'
import { NavLink } from 'react-router-dom'

interface CampusNavigationProps {
  collapsed: boolean
  onToggle: () => void
}

const pages = [
  { path: '/campus', label: 'Campus', icon: LayoutDashboard },
  { path: '/simulation', label: 'Simulation', icon: SlidersHorizontal },
  { path: '/navigate', label: 'Navigate', icon: Navigation },
  { path: '/rooms', label: 'Rooms', icon: DoorOpen },
  { path: '/about', label: 'About', icon: CircleHelp },
]

export function CampusNavigation({ collapsed, onToggle }: CampusNavigationProps) {
  return (
    <nav className={`campus-navigation${collapsed ? ' is-collapsed' : ''}`} aria-label="Campus navigation">
      <button
        className="campus-navigation__toggle"
        type="button"
        onClick={onToggle}
        aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}
        aria-expanded={!collapsed}
        aria-controls="campus-navigation-items"
        title={collapsed ? 'Expand navigation' : 'Collapse navigation'}
      >
        {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
        <span>{collapsed ? 'Expand' : 'Collapse'}</span>
      </button>
      <div className="campus-navigation__items" id="campus-navigation-items">
        {pages.map(({ path, label, icon: Icon }) => (
          <NavLink
            key={path}
            to={path}
            end
            title={collapsed ? label : undefined}
            aria-label={label}
            className={({ isActive }) => `campus-navigation__item${isActive ? ' is-active' : ''}`}
          >
            <Icon size={16} strokeWidth={1.8} /><span>{label}</span>
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
