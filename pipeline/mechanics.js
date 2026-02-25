// Shared mechanics definitions
// Imported by the scraper for context and by the React frontend for tooltips
// Edit descriptions here and they update everywhere automatically

export const ARMOR_VALUES = {
  0: { label: 'Unarmored', description: 'No protection. All weapons deal full damage.' },
  1: { label: 'Unarmored+', description: 'Minimal protection. Virtually all weapons penetrate.' },
  2: { label: 'Light', description: 'Standard light armor. Most primaries penetrate. AP2+ required.' },
  3: { label: 'Medium', description: 'Reinforced armor. Requires medium-penetration weapons. AP3+ required.' },
  4: { label: 'Heavy', description: 'Heavy armor plating. Most primaries bounce off. AP4+ required — support weapons or stratagems recommended.' },
  5: { label: 'Heavy+', description: 'Hardened heavy armor. Only dedicated anti-armor weapons penetrate. AP5+ required.' },
  6: { label: 'Super Heavy', description: 'Near-impervious plating. Requires high-tier anti-tank weapons. AP6+ required.' },
  7: { label: 'Ultra Heavy', description: 'The thickest armor class in the game. Only the most powerful anti-tank weapons penetrate. AP7+ required.' },
}

export const PENETRATION_RULES = {
  above: {
    label: 'Full Penetration',
    multiplier: 1.0,
    description: 'Weapon AP exceeds target armor. Full damage applied. Red hitmarker in-game.',
  },
  equal: {
    label: 'Partial Penetration',
    multiplier: 0.65,
    description: 'Weapon AP exactly matches target armor. Only 65% of damage is dealt. White hitmarker in-game.',
  },
  below: {
    label: 'Ricochet',
    multiplier: 0.0,
    description: 'Weapon AP is less than target armor. Zero damage. Projectile bounces off.',
  },
}

export const MECHANICS = {
  durability: {
    label: 'Durability',
    description: `Each enemy body part has a durability percentage (0–100%). When you deal damage to that part, the game calculates your actual damage as a blend of the weapon's normal damage and its durable damage value. A part with 80% durability means 80% of the hit uses durable damage and 20% uses normal damage. Heavily armored parts like Charger legs have high durability — weapons with low durable damage values struggle against them even when they technically penetrate the armor.`,
    example: 'A weapon dealing 200/50 (normal/durable) against a part with 80% durability deals: (200 × 0.2) + (50 × 0.8) = 40 + 40 = 80 effective damage.',
  },
  apAngles: {
    label: 'Armor Penetration Angles',
    description: `Every weapon has four AP values, one for each angle of attack. Hitting a target straight-on (under 25°) uses the first value. Glancing hits at 25–60° use the second, 60–80° use the third, and extreme grazing shots at 80–90° use the fourth. Most weapons have identical values for the first three and drop to zero at extreme angles, causing a ricochet. The Railgun is unique in maintaining full AP at all angles.`,
    example: 'AR-23 Liberator: AP 3/3/3/0 — penetrates medium armor head-on but ricochets at extreme angles.',
  },
  mainHealthPct: {
    label: 'Main Health Transfer %',
    description: `Damage dealt to a body part only partially transfers to the enemy\'s main health pool. Each part has a transfer percentage. A Charger\'s front legs might transfer only 30% of damage to main health, meaning you need to deal far more damage through legs than through the abdomen to actually kill it. Targeting high-transfer weak points is always more efficient.`,
    example: 'Dealing 500 damage to a body part with 30% main health transfer only reduces enemy health by 150.',
  },
  sustainedDps: {
    label: 'Sustained DPS',
    description: `Raw DPS calculated over a full magazine including reload time. This is more meaningful than burst DPS for most engagements since you will always need to reload. Formula: (magazine size × damage per shot) ÷ (time to empty magazine + reload time).`,
  },
  breakpointScore: {
    label: 'Breakpoint Score',
    description: `A 0–1 efficiency rating that rewards clean, low-shot kills. A weapon that one-shots a target scores 1.0. A weapon that technically kills in 2 shots scores 0.5. Breakpoints matter in practice because each additional shot required is time spent under fire, potentially reloading, or allowing the enemy to attack or reposition.`,
  },
  effectiveDps: {
    label: 'Effective DPS',
    description: `Sustained DPS adjusted for armor penetration and durability against a specific enemy body part. This is the real-world damage output — a weapon with 400 raw DPS against a body part it cannot penetrate has 0 effective DPS.`,
  },
  encounterWeight: {
    label: 'Encounter Weight',
    description: `How frequently this enemy appears in a typical mission against its faction. Used by the optimizer to weight faction scores — being effective against common enemies matters more than being effective against rare ones. Bile Titans score 0.2 (rare but high priority), Warriors score 1.0 (extremely common).`,
  },
  factionScore: {
    label: 'Faction Score',
    description: `A 0–1 rating representing a weapon\'s overall effectiveness against all enemies of a given faction, weighted by how frequently each enemy is encountered. A weapon that excels against Chargers but fails against Bile Titans will still score well against Terminids because Chargers are far more common.`,
  },
}

export const DAMAGE_TYPES = {
  ballistic: { label: 'Ballistic', description: 'Standard projectile damage. Affected by armor penetration normally.' },
  explosive: { label: 'Explosive', description: 'Area of effect damage. Uses a single AP value rather than four angle-based values. Some body parts are immune to explosive damage.' },
  fire: { label: 'Fire (DoT)', description: 'Damage over time. Must penetrate target armor to apply. Deals damage only to main health pool.' },
  gas: { label: 'Gas (DoT)', description: 'Damage over time with confusion/slow status. Must penetrate target armor.' },
  electricity: { label: 'Electricity', description: 'Arc damage. May chain between targets. Some enemies have arc damage multipliers.' },
  beam: { label: 'Beam', description: 'Continuous laser damage expressed as DPS rather than per-shot damage. Armor reduction applies to the DPS value directly.' },
}