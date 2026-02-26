export default function ScoreBar({ score, showLabel = true }) {
  const pct = Math.round((score ?? 0) * 100)

  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-2 bg-gray-800 rounded-full overflow-hidden">
        <div
          className="h-full bg-yellow-400 rounded-full transition-all"
          style={{ width: `${pct}%` }}
        />
      </div>
      {showLabel && (
        <span className="text-xs font-mono text-yellow-400 w-8 text-right">
          {pct}
        </span>
      )}
    </div>
  )
}
