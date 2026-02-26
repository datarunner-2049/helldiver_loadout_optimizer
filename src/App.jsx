import { BrowserRouter, Routes, Route } from 'react-router-dom'
import Layout from './components/Layout.jsx'
import LoadoutBuilder from './pages/LoadoutBuilder.jsx'
import Leaderboard from './pages/Leaderboard.jsx'
import WeaponDetail from './pages/WeaponDetail.jsx'
import EnemyRoster from './pages/EnemyRoster.jsx'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Layout />}>
          <Route index element={<LoadoutBuilder />} />
          <Route path="leaderboard" element={<Leaderboard />} />
          <Route path="weapons/:id" element={<WeaponDetail />} />
          <Route path="enemies" element={<EnemyRoster />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
