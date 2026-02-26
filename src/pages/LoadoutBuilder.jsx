import { useState, useEffect, useMemo } from 'react'
import { supabase } from '../lib/supabase.js'
import FactionTabs from '../components/FactionTabs.jsx'
import LoadoutSlot from '../components/LoadoutSlot.jsx'
import ScoreBar from '../components/ScoreBar.jsx'

const SLOTS = [
  { label: 'Primary', type: 'primary' },
  { label: 'Support', type: 'support' },
  { label: 'Throwable', type: 'throwable' },
]

// For each slot compute top-3 gap-filling recommendations
function computeRecommendations(slot, selectedIds, weapons, factionScores, effectiveness) {
  // Coverage per enemy from already-filled slots
  const filledIds = Object.entries(selectedIds)
    .filter(([lbl, id]) => lbl !== slot.label && id != null)
    .map(([, id]) => id)

  // Build map: enemyId → max score from filled weapons
  const filledCoverage = {}
  for (const row of effectiveness) {
    if (filledIds.includes(row.weapon_id)) {
      filledCoverage[row.enemy_id] = Math.max(filledCoverage[row.enemy_id] ?? 0, row.breakpoint_score ?? 0)
    }
  }

  // Candidates for this slot (filtered by type)
  const typeName = slot.type
  const candidates = weapons.filter((w) => {
    if (typeName === 'primary') return w.type === 'primary'
    if (typeName === 'support') return w.type === 'support'
    if (typeName === 'throwable') return w.type === 'throwable' || w.type === 'grenade'
    return true
  })

  // Score each candidate by how much it improves coverage of gap enemies
  const scored = candidates.map((weapon) => {
    const weaponEff = effectiveness.filter((r) => r.weapon_id === weapon.id)
    let totalGain = 0
    let count = 0
    for (const row of weaponEff) {
      const current = filledCoverage[row.enemy_id] ?? 0
      const gain = Math.max(0, (row.breakpoint_score ?? 0) - current)
      totalGain += gain
      count++
    }
    const gapScore = count > 0 ? totalGain / count : 0
    return { weapon, gapScore }
  })

  scored.sort((a, b) => b.gapScore - a.gapScore)
  return scored.slice(0, 3)
}

// Combined faction score from selected weapons
function computeLoadoutScore(selectedIds, effectiveness, enemies) {
  const ids = Object.values(selectedIds).filter(Boolean)
  if (ids.length === 0) return null

  const enemyMap = {}
  for (const e of enemies) enemyMap[e.id] = e

  const covered = {}
  for (const row of effectiveness) {
    if (ids.includes(row.weapon_id)) {
      covered[row.enemy_id] = Math.max(covered[row.enemy_id] ?? 0, row.breakpoint_score ?? 0)
    }
  }

  let weightedSum = 0
  let totalWeight = 0
  for (const enemy of enemies) {
    const w = enemy.encounter_weight ?? 1
    const score = covered[enemy.id] ?? 0
    weightedSum += w * score
    totalWeight += w
  }
  return totalWeight > 0 ? weightedSum / totalWeight : 0
}

export default function LoadoutBuilder() {
  const [faction, setFaction] = useState('terminids')
  const [weapons, setWeapons] = useState([])
  const [enemies, setEnemies] = useState([])
  const [effectiveness, setEffectiveness] = useState([])
  const [selected, setSelected] = useState({ Primary: null, Support: null, Throwable: null })
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    setSelected({ Primary: null, Support: null, Throwable: null })

    Promise.all([
      supabase
        .from('weapon_faction_scores')
        .select('weapon_id, overall_score, weapons(id, name, type, subtype)')
        .eq('faction', faction),
      supabase
        .from('enemies')
        .select('id, name, encounter_weight')
        .eq('faction', faction),
    ]).then(async ([{ data: scores }, { data: enemyData }]) => {
      const weaponList = (scores ?? []).map((s) => s.weapons).filter(Boolean)
      const weaponIds = weaponList.map((w) => w.id)

      setWeapons(weaponList)
      setEnemies(enemyData ?? [])

      if (weaponIds.length === 0) {
        setEffectiveness([])
        setLoading(false)
        return
      }

      const { data: eff } = await supabase
        .from('weapon_effectiveness')
        .select('weapon_id, enemy_id, breakpoint_score')
        .in('weapon_id', weaponIds)

      setEffectiveness(eff ?? [])
      setLoading(false)
    })
  }, [faction])

  const recommendations = useMemo(() => {
    if (loading) return {}
    return Object.fromEntries(
      SLOTS.map((slot) => [
        slot.label,
        selected[slot.label] == null
          ? computeRecommendations(slot, selected, weapons, null, effectiveness)
          : [],
      ])
    )
  }, [selected, weapons, effectiveness, loading])

  const loadoutScore = useMemo(
    () => computeLoadoutScore(selected, effectiveness, enemies),
    [selected, effectiveness, enemies]
  )

  const handleSelect = (slotLabel, weaponId) => {
    setSelected((prev) => ({ ...prev, [slotLabel]: weaponId ? Number(weaponId) : null }))
  }

  return (
    <div className="flex flex-col gap-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Loadout Builder</h1>
        <FactionTabs faction={faction} onChange={setFaction} />
      </div>

      {loading ? (
        <div className="text-gray-500 py-12 text-center">Loading…</div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {SLOTS.map((slot) => (
              <LoadoutSlot
                key={slot.label}
                label={slot.label}
                weapons={weapons}
                selected={selected[slot.label]}
                onSelect={(id) => handleSelect(slot.label, id)}
                recommendations={recommendations[slot.label]}
              />
            ))}
          </div>

          {loadoutScore != null && (
            <div className="bg-gray-900 rounded-xl p-5">
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm font-semibold text-gray-400 uppercase tracking-wider">
                  Combined Faction Score
                </span>
                <span className="text-yellow-400 font-mono text-sm">
                  {Math.round(loadoutScore * 100)} / 100
                </span>
              </div>
              <ScoreBar score={loadoutScore} showLabel={false} />
              <p className="text-xs text-gray-600 mt-3">
                Weighted average coverage across all {faction} enemies.
              </p>
            </div>
          )}

          {loadoutScore == null && (
            <div className="bg-gray-900 rounded-xl p-5 text-center text-gray-500 text-sm">
              Select weapons above to see your loadout's combined faction score.
            </div>
          )}
        </>
      )}
    </div>
  )
}
