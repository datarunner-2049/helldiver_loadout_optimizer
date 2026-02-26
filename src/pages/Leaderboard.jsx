import { useState, useEffect } from 'react'
import { supabase } from '../lib/supabase.js'
import FactionTabs from '../components/FactionTabs.jsx'
import WeaponRow from '../components/WeaponRow.jsx'

export default function Leaderboard() {
  const [faction, setFaction] = useState('terminids')
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    supabase
      .from('weapon_faction_scores')
      .select('overall_score, weapons(id, name, type, subtype, ap_direct, traits)')
      .eq('faction', faction)
      .order('overall_score', { ascending: false })
      .then(({ data, error }) => {
        if (!error) setRows(data ?? [])
        setLoading(false)
      })
  }, [faction])

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Weapon Leaderboard</h1>
        <FactionTabs faction={faction} onChange={setFaction} />
      </div>

      {loading ? (
        <div className="text-gray-500 py-12 text-center">Loading…</div>
      ) : (
        <div className="bg-gray-900 rounded-xl overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="border-b border-gray-800">
                <th className="py-3 px-4 text-left text-xs text-gray-500 font-medium uppercase tracking-wider w-10">#</th>
                <th className="py-3 px-4 text-left text-xs text-gray-500 font-medium uppercase tracking-wider">Name</th>
                <th className="py-3 px-4 text-left text-xs text-gray-500 font-medium uppercase tracking-wider">Type</th>
                <th className="py-3 px-4 text-left text-xs text-gray-500 font-medium uppercase tracking-wider">Subtype</th>
                <th className="py-3 px-4 text-left text-xs text-gray-500 font-medium uppercase tracking-wider">AP</th>
                <th className="py-3 px-4 text-left text-xs text-gray-500 font-medium uppercase tracking-wider">Traits</th>
                <th className="py-3 px-4 text-left text-xs text-gray-500 font-medium uppercase tracking-wider w-40">Score</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <WeaponRow
                  key={row.weapons?.id ?? i}
                  weapon={row.weapons ?? {}}
                  score={row.overall_score}
                  rank={i + 1}
                />
              ))}
            </tbody>
          </table>
          {rows.length === 0 && (
            <p className="text-gray-500 text-center py-12">No data for this faction yet.</p>
          )}
        </div>
      )}
    </div>
  )
}
