import { useState, useEffect } from 'react'
import { supabase } from '../lib/supabase.js'
import FactionTabs from '../components/FactionTabs.jsx'
import { ARMOR_VALUES } from '../../pipeline/mechanics.js'

function HitZoneTable({ zones }) {
  if (!zones || zones.length === 0) return <p className="text-gray-600 text-sm px-4 pb-4">No hit zone data.</p>

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-gray-950">
            <th className="py-2 px-4 text-left text-xs text-gray-500 font-medium uppercase tracking-wider">Zone</th>
            <th className="py-2 px-4 text-left text-xs text-gray-500 font-medium uppercase tracking-wider">Armor</th>
            <th className="py-2 px-4 text-left text-xs text-gray-500 font-medium uppercase tracking-wider">Durability</th>
            <th className="py-2 px-4 text-left text-xs text-gray-500 font-medium uppercase tracking-wider">% to Main</th>
            <th className="py-2 px-4 text-left text-xs text-gray-500 font-medium uppercase tracking-wider">Fatal</th>
            <th className="py-2 px-4 text-left text-xs text-gray-500 font-medium uppercase tracking-wider">Expl. Immune</th>
            <th className="py-2 px-4 text-left text-xs text-gray-500 font-medium uppercase tracking-wider">Weak Point</th>
          </tr>
        </thead>
        <tbody>
          {zones.map((zone, i) => {
            const armorInfo = ARMOR_VALUES[zone.armor_value]
            return (
              <tr key={i} className="border-t border-gray-800">
                <td className="py-2 px-4 text-gray-200">
                  {zone.zone ?? `Zone ${i + 1}`}
                  {zone.is_weak_point && (
                    <span className="ml-2 text-xs text-yellow-400">★</span>
                  )}
                </td>
                <td className="py-2 px-4 text-gray-400">
                  <span title={armorInfo?.description}>
                    {zone.armor_value} — {armorInfo?.label ?? '?'}
                  </span>
                </td>
                <td className="py-2 px-4 text-gray-400">
                  {zone.durability != null ? `${Math.round(zone.durability * 100)}%` : '—'}
                </td>
                <td className="py-2 px-4 text-gray-400">
                  {zone.main_health_pct != null ? `${Math.round(zone.main_health_pct * 100)}%` : '—'}
                </td>
                <td className="py-2 px-4">
                  {zone.is_fatal ? (
                    <span className="text-red-400">Yes</span>
                  ) : (
                    <span className="text-gray-600">No</span>
                  )}
                </td>
                <td className="py-2 px-4">
                  {zone.explosion_immune ? (
                    <span className="text-orange-400">Yes</span>
                  ) : (
                    <span className="text-gray-600">No</span>
                  )}
                </td>
                <td className="py-2 px-4">
                  {zone.is_weak_point ? (
                    <span className="text-yellow-400">Yes</span>
                  ) : (
                    <span className="text-gray-600">No</span>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function EnemyAccordion({ enemy }) {
  const [open, setOpen] = useState(false)

  return (
    <div className="border border-gray-800 rounded-xl overflow-hidden">
      <button
        className="w-full flex items-center justify-between px-5 py-4 bg-gray-900 hover:bg-gray-800 transition-colors text-left"
        onClick={() => setOpen((o) => !o)}
      >
        <div className="flex items-center gap-4">
          <span className="font-medium text-gray-100">{enemy.name}</span>
          <span className="text-xs text-gray-500 capitalize px-2 py-0.5 bg-gray-800 rounded">
            {enemy.enemy_class ?? 'unknown'}
          </span>
          {enemy.main_health != null && (
            <span className="text-xs text-gray-500">HP {enemy.main_health}</span>
          )}
          {enemy.encounter_weight != null && (
            <span className="text-xs text-gray-500">
              Weight {(enemy.encounter_weight * 100).toFixed(0)}%
            </span>
          )}
        </div>
        <span className="text-gray-500 text-sm">{open ? '▲' : '▼'}</span>
      </button>
      {open && <HitZoneTable zones={enemy.enemy_hit_zones} />}
    </div>
  )
}

export default function EnemyRoster() {
  const [faction, setFaction] = useState('terminids')
  const [enemies, setEnemies] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    supabase
      .from('enemies')
      .select('*, enemy_hit_zones(*)')
      .eq('faction', faction)
      .order('encounter_weight', { ascending: false })
      .then(({ data, error }) => {
        if (!error) setEnemies(data ?? [])
        setLoading(false)
      })
  }, [faction])

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Enemy Roster</h1>
        <FactionTabs faction={faction} onChange={setFaction} />
      </div>

      {loading ? (
        <div className="text-gray-500 py-12 text-center">Loading…</div>
      ) : (
        <div className="flex flex-col gap-3">
          {enemies.map((enemy) => (
            <EnemyAccordion key={enemy.id} enemy={enemy} />
          ))}
          {enemies.length === 0 && (
            <p className="text-gray-500 text-center py-12">No enemies found for this faction.</p>
          )}
        </div>
      )}
    </div>
  )
}
