import { NavLink, Outlet } from 'react-router-dom'

export default function Layout() {
  const linkClass = ({ isActive }) =>
    `px-4 py-2 text-sm font-medium rounded transition-colors ${
      isActive
        ? 'text-yellow-400 bg-gray-800'
        : 'text-gray-400 hover:text-gray-100 hover:bg-gray-800'
    }`

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100">
      <nav className="border-b border-gray-800 bg-gray-900">
        <div className="max-w-7xl mx-auto px-4 flex items-center gap-1 h-14">
          <span className="text-yellow-400 font-bold text-lg mr-6 tracking-tight">
            HD2 Optimizer
          </span>
          <NavLink to="/" end className={linkClass}>
            Loadout Builder
          </NavLink>
          <NavLink to="/leaderboard" className={linkClass}>
            Leaderboard
          </NavLink>
          <NavLink to="/enemies" className={linkClass}>
            Enemy Roster
          </NavLink>
        </div>
      </nav>
      <main className="max-w-7xl mx-auto px-4 py-8">
        <Outlet />
      </main>
    </div>
  )
}
