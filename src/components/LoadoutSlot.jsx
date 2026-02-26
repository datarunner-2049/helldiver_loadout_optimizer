import ScoreBar from './ScoreBar.jsx'

export default function LoadoutSlot({ label, weapons, selected, onSelect, recommendations }) {
  const filtered = weapons.filter((w) => {
    if (label === 'Primary') return w.type === 'primary'
    if (label === 'Support') return w.type === 'support'
    if (label === 'Throwable') return w.type === 'throwable' || w.type === 'grenade'
    return true
  })

  const current = filtered.find((w) => w.id === selected)

  return (
    <div className="bg-gray-900 rounded-xl p-5 flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold text-gray-400 uppercase tracking-wider">
          {label}
        </span>
        {current && (
          <button
            onClick={() => onSelect(null)}
            className="text-xs text-gray-600 hover:text-gray-400 transition-colors"
          >
            Clear
          </button>
        )}
      </div>

      <select
        value={selected ?? ''}
        onChange={(e) => onSelect(e.target.value ? Number(e.target.value) : null)}
        className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-100 focus:outline-none focus:border-yellow-400"
      >
        <option value="">— Select weapon —</option>
        {filtered.map((w) => (
          <option key={w.id} value={w.id}>
            {w.name}
          </option>
        ))}
      </select>

      {!current && recommendations && recommendations.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-xs text-gray-500 uppercase tracking-wide">Recommendations</p>
          {recommendations.map((rec) => (
            <div
              key={rec.weapon.id}
              className="flex items-center gap-3 bg-gray-800 rounded-lg px-3 py-2 cursor-pointer hover:bg-gray-700 transition-colors"
              onClick={() => onSelect(rec.weapon.id)}
            >
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-100 truncate">{rec.weapon.name}</p>
                <p className="text-xs text-gray-500">{rec.weapon.subtype ?? rec.weapon.type}</p>
              </div>
              <div className="w-24 flex-shrink-0">
                <ScoreBar score={rec.gapScore} />
              </div>
            </div>
          ))}
        </div>
      )}

      {current && (
        <div className="text-sm text-gray-300">
          <p className="font-medium">{current.name}</p>
          <p className="text-gray-500 text-xs">{current.subtype ?? current.type}</p>
        </div>
      )}
    </div>
  )
}
