import { useNavigate } from 'react-router-dom'
import ScoreBar from './ScoreBar.jsx'

export default function WeaponRow({ weapon, score, rank }) {
  const navigate = useNavigate()
  const traits = weapon.traits ? weapon.traits.split(',').map((t) => t.trim()).filter(Boolean) : []

  return (
    <tr
      className="border-b border-gray-800 hover:bg-gray-900 cursor-pointer transition-colors"
      onClick={() => navigate(`/weapons/${weapon.id}`)}
    >
      <td className="py-3 px-4 text-gray-500 text-sm w-10">{rank}</td>
      <td className="py-3 px-4">
        <span className="font-medium text-gray-100">{weapon.name}</span>
      </td>
      <td className="py-3 px-4 text-gray-400 text-sm">{weapon.type}</td>
      <td className="py-3 px-4 text-gray-400 text-sm">{weapon.subtype ?? '—'}</td>
      <td className="py-3 px-4 text-gray-400 text-sm">
        {weapon.ap_direct != null ? `AP ${weapon.ap_direct}` : '—'}
      </td>
      <td className="py-3 px-4">
        <div className="flex flex-wrap gap-1">
          {traits.map((t) => (
            <span
              key={t}
              className="px-2 py-0.5 bg-gray-800 text-gray-300 text-xs rounded"
            >
              {t}
            </span>
          ))}
        </div>
      </td>
      <td className="py-3 px-4 w-40">
        <ScoreBar score={score} />
      </td>
    </tr>
  )
}
