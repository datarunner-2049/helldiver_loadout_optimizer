import * as cheerio from 'cheerio'
import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
)

// ─── FACTION LOOKUP ──────────────────────────────────────────────────────────
// helldivers.io has no faction grouping in its HTML — we infer from name.
// Order matters: more specific terms must come before shorter ones.

const FACTION_KEYWORDS = [
  // Terminids
  ['bile titan',        'terminids'],
  ['bile spewer',       'terminids'],
  ['bile spitter',      'terminids'],
  ['nursing spewer',    'terminids'],
  ['brood commander',   'terminids'],
  ['hive guard',        'terminids'],
  ['charger',           'terminids'],
  ['stalker',           'terminids'],
  ['shrieker',          'terminids'],
  ['impaler',           'terminids'],
  ['scavenger',         'terminids'],
  ['warrior',           'terminids'],
  ['hunter',            'terminids'],
  ['fleshstalk',        'terminids'],
  // Automatons
  ['factory strider',   'automatons'],
  ['scout strider',     'automatons'],
  ['devastator',        'automatons'],
  ['berserker',         'automatons'],
  ['commissar',         'automatons'],
  ['marauder',          'automatons'],
  ['trooper',           'automatons'],
  ['automaton',         'automatons'],
  ['gunship',           'automatons'],
  ['hulk',              'automatons'],
  ['tank',              'automatons'],
  ['raider',            'automatons'],
  // Illuminate
  ['illuminate tripod', 'illuminate'],
  ['harvester',         'illuminate'],
  ['overseer',          'illuminate'],
  ['voteless',          'illuminate'],
  ['watcher',           'illuminate'],
  ['tripod',            'illuminate'],
  ['illuminate',        'illuminate'],
]

function inferFaction(name) {
  const lower = name.toLowerCase()
  for (const [keyword, faction] of FACTION_KEYWORDS) {
    if (lower.includes(keyword)) return faction
  }
  return 'unknown'
}

// ─── PARSING HELPERS ─────────────────────────────────────────────────────────

/**
 * Parses the helldivers.io damage string format into structured fields.
 * Format examples (from CLAUDE.md):
 *   Projectile 90/23 (ap 3/3/3/1) (k 10/15/12)
 *   x11 Projectile 30/6 (ap 2/2/2/0) (k 10/15/10)       ← pellet prefix
 *   Beam DPS 350/70 (ap 2/2/2/0)                         ← beam weapon
 *   Charge (time 0.45, 0.5, 3) Projectile 600/225 (ap 5/5/5/5)
 *   Projectile 100/50 (ap 2/2/2/0) --Explosion 100/100 (ap 3/0/0/0) (r 1/2/2)
 *   --Fire DPS 50/50 (ap 4/4/4/0) (k 0/0/0) [Fire]       ← DoT component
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
  if (pelletMatch) result.pellet_count = parseInt(pelletMatch[1])

  // Beam weapon
  if (raw.includes('Beam DPS') || raw.startsWith('Spray')) result.is_beam = true

  // Charge weapon
  if (raw.includes('Charge (time')) {
    result.is_charge = true
    const chargeMatch = raw.match(/Charge \(time ([\d.]+),\s*([\d.]+)/)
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

  // Primary projectile damage: "Projectile 90/23", "Beam DPS 350/70", "Arc Projectile 300/30" etc.
  const dmgMatch = raw.match(/(?:Arc\s+)?(?:Projectile|DPS|Spray\s+Projectile|Rounds\s+Projectile|Spray)\s+(\d+)\/(\d+)/)
  if (dmgMatch) {
    result.damage = parseInt(dmgMatch[1])
    result.durable_damage = parseInt(dmgMatch[2])
  }

  // Primary AP values: "(ap 3/3/3/1)"
  const apMatch = raw.match(/\(ap\s+(\d+)\/(\d+)\/(\d+)\/(\d+)\)/)
  if (apMatch) {
    result.ap_direct  = parseInt(apMatch[1])
    result.ap_slight  = parseInt(apMatch[2])
    result.ap_large   = parseInt(apMatch[3])
    result.ap_extreme = parseInt(apMatch[4])
  }

  // Force values: "(k 10/15/12)" = demo/knockback/stagger
  const forceMatch = raw.match(/\(k\s+(\d+)\/(\d+)\/(\d+)\)/)
  if (forceMatch) {
    result.demo_force    = parseInt(forceMatch[1])
    result.stagger_force = parseInt(forceMatch[3])
  }

  // Explosion component: "--Explosion 400/400 (ap 3/0/0/0) (r 3.5/7.5/8)"
  const expMatch = raw.match(/--Explosion\s+(\d+)\/(\d+).*?\(ap\s+(\d+)/)
  if (expMatch) {
    result.explosion_damage          = parseInt(expMatch[1])
    result.explosion_durable_damage  = parseInt(expMatch[2])
    result.explosion_ap              = parseInt(expMatch[3])
    const radMatch = raw.match(/--Explosion.*?\(r\s+([\d.]+)\/([\d.]+)\/([\d.]+)\)/)
    if (radMatch) {
      result.explosion_radius_inner   = parseFloat(radMatch[1])
      result.explosion_radius_outer   = parseFloat(radMatch[2])
      result.explosion_radius_stagger = parseFloat(radMatch[3])
    }
  }

  // DoT component: "--Fire DPS 50/50 (ap 4/4/4/0) (k 0/0/0) [Fire]"
  const dotMatch = raw.match(/--(\w+)\s+DPS\s+(\d+)\/(\d+).*?\(ap\s+(\d+).*?\[(\w+)\]/)
  if (dotMatch) {
    result.dot_damage_per_sec = parseInt(dotMatch[2])
    result.dot_durable_per_sec = parseInt(dotMatch[3])
    result.dot_ap  = parseInt(dotMatch[4])
    result.dot_type = dotMatch[5]  // Fire, Gas, Electricity
  }

  return result
}

/**
 * Parses a single body-part line from the enemies page.
 *
 * Format: "zone_name : [N Health (flags)][, BleedsOut N,] N Armor[, N% to main][, N% durable]"
 * Examples:
 *   Main : 1 Armor, 80% durable
 *   head : 250 Health (Fatal) (ExplosionImmunity), 4 Armor, 100% to main, 25% durable
 *   left_leg : 500 Health (ExplosionImmunity), BleedsOut 500, 4 Armor, 80% to main, 80% durable
 *   torso_inside : -1 Health (Fatal) (ExplosionImmunity), 1 Armor, 300% to main, 30% durable
 */
function parseHitZoneLine(line, enemyId) {
  const colonIdx = line.indexOf(':')
  if (colonIdx === -1) return null

  const zone = line.slice(0, colonIdx).trim()
  const rest = line.slice(colonIdx + 1).trim()

  const armorMatch = rest.match(/(-?\d+)\s+Armor/)
  if (!armorMatch) return null

  const healthMatch    = rest.match(/(-?\d+)\s+Health/)
  const mainPctMatch   = rest.match(/(\d+)%\s+to main/)
  const durabilityMatch = rest.match(/(\d+)%\s+durable/)

  return {
    enemy_id:         enemyId,
    zone,
    health:           healthMatch    ? parseInt(healthMatch[1])          : null,
    armor_value:      parseInt(armorMatch[1]),
    durability:       durabilityMatch ? parseFloat(durabilityMatch[1]) / 100 : 0,
    main_health_pct:  mainPctMatch   ? parseFloat(mainPctMatch[1])   / 100 : 1.0,
    is_weak_point:    false,   // enriched manually or via a follow-up pass
    is_fatal:         rest.includes('(Fatal)'),
    explosion_immune: rest.includes('ExplosionImmunity'),
  }
}

/**
 * Generates a clean slug id from a name.
 */
function toId(name) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
}

// ─── WEAPON SCRAPER ──────────────────────────────────────────────────────────

async function scrapeWeapons() {
  console.log('Fetching weapons from helldivers.io...')

  const response = await fetch('https://helldivers.io/Weapons', {
    headers: { 'User-Agent': 'HelldiverLoadoutOptimizer/1.0' }
  })
  const html = await response.text()
  const $ = cheerio.load(html)

  const weapons = []

  // Table columns: Name(0) | Model(1) | Description(2) | Type(3) | Subtype(4) | Damage(5) | Mag(6)
  $('table tr').each((_, row) => {
    const cells = $(row).find('td')
    if (cells.length < 6) return  // skip header <tr> (uses <th>) and degenerate rows

    const name      = $(cells[0]).text().trim()
    const type      = $(cells[3]).text().trim()
    const subtype   = $(cells[4]).text().trim()
    const damageRaw = $(cells[5]).text().trim()
    const magRaw    = $(cells[6])?.text().trim() ?? ''

    if (!name || !type) return
    if (type === 'Backpack') return  // no combat stats

    const parsed = parseDamageString(damageRaw)

    weapons.push({
      id: toId(name),
      name,
      type,
      subtype,
      magazine_size: magRaw ? parseInt(magRaw) || null : null,
      fire_rate:    null,  // not published by helldivers.io
      reload_time:  null,  // not published by helldivers.io
      ...parsed,
      traits: [],
      updated_at: new Date().toISOString(),
    })
  })

  // Deduplicate — the site lists some weapons multiple times with different model glb files
  // but identical stats. Keep first occurrence.
  const seen = new Set()
  const unique = weapons.filter(w => {
    if (seen.has(w.id)) return false
    seen.add(w.id)
    return true
  })

  // Derive trait tags from parsed fields
  unique.forEach(w => {
    const traits = []
    if (w.is_beam)               traits.push('beam')
    if (w.is_charge)             traits.push('charge')
    if (w.dot_type === 'Fire')   traits.push('incendiary')
    if (w.dot_type === 'Gas')    traits.push('gas')
    if (w.dot_type === 'Electricity') traits.push('electric')
    if (w.explosion_damage)      traits.push('explosive')
    if (w.pellet_count > 1)      traits.push('pellet')
    w.traits = traits
  })

  console.log(`Parsed ${unique.length} weapons (${weapons.length - unique.length} duplicates dropped)`)
  return unique
}

// ─── ENEMY SCRAPER ───────────────────────────────────────────────────────────

async function scrapeEnemies() {
  console.log('Fetching enemies from helldivers.io...')

  const response = await fetch('https://helldivers.io/Enemies', {
    headers: { 'User-Agent': 'HelldiverLoadoutOptimizer/1.0' }
  })
  const html = await response.text()
  const $ = cheerio.load(html)

  const enemies = []
  const hitZones = []

  // The page is ONE flat table — no faction grouping in the HTML.
  // Each <tr> has 3 <td> columns:
  //   [0] Enemy name, internal game ID (HTML comment), total health, model-viewer
  //   [1] Body parts — one per <br>-separated line
  //       Format: "zone : [N Health (flags),] N Armor[, N% to main][, N% durable]"
  //   [2] Enemy weapon/attack strings — not used by this pipeline
  $('table tr').each((_, row) => {
    const cells = $(row).find('td')
    if (cells.length < 2) return  // skip <thead> row

    const cellHtml = $(cells[0]).html() || ''

    // Extract internal game ID from the HTML comment (e.g. <!--16919711124802745493 <br/>-->)
    const idMatch = cellHtml.match(/<!--\s*(\d+)/)
    const internalId = idMatch ? idMatch[1] : null

    // Strip the model-viewer element and HTML comments, then split on <br> tags
    const nameParts = cellHtml
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<model-viewer[\s\S]*?<\/model-viewer>/gi, '')
      .split(/<br\s*\/?>/i)
      .map(s => s.replace(/<[^>]+>/g, '').trim())
      .filter(Boolean)

    if (nameParts.length === 0) return

    const name = nameParts[0]
    if (!name) return

    const healthLine = nameParts.find(p => p.includes('Total Health'))
    const main_health = healthLine ? parseInt(healthLine) || 0 : 0

    // Use internal game ID as primary key to handle duplicate-named variants (e.g. two Warrior rows)
    const enemyId = internalId || toId(name)

    enemies.push({
      id:               enemyId,
      name,
      faction:          inferFaction(name),
      main_health,
      enemy_class:      null,   // set manually after initial import
      behavior_tags:    [],
      encounter_weight: 1.0,    // default weight — tune manually after import
      updated_at:       new Date().toISOString(),
    })

    // Parse body part lines from td[1]
    const partsHtml = $(cells[1]).html() || ''
    const partLines = partsHtml
      .split(/<br\s*\/?>/i)
      .map(s => s.replace(/<[^>]+>/g, '').trim())
      .filter(Boolean)

    for (const line of partLines) {
      const zone = parseHitZoneLine(line, enemyId)
      if (zone) hitZones.push(zone)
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
  // Hit zones don't have a natural unique key — delete and re-insert per enemy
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
