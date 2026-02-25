# Helldivers 2 Loadout Optimizer — Claude Code Context

## Project Overview

A statistical loadout optimizer for Helldivers 2. The tool calculates theoretical weapon
effectiveness using datamined game stats rather than community opinion. It analyzes DPS,
armor penetration, breakpoints, and durability against specific enemy factions to recommend
optimal loadouts.

This is **not** a meta-scraper. All recommendations are driven by pure math against the
actual game damage model.

---

## Tech Stack

- **Frontend:** React 18+, Vite, Tailwind CSS, React Router
- **Database:** Supabase (Postgres) hosted at https://tslvssdmgamsdiwbufsc.supabase.co
- **Deployment:** Netlify with GitHub integration
- **Pipeline:** Node.js scripts (ES modules) for scraping and calculation
- **Package manager:** npm

---

## Project Structure

```
/
├── src/                        # React frontend
│   ├── components/
│   ├── pages/
│   ├── lib/
│   │   └── supabase.js         # Supabase client (uses anon/publishable key)
│   └── main.jsx
├── pipeline/
│   ├── scraper.js              # Scrapes helldivers.io for weapon and enemy data
│   ├── calculator.js           # Runs effectiveness calculations, writes to Supabase
│   └── mechanics.js            # Shared constants: damage rules, tooltip descriptions
├── .env                        # Local env vars — never commit
├── .gitignore
├── package.json                # "type": "module" — project uses ES module imports
└── CLAUDE.md
```

---

## Environment Variables

```
# .env (never commit this file)
VITE_SUPABASE_URL=https://tslvssdmgamsdiwbufsc.supabase.co
VITE_SUPABASE_ANON_KEY=<publishable key — safe to expose in frontend>
SUPABASE_SERVICE_KEY=<service role key — pipeline only, never expose in frontend>
```

The anon key is used in the React app. The service key is used only in pipeline scripts
and GitHub Actions. Never import the service key into any frontend file.

---

## Database Schema

All tables have Row Level Security enabled with public read policies.
Write access is restricted to the service role key (pipeline only).

### `weapons`
Stores per-weapon stats parsed from helldivers.io. Key fields:

| Field | Description |
|---|---|
| `damage` / `durable_damage` | Two separate damage values per weapon. Body parts with high durability use more of the durable value. |
| `ap_direct/slight/large/extreme` | Four numeric AP values (0–10) for hit angles: <25°, 25–60°, 60–80°, 80–90° |
| `pellet_count` | Shotguns fire multiple projectiles per shot — multiply damage accordingly |
| `is_beam` | Beam weapons express damage as DPS rather than per-shot |
| `is_charge` | Charge weapons scale damage from `damage_scale_min` to `damage_scale_max` |
| `explosion_*` | Secondary explosion component — uses single AP value, not four |
| `dot_*` | Damage over time component — fire, gas, electricity |

### `enemies`
One row per enemy type with faction and encounter weight.

| Field | Description |
|---|---|
| `main_health` | Total health pool — enemy dies when this reaches 0 |
| `encounter_weight` | 0–1 spawn frequency weight used in faction score calculation |
| `enemy_class` | fodder / light / medium / heavy / superheavy / miniboss |

### `enemy_hit_zones`
One row per body part per enemy. This is the core of the damage model.

| Field | Description |
|---|---|
| `armor_value` | 0–10 numeric armor value compared directly against weapon AP |
| `durability` | 0–100%. Portion of damage that uses durable_damage vs normal damage |
| `main_health_pct` | % of damage to this zone that transfers to enemy main health |
| `is_weak_point` | Flags the optimal zone to target |
| `is_fatal` | Destroying this zone kills the enemy regardless of main health |
| `explosion_immune` | Zone ignores explosive damage |

### `weapon_effectiveness`
Calculated by the pipeline. One row per weapon+enemy pair.
Never write to this table manually.

### `weapon_faction_scores`
Rolled-up scores per weapon per faction, weighted by encounter frequency.
Never write to this table manually.

---

## Damage Model

This is the actual Helldivers 2 damage system. Get this right or all calculations are wrong.

### Armor Penetration
AP and armor values are both numeric 0–10, compared directly:
- `weapon AP > enemy AV` → 100% damage (red hitmarker)
- `weapon AP == enemy AV` → 65% damage (white hitmarker)
- `weapon AP < enemy AV` → 0% damage (ricochet)

### Durability Calculation
Each hit calculates effective damage as a blend of normal and durable damage:

```
effective_damage = (damage * (1 - durability)) + (durable_damage * durability)
```

Example: weapon 200/50 against a part with 0.8 durability:
`(200 × 0.2) + (50 × 0.8) = 40 + 40 = 80 effective damage`

### Sustained DPS
```
time_to_empty = (magazine_size / fire_rate) * 60   // in seconds
sustained_dps = (magazine_size * damage_per_shot) / (time_to_empty + reload_time)
```

Beam weapons already express damage as DPS — skip this calculation.
Pellet weapons multiply per-shot damage by pellet_count before calculating.

### Effective DPS
```
effective_dps = sustained_dps * penetration_multiplier * durability_blend
```

### Breakpoint Score
```
breakpoint_score = 1 / shots_to_kill   // normalized to 0–1 across weapon pool
```

### Faction Score
```
faction_score = Σ (enemy.encounter_weight × weapon_effectiveness[weapon][enemy]) 
                / Σ (enemy.encounter_weight)
```

---

## Data Source

**Primary:** `helldivers.io/Weapons` and `helldivers.io/Enemies`
This site is run by the same person who datamines the game binary (github.com/shalzuth/HelldiversData).
Data is from actual game files, not community estimates.

**Patch detection:** Watch `github.com/shalzuth/HelldiversData` for new commits.
A new commit means game data changed — trigger a pipeline re-run.

**Community API:** `api.helldivers2.dev` covers live war/campaign data only.
It has no weapon or enemy stat data — do not use it for this project.

### Helldivers.io Damage String Format
```
Projectile 90/23 (ap 3/3/3/1) (k 10/15/12)
x11 Projectile 30/6 (ap 2/2/2/0) (k 10/15/10)         ← pellet prefix
Beam DPS 350/70 (ap 2/2/2/0) (k 10/0/0)                ← beam weapon
Charge (time 0.45, 0.5, 3) Projectile 600/225 (ap 5/5/5/5) ← charge weapon
Projectile 100/50 (ap 2/2/2/0) --Explosion 100/100 (ap 3/0/0/0) (r 1/2/2)
--Fire DPS 50/50 (ap 4/4/4/0) (k 0/0/0) [Fire]         ← DoT component
```
Fields: `normal_damage/durable_damage (ap direct/slight/large/extreme) (k demo/knock/stagger)`

---

## Pipeline

Run scripts with the service key:
```bash
node --env-file=.env pipeline/scraper.js      # fetch and store raw game data
node --env-file=.env pipeline/calculator.js   # compute effectiveness, write scores
```

The scraper upserts on conflict — safe to re-run at any time.
The calculator deletes and rewrites effectiveness records on each run.

### GitHub Action Schedule
Pipeline runs every 12 hours via `.github/workflows/update-data.yml`.
Secrets required: `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`.
Manual trigger available via `workflow_dispatch`.

---

## Frontend Conventions

- Import the Supabase client from `src/lib/supabase.js` — never instantiate it elsewhere
- Use `VITE_SUPABASE_ANON_KEY` in frontend — never the service key
- Import tooltip/mechanics text from `pipeline/mechanics.js` — do not hardcode descriptions in components
- Tailwind only for styling — no CSS modules, no inline styles
- React Router for navigation

### Supabase Query Pattern
```javascript
// Joined query example
const { data } = await supabase
  .from('weapon_faction_scores')
  .select(`overall_score, faction, weapons(id, name, type, ap_direct, traits)`)
  .eq('faction', 'automatons')
  .order('overall_score', { ascending: false })
```

---

## Key Design Decisions

**Why pure stats over meta-scraping?**
Statistical analysis updates the moment the pipeline re-runs after a patch. Community meta
lags by days or weeks. This tool is more accurate than tier lists immediately after patches.

**Why helldivers.io over the community API?**
The community API has no weapon or enemy stats — it only covers the live galactic war.
helldivers.io is datamined from game files and is the most accurate source available.

**Why Supabase over static JSON?**
Enables future user features: saved loadouts, community voting, account-based preferences.
The free tier (500MB storage, 5GB bandwidth) is more than sufficient at current scale.

**Why precompute effectiveness records?**
Running damage calculations at request time would be slow and expensive. The pipeline
runs calculations on a schedule and stores results. The frontend only reads and renders —
no heavy computation at runtime.

---

## Faction Enemy Rosters (for reference)

**Terminids:** Scavenger, Warrior, Hive Guard, Stalker, Brood Commander, Nursing Spewer,
Bile Spewer, Charger, Bile Titan

**Automatons:** Trooper, Marauder, Commissar, Scout Strider, Berserker, Devastator
(multiple variants), Hulk (multiple variants), Tank, Factory Strider

**Illuminate:** Voteless, Watcher, Harvester, Overseer, Illuminate Tripod

---

## Do Not

- Do not write to `weapon_effectiveness` or `weapon_faction_scores` manually
- Do not import `SUPABASE_SERVICE_KEY` into any file under `src/`
- Do not hardcode tooltip or mechanic descriptions in components — use `mechanics.js`
- Do not use the community API (`api.helldivers2.dev`) for weapon or enemy data
- Do not add CSS files or styled-components — Tailwind only
- Do not commit `.env`
