import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase.js'
import ScoreBar from '../components/ScoreBar.jsx'
import { ARMOR_VALUES, MECHANICS, DAMAGE_TYPES } from '../../pipeline/mechanics.js'

function Tooltip({ text, children }) {
  const [show, setShow] = useState(false)
  return (
    <span
      className="relative inline-block cursor-help"
      onMouseEnter={() => setShow(true)}
      onMouseLeave={() => setShow(false)}
    >
      {children}
      {show && (
        <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-64 bg-gray-800 border border-gray-700 text-xs text-gray-300 rounded-lg px-3 py-2 z-10 shadow-xl">
          {text}
        </span>
      )}
    </span>
  )
}

function StatRow({ label, value, tooltip }) {
  return (
    <div className="flex justify-between items-start py-2 border-b border-gray-800">
      <span className="text-sm text-gray-400">
        {tooltip ? (
          <Tooltip text={tooltip}><span className="underline decoration-dotted">{label}</span></Tooltip>
        ) : label}
      </span>
      <span className="text-sm text-gray-100 text-right">{value}</span>
    </div>
  )
}

export default function WeaponDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [weapon, setWeapon] = useState(null)
  const [effectiveness, setEffectiveness] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      supabase.from('weapons').select('*').eq('id', id).single(),
      supabase
        .from('weapon_effectiveness')
        .select('optimal_zone, shots_to_kill_optimal, breakpoint_score, enemies(name, faction)')
        .eq('weapon_id', id)
        .order('breakpoint_score', { ascending: false }),
    ]).then(([{ data: w }, { data: eff }]) => {
      setWeapon(w)
      setEffectiveness(eff ?? [])
      setLoading(false)
    })
  }, [id])

  if (loading) return <div className="text-gray-500 py-12 text-center">Loading…</div>
  if (!weapon) return <div className="text-gray-500 py-12 text-center">Weapon not found.</div>

  const traits = weapon.traits ? weapon.traits.split(',').map((t) => t.trim()).filter(Boolean) : []

  return (
    <div className="flex flex-col gap-8">
      <div className="flex items-center gap-4">
        <button
          onClick={() => navigate(-1)}
          className="text-gray-500 hover:text-gray-300 transition-colors text-sm"
        >
          ← Back
        </button>
        <div>
          <h1 className="text-2xl font-bold">{weapon.name}</h1>
          <p className="text-gray-400 text-sm mt-1">
            {weapon.type}{weapon.subtype ? ` · ${weapon.subtype}` : ''}
          </p>
        </div>
      </div>

      {traits.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {traits.map((t) => {
            const dt = DAMAGE_TYPES[t.toLowerCase()]
            return (
              <Tooltip key={t} text={dt?.description ?? t}>
                <span className="px-3 py-1 bg-gray-800 text-gray-300 text-sm rounded-full border border-gray-700 underline decoration-dotted cursor-help">
                  {dt?.label ?? t}
                </span>
              </Tooltip>
            )
          })}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-gray-900 rounded-xl p-5">
          <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-4">
            Damage Stats
          </h2>
          <StatRow label="Damage / Durable" value={`${weapon.damage ?? '—'} / ${weapon.durable_damage ?? '—'}`} />
          <StatRow
            label="AP (Direct / Slight / Large / Extreme)"
            value={`${weapon.ap_direct} / ${weapon.ap_slight} / ${weapon.ap_large} / ${weapon.ap_extreme}`}
            tooltip={MECHANICS.apAngles.description}
          />
          {weapon.pellet_count > 1 && (
            <StatRow label="Pellets per shot" value={weapon.pellet_count} />
          )}
          {weapon.is_beam && (
            <StatRow label="Type" value="Beam (DPS)" tooltip={DAMAGE_TYPES.beam.description} />
          )}
          {weapon.is_charge && (
            <StatRow
              label="Charge scale"
              value={`${weapon.damage_scale_min}× – ${weapon.damage_scale_max}×`}
            />
          )}
          {weapon.magazine_size && (
            <StatRow label="Magazine size" value={weapon.magazine_size} />
          )}
          {weapon.fire_rate && (
            <StatRow label="Fire rate (rpm)" value={weapon.fire_rate} />
          )}
          {weapon.reload_time && (
            <StatRow label="Reload time (s)" value={weapon.reload_time} />
          )}
        </div>

        {(weapon.explosion_damage != null || weapon.dot_damage_per_sec != null) && (
          <div className="bg-gray-900 rounded-xl p-5">
            <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-4">
              Secondary Components
            </h2>
            {weapon.explosion_damage != null && (
              <>
                <p className="text-xs text-gray-500 uppercase tracking-wide mb-2">
                  <Tooltip text={DAMAGE_TYPES.explosive.description}>
                    <span className="underline decoration-dotted cursor-help">Explosion</span>
                  </Tooltip>
                </p>
                <StatRow label="Damage / Durable" value={`${weapon.explosion_damage} / ${weapon.explosion_durable_damage}`} />
                <StatRow label="AP" value={weapon.explosion_ap} />
                {weapon.explosion_radius_inner != null && (
                  <StatRow label="Radius (inner/outer/stagger)" value={`${weapon.explosion_radius_inner} / ${weapon.explosion_radius_outer} / ${weapon.explosion_radius_stagger}`} />
                )}
              </>
            )}
            {weapon.dot_damage != null && (
              <>
                <p className="text-xs text-gray-500 uppercase tracking-wide mt-4 mb-2">
                  DoT ({weapon.dot_type ?? 'fire'})
                </p>
                <StatRow label="DPS / Durable DPS" value={`${weapon.dot_damage_per_sec} / ${weapon.dot_durable_per_sec}`} />
                <StatRow label="AP" value={weapon.dot_ap} />
              </>
            )}
          </div>
        )}
      </div>

      <div className="bg-gray-900 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-800">
          <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider">
            Effectiveness by Enemy
          </h2>
        </div>
        <table className="w-full">
          <thead>
            <tr className="border-b border-gray-800">
              <th className="py-3 px-4 text-left text-xs text-gray-500 font-medium uppercase tracking-wider">Enemy</th>
              <th className="py-3 px-4 text-left text-xs text-gray-500 font-medium uppercase tracking-wider">Faction</th>
              <th className="py-3 px-4 text-left text-xs text-gray-500 font-medium uppercase tracking-wider">Best Zone</th>
              <th className="py-3 px-4 text-left text-xs text-gray-500 font-medium uppercase tracking-wider">Shots to Kill</th>
              <th className="py-3 px-4 text-left text-xs text-gray-500 font-medium uppercase tracking-wider w-40">Score</th>
            </tr>
          </thead>
          <tbody>
            {effectiveness.map((row, i) => (
              <tr key={i} className="border-b border-gray-800">
                <td className="py-3 px-4 text-gray-100 text-sm">{row.enemies?.name ?? '—'}</td>
                <td className="py-3 px-4 text-gray-400 text-sm capitalize">{row.enemies?.faction ?? '—'}</td>
                <td className="py-3 px-4 text-gray-400 text-sm">{row.optimal_zone ?? '—'}</td>
                <td className="py-3 px-4 text-gray-400 text-sm">
                  {row.shots_to_kill_optimal != null ? row.shots_to_kill_optimal : '∞'}
                </td>
                <td className="py-3 px-4 w-40">
                  <ScoreBar score={row.breakpoint_score} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {effectiveness.length === 0 && (
          <p className="text-gray-500 text-center py-10">No effectiveness data computed yet.</p>
        )}
      </div>
    </div>
  )
}
