const FACTIONS = [
  { id: 'terminids', label: 'Terminids' },
  { id: 'automatons', label: 'Automatons' },
  { id: 'illuminate', label: 'Illuminate' },
]

export default function FactionTabs({ faction, onChange }) {
  return (
    <div className="flex gap-1 p-1 bg-gray-900 rounded-lg w-fit">
      {FACTIONS.map((f) => (
        <button
          key={f.id}
          onClick={() => onChange(f.id)}
          className={`px-5 py-2 rounded-md text-sm font-medium transition-colors ${
            faction === f.id
              ? 'bg-yellow-400 text-gray-950'
              : 'text-gray-400 hover:text-gray-100'
          }`}
        >
          {f.label}
        </button>
      ))}
    </div>
  )
}
