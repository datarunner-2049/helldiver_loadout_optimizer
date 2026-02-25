import { createClient } from '@supabase/supabase-js'
import { PENETRATION_RULES } from './mechanics.js'

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
)

// ─── DATA LOADING ────────────────────────────────────────────────────────────

async function loadWeapons() {
  const { data, error } = await supabase.from('weapons').select('*')
  if (error) throw new Error(`Failed to load weapons: ${error.message}`)
  console.log(`Loaded ${data.length} weapons`)
  return data
}

async function loadEnemies() {
  const { data: enemies, error: eErr } = await supabase.from('enemies').select('*')
  if (eErr) throw new Error(`Failed to load enemies: ${eErr.message}`)

  const { data: zones, error: zErr } = await supabase.from('enemy_hit_zones').select('*')
  if (zErr) throw new Error(`Failed to load hit zones: ${zErr.message}`)

  // Attach hit zones to each enemy
  const zonesByEnemy = {}
  for (const zone of zones) {
    if (!zonesByEnemy[zone.enemy_id]) zonesByEnemy[zone.enemy_id] = []
    zonesByEnemy[zone.enemy_id].push(zone)
  }

  const result = enemies.map(e => ({ ...e, hitZones: zonesByEnemy[e.id] || [] }))
  console.log(`Loaded ${result.length} enemies with ${zones.length} total hit zones`)
  return result
}

// ─── PENETRATION ─────────────────────────────────────────────────────────────

function apMultiplier(weaponAP, armorValue) {
  if (weaponAP > armorValue)  return PENETRATION_RULES.above.multiplier  // 1.0
  if (weaponAP === armorValue) return PENETRATION_RULES.equal.multiplier  // 0.65
  return PENETRATION_RULES.below.multiplier                                // 0.0
}

// ─── EFFECTIVENESS CALCULATION ───────────────────────────────────────────────

/**
 * Calculates best-case effectiveness of one weapon against one enemy.
 *
 * "Best case" = targeting the zone that minimises time-to-kill.
 * For beam weapons, "shots" are expressed as seconds of continuous fire.
 * For charge weapons, max-charge damage is used (fully charged shot).
 *
 * overall_score is left at 0 and filled in by normaliseScores().
 */
function calcEffectiveness(weapon, enemy) {
  const ap      = weapon.ap_direct      ?? 0
  const dmg     = weapon.damage         ?? 0
  const durDmg  = weapon.durable_damage ?? dmg
  const pellets = weapon.pellet_count   ?? 1

  // Charge weapons: scale damage to max-charge for best-case scoring
  const chargeMult = weapon.is_charge && weapon.damage_scale_max
    ? weapon.damage_scale_max
    : 1.0

  let bestZone     = null
  let bestShots    = Infinity
  let bestEffDmg   = 0   // effective damage per trigger pull (or per second for beams)
  let bestApResult = 'ricochet'

  for (const zone of enemy.hitZones) {
    const av   = zone.armor_value ?? 0
    const dur  = zone.durability  ?? 0
    const mult = apMultiplier(ap, av)
    if (mult === 0) continue  // ricochet — no damage

    // Effective damage per pellet after durability blend, AP multiplier, and charge scaling
    const effPerPellet = (dmg * (1 - dur) + durDmg * dur) * mult * chargeMult
    const effPerShot   = effPerPellet * pellets

    if (effPerShot <= 0) continue

    let shots
    if (weapon.is_beam) {
      // Beam: effPerShot is DPS. Express kill time as "shots" (1 shot = 1 second).
      const mainDpsToEnemy = effPerShot * (zone.main_health_pct ?? 1.0)
      if (mainDpsToEnemy <= 0) continue
      shots = Math.ceil(enemy.main_health / mainDpsToEnemy)
    } else if (zone.is_fatal && zone.health !== null && zone.health > 0) {
      // Destroying this zone kills the enemy outright (e.g. Charger abdomen)
      shots = Math.ceil(zone.health / effPerShot)
    } else {
      // Damage bleeds through to the main health pool at main_health_pct
      const mainPerShot = effPerShot * (zone.main_health_pct ?? 1.0)
      if (mainPerShot <= 0) continue
      shots = Math.ceil(enemy.main_health / mainPerShot)
    }

    if (shots < bestShots) {
      bestShots    = shots
      bestZone     = zone.zone
      bestEffDmg   = effPerShot
      bestApResult = mult === 1.0 ? 'penetrates' : 'equal'
    }
  }

  // Sustained DPS — only computable when fire_rate and reload_time are present.
  // Beam weapons express damage as DPS directly so the formula is skipped.
  let sustained_dps = null
  let effective_dps = null

  if (weapon.is_beam) {
    sustained_dps = dmg                                // already DPS
    effective_dps = bestEffDmg > 0 ? bestEffDmg : null
  } else if (weapon.fire_rate && weapon.reload_time && weapon.magazine_size) {
    const rawPerShot  = dmg * pellets
    const timeToEmpty = (weapon.magazine_size / weapon.fire_rate) * 60  // seconds
    sustained_dps     = (weapon.magazine_size * rawPerShot) / (timeToEmpty + weapon.reload_time)
    if (rawPerShot > 0 && bestEffDmg > 0) {
      effective_dps = sustained_dps * (bestEffDmg / rawPerShot)
    }
  }

  return {
    weapon_id:                 weapon.id,
    enemy_id:                  enemy.id,
    best_zone:                 bestZone,
    ap_result:                 bestApResult,
    effective_damage_per_shot: bestEffDmg   > 0        ? bestEffDmg   : null,
    shots_to_kill:             bestShots    < Infinity ? bestShots    : null,
    sustained_dps,
    effective_dps,
    breakpoint_score:          bestShots    < Infinity ? 1 / bestShots : 0,
    overall_score:             0,   // set by normaliseScores()
    updated_at:                new Date().toISOString(),
  }
}

// ─── NORMALISATION ───────────────────────────────────────────────────────────

/**
 * Sets overall_score (0–1) on every row, per enemy.
 *
 * The weapon that kills the enemy in the fewest shots scores 1.0.
 * All others are scored as: min_shots / this_shots.
 * Weapons that cannot penetrate any zone score 0.
 */
function normaliseScores(rows) {
  const byEnemy = {}
  for (const row of rows) {
    if (!byEnemy[row.enemy_id]) byEnemy[row.enemy_id] = []
    byEnemy[row.enemy_id].push(row)
  }

  for (const enemyRows of Object.values(byEnemy)) {
    const minShots = Math.min(...enemyRows.map(r => r.shots_to_kill ?? Infinity))
    if (minShots === Infinity) continue  // no weapon can harm this enemy

    for (const row of enemyRows) {
      row.overall_score = row.shots_to_kill ? minShots / row.shots_to_kill : 0
    }
  }
}

// ─── FACTION SCORES ──────────────────────────────────────────────────────────

/**
 * Rolls up per-weapon faction scores from normalised effectiveness rows.
 *
 * faction_score = Σ(encounter_weight × overall_score) / Σ(encounter_weight)
 *
 * Enemies with faction 'unknown' are excluded from faction scoring.
 */
function calcFactionScores(effectivenessRows, enemies) {
  const enemyById = Object.fromEntries(enemies.map(e => [e.id, e]))

  // accumulator: scores[weapon_id][faction] = { weightedSum, totalWeight }
  const acc = {}

  for (const row of effectivenessRows) {
    const enemy = enemyById[row.enemy_id]
    if (!enemy || enemy.faction === 'unknown') continue

    if (!acc[row.weapon_id])               acc[row.weapon_id] = {}
    if (!acc[row.weapon_id][enemy.faction]) acc[row.weapon_id][enemy.faction] = { weightedSum: 0, totalWeight: 0 }

    const w = enemy.encounter_weight ?? 1.0
    acc[row.weapon_id][enemy.faction].weightedSum  += row.overall_score * w
    acc[row.weapon_id][enemy.faction].totalWeight  += w
  }

  const now  = new Date().toISOString()
  const rows = []

  for (const [weaponId, factions] of Object.entries(acc)) {
    for (const [faction, { weightedSum, totalWeight }] of Object.entries(factions)) {
      rows.push({
        weapon_id:     weaponId,
        faction,
        overall_score: totalWeight > 0 ? weightedSum / totalWeight : 0,
        updated_at:    now,
      })
    }
  }

  return rows
}

// ─── DATABASE WRITE ──────────────────────────────────────────────────────────

async function writeEffectiveness(rows) {
  // Delete all existing records — effectiveness is fully recomputed each run
  const { error: delErr } = await supabase
    .from('weapon_effectiveness')
    .delete()
    .not('weapon_id', 'is', null)
  if (delErr) throw new Error(`Delete weapon_effectiveness failed: ${delErr.message}`)

  // Insert in batches to stay within Supabase's 2 MB payload limit
  const BATCH = 500
  for (let i = 0; i < rows.length; i += BATCH) {
    const { error } = await supabase
      .from('weapon_effectiveness')
      .insert(rows.slice(i, i + BATCH))
    if (error) throw new Error(`Insert weapon_effectiveness failed: ${error.message}`)
  }

  console.log(`Wrote ${rows.length} weapon_effectiveness rows`)
}

async function writeFactionScores(rows) {
  const { error: delErr } = await supabase
    .from('weapon_faction_scores')
    .delete()
    .not('weapon_id', 'is', null)
  if (delErr) throw new Error(`Delete weapon_faction_scores failed: ${delErr.message}`)

  const { error } = await supabase.from('weapon_faction_scores').insert(rows)
  if (error) throw new Error(`Insert weapon_faction_scores failed: ${error.message}`)

  console.log(`Wrote ${rows.length} weapon_faction_scores rows`)
}

// ─── MAIN ────────────────────────────────────────────────────────────────────

async function run() {
  try {
    const weapons = await loadWeapons()
    const enemies = await loadEnemies()

    console.log('Calculating effectiveness...')
    const rows = []
    for (const weapon of weapons) {
      for (const enemy of enemies) {
        if (enemy.hitZones.length === 0) continue  // no zone data yet — skip
        rows.push(calcEffectiveness(weapon, enemy))
      }
    }

    console.log(`Computed ${rows.length} weapon×enemy pairs, normalising...`)
    normaliseScores(rows)

    await writeEffectiveness(rows)

    const factionScores = calcFactionScores(rows, enemies)
    await writeFactionScores(factionScores)

    console.log('Calculator complete.')
  } catch (err) {
    console.error('Calculator failed:', err)
    process.exit(1)
  }
}

run()
