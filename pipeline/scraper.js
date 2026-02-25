import * as cheerio from 'cheerio'
import { createClient } from '@supabase/supabase-js'
import { ARMOR_VALUES } from './mechanics.js'

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
)

// ─── PARSING HELPERS ────────────────────────────────────────────────────────

/**
 * Parses the helldivers.io damage string format into structured fields.
 * Format examples:
 *   Projectile 90/23 (ap 3/3/3/1) (k 10/15/12)
 *   x11 Projectile 30/6 (ap 2/2/2/0) (k 10/15/10)
 *   Beam DPS 350/70 (ap 2/2/2/0)
 *   Charge (time 0.45, 0.5, 3) --Damage 100% to 250% Projectile 600/225 (ap 5/5/5/5)
 *   Projectile 100/50 (ap 2/2/2/0) --Explosion 100/100 (ap 3/0/0/0) (r 1/2/2)
 */
function parseDamageString(raw) {
  if (!raw) return {}

  const result = {
    pellet_count: 1,
    is_beam: false,
    is_charge: false,
    damage: null,
    durable_damage: null,
    ap_direct: null,
    ap_slight: null,
    ap_large: null,
    ap_extreme: null,
    explosion_damage: null,
    explosion_durable_damage: null,
    explosion_ap: null,
    explosion_radius_inner: null,
    explosion_radius_outer: null,
    explosion_radius_stagger: null,
    dot_damage_per_sec: null,
    dot_durable_per_sec: null,
    dot_ap: null,
    dot_type: null,
    demo_force: null,
    stagger_force: null,
    charge_time_min: null,
    charge_time_max: null,
    damage_scale_min: null,
    damage_scale_max: null,
  }

  // Pellet count prefix: "x11 Projectile..."
  const pelletMatch = raw.match(/^x(\d+)/)
  if (pelletMatch) {
    result.pellet_count = parseInt(pelletMatch[1])
  }

  // Beam weapon
  if (raw.includes('Beam DPS') || raw.includes('Spray')) {
    result.is_beam = true
  }

  // Charge weapon
  if (raw.includes('Charge (time')) {
    result.is_charge = true
    const chargeMatch = raw.match(/Charge \(time ([\d.]+), ([\d.]+)/)
    if (chargeMatch) {
      result.charge_time_min = parseFloat(chargeMatch[1])
      result.charge_time_max = parseFloat(chargeMatch[2])
    }
    const scaleMatch = raw.match(/--Damage ([\d.]+)% to ([\d.]+)%/)
    if (scaleMatch) {
      result.damage_scale_min = parseFloat(scaleMatch[1]) / 100
      result.damage_scale_max = parseFloat(scaleMatch[2]) / 100
    }
  }

  // Primary projectile damage: "Projectile 90/23" or "Beam DPS 350/70" or "Spray Projectile 4/4"
  const dmgMatch = raw.match(/(?:Projectile|DPS|Spray Projectile|Rounds Projectile|Spray)\s+(\d+)\/(\d+)/)
  if (dmgMatch) {
    result.damage = parseInt(dmgMatch[1])
    result.durable_damage = parseInt(dmgMatch[2])
  }

  // Primary AP values: "(ap 3/3/3/1)"
  const apMatch = raw.match(/\(ap\s+([\d]+)\/([\d]+)\/([\d]+)\/([\d]+)\)/)
  if (apMatch) {
    result.ap_direct = parseInt(apMatch[1])
    result.ap_slight = parseInt(apMatch[2])
    result.ap_large = parseInt(apMatch[3])
    result.ap_extreme = parseInt(apMatch[4])
  }

  // Force values: "(k 10/15/12)" = demo/knock/stagger
  const forceMatch = raw.match(/\(k\s+([\d]+)\/([\d]+)\/([\d]+)\)/)
  if (forceMatch) {
    result.demo_force = parseInt(forceMatch[1])
    result.stagger_force = parseInt(forceMatch[3])
  }

  // Explosion component: "--Explosion 400/400 (ap 3/0/0/0) (r 3.5/7.5/8)"
  const expMatch = raw.match(/--Explosion\s+([\d]+)\/([\d]+).*?\(ap\s+([\d]+)/)
  if (expMatch) {
    result.explosion_damage = parseInt(expMatch[1])
    result.explosion_durable_damage = parseInt(expMatch[2])
    result.explosion_ap = parseInt(expMatch[3])
    const radMatch = raw.match(/--Explosion.*?\(r\s+([\d.]+)\/([\d.]+)\/([\d.]+)\)/)
    if (radMatch) {
      result.explosion_radius_inner = parseFloat(radMatch[1])
      result.explosion_radius_outer = parseFloat(radMatch[2])
      result.explosion_radius_stagger = parseFloat(radMatch[3])
    }
  }

  // DoT component: "--Fire DPS 50/50 (ap 4/4/4/0) [Fire]"
  const dotMatch = raw.match(/--(\w+) DPS\s+([\d]+)\/([\d]+).*?\(ap\s+([\d]+).*?\[(\w+)\]/)
  if (dotMatch) {
    result.dot_damage_per_sec = parseInt(dotMatch[2])
    result.dot_durable_per_sec = parseInt(dotMatch[3])
    result.dot_ap = parseInt(dotMatch[4])
    result.dot_type = dotMatch[5]  // Fire, Gas, Electricity
  }

  return result
}

/**
 * Generates a clean slug id from a weapon name
 */
function toId(name) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
}

// ─── WEAPON SCRAPER ─────────────────────────────────────────────────────────

async function scrapeWeapons() {
  console.log('Fetching weapons from helldivers.io...')

  const response = await fetch('https://helldivers.io/Weapons', {
    headers: { 'User-Agent': 'HelldiverLoadoutOptimizer/1.0' }
  })
  const html = await response.text()
  const $ = cheerio.load(html)

  const weapons = []

  $('table tr').each((_, row) => {
    const cells = $(row).find('td')
    if (cells.length < 4) return

    const name = $(cells[0]).text().trim()
    const type = $(cells[2]).text().trim()
    const subtype = $(cells[3]).text().trim()
    const damageRaw = $(cells[4]).text().trim()
    const magRaw = $(cells[5]).text().trim()

    if (!name || !type || !damageRaw) return

    // Skip header rows and backpack entries (no damage stats)
    if (type === 'Backpack') return

    const parsed = parseDamageString(damageRaw)

    weapons.push({
      id: toId(name),
      name,
      type,
      subtype,
      magazine_size: magRaw ? parseInt(magRaw) || null : null,
      ...parsed,
      traits: [],          // trait extraction is a second pass — tags like [Fire], StunSmall are in the raw string
      updated_at: new Date().toISOString(),
    })
  })

  // Extract traits from the raw damage strings as a second pass
  weapons.forEach(w => {
    const traits = []
    if (w.is_beam) traits.push('beam')
    if (w.is_charge) traits.push('charge')
    if (w.dot_type === 'Fire') traits.push('incendiary')
    if (w.dot_type === 'Gas') traits.push('gas')
    if (w.dot_type === 'Electricity') traits.push('electric')
    if (w.explosion_damage) traits.push('explosive')
    if (w.pellet_count > 1) traits.push('pellet')
    w.traits = traits
  })

  console.log(`Parsed ${weapons.length} weapons`)
  return weapons
}

// ─── ENEMY SCRAPER ──────────────────────────────────────────────────────────

async function scrapeEnemies() {
  console.log('Fetching enemies from helldivers.io...')

  const response = await fetch('https://helldivers.io/Enemies', {
    headers: { 'User-Agent': 'HelldiverLoadoutOptimizer/1.0' }
  })
  const html = await response.text()
  const $ = cheerio.load(html)

  const enemies = []
  const hitZones = []

  // The enemies page groups by faction then lists enemies with their body parts
  // We parse the section headers to determine faction context
  let currentFaction = 'unknown'

  $('h2, h3, table').each((_, el) => {
    const tag = el.name

    if (tag === 'h2' || tag === 'h3') {
      const text = $(el).text().toLowerCase()
      if (text.includes('terminid')) currentFaction = 'terminids'
      else if (text.includes('automaton')) currentFaction = 'automatons'
      else if (text.includes('illuminate')) currentFaction = 'illuminate'
      return
    }

    if (tag === 'table') {
      // Each enemy is a table; first row is usually the enemy name/health
      let currentEnemyId = null
      let mainHealth = null

      $(el).find('tr').each((rowIdx, row) => {
        const cells = $(row).find('td, th')
        if (cells.length === 0) return

        const firstCell = $(cells[0]).text().trim()

        // Enemy name row (first row of each enemy table)
        if (rowIdx === 0) {
          const name = firstCell
          if (!name) return
          currentEnemyId = toId(name)
          const healthCell = $(cells[1]).text().trim()
          mainHealth = parseInt(healthCell) || 0

          enemies.push({
            id: currentEnemyId,
            name,
            faction: currentFaction,
            main_health: mainHealth,
            enemy_class: null,     // set manually or via a second enrichment pass
            behavior_tags: [],
            encounter_weight: 1.0, // default, tuned manually after initial import
            updated_at: new Date().toISOString(),
          })
          return
        }

        // Hit zone rows: zone name | health | armor | durability | main_health_pct
        if (!currentEnemyId || cells.length < 4) return

        const zone = $(cells[0]).text().trim()
        const health = parseInt($(cells[1]).text()) || null
        const armorValue = parseInt($(cells[2]).text()) ?? null
        const durability = parseFloat($(cells[3]).text()) || 0
        const mainPct = parseFloat($(cells[4])?.text()) || 100

        if (!zone || armorValue === null) return

        hitZones.push({
          enemy_id: currentEnemyId,
          zone,
          health,
          armor_value: armorValue,
          durability,
          main_health_pct: mainPct,
          is_weak_point: false,    // enriched manually or via a follow-up pass
          is_fatal: false,
          explosion_immune: false,
        })
      })
    }
  })

  console.log(`Parsed ${enemies.length} enemies with ${hitZones.length} hit zones`)
  return { enemies, hitZones }
}

// ─── DATABASE WRITE ──────────────────────────────────────────────────────────

async function upsertWeapons(weapons) {
  const { error } = await supabase
    .from('weapons')
    .upsert(weapons, { onConflict: 'id' })
  if (error) throw new Error(`Weapons upsert failed: ${error.message}`)
  console.log(`Upserted ${weapons.length} weapons`)
}

async function upsertEnemies(enemies) {
  const { error } = await supabase
    .from('enemies')
    .upsert(enemies, { onConflict: 'id' })
  if (error) throw new Error(`Enemies upsert failed: ${error.message}`)
  console.log(`Upserted ${enemies.length} enemies`)
}

async function upsertHitZones(hitZones) {
  // Hit zones don't have a natural unique key so we delete and re-insert per enemy
  const enemyIds = [...new Set(hitZones.map(z => z.enemy_id))]

  for (const enemyId of enemyIds) {
    await supabase.from('enemy_hit_zones').delete().eq('enemy_id', enemyId)
  }

  const { error } = await supabase.from('enemy_hit_zones').insert(hitZones)
  if (error) throw new Error(`Hit zones insert failed: ${error.message}`)
  console.log(`Inserted ${hitZones.length} hit zones`)
}

// ─── MAIN ────────────────────────────────────────────────────────────────────

async function run() {
  try {
    const weapons = await scrapeWeapons()
    await upsertWeapons(weapons)

    const { enemies, hitZones } = await scrapeEnemies()
    await upsertEnemies(enemies)
    await upsertHitZones(hitZones)

    console.log('Scrape complete.')
  } catch (err) {
    console.error('Pipeline failed:', err)
    process.exit(1)
  }
}

run()