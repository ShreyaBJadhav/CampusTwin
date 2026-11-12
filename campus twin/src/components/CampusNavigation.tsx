import { CircleHelp, DoorOpen, LayoutDashboard } from 'lucide-react'
import { NavLink } from 'react-router-dom'

const pages = [
  { path: '/overview', label: 'Overview', icon: LayoutDashboard },
  { path: '/rooms', label: 'Rooms', icon: DoorOpen },
  { path: '/about', label: 'About', icon: CircleHelp },
]

export function CampusNavigation() {
  return (
    <nav className="campus-navigation" aria-label="Campus navigation">
      {pages.map(({ path, label, icon: Icon }) => (
        <NavLink key={path} to={path} end className={({ isActive }) => `campus-navigation__item${isActive ? ' is-active' : ''}`}>
          <Icon size={16} strokeWidth={1.8} /><span>{label}</span>
        </NavLink>
      ))}
    </nav>
  )
}
