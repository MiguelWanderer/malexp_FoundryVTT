# malexp_FoundryVTT
FoundryVTT module, bringing in the community currated Maledictum Expanded homebrew expansion for the Imperium Maledictum game system.

# Usage
- Go to [Releases](https://github.com/meins111/malexp_FoundryVTT/releases)
- Copy the link to the latest version's manifest.json file
- Go to foundry setup screen, then to Add-On Modules
- Install Module
- Paste link to the manifest.json into the field at the bottom of the Install Module screen
- Press Install
- Start foundry world once install is completed
- Active the Module in the Module Settings

## Status
### Expanded Talents
Contains many more talents, mostly imported from the older FFG 40k titles, especially from Only War, Rogue Trader and Dark Heresy 1&2.
- [x] Import Data
- [x] Create prerequisite rules
- [x] Import Expanded Talents

<details>
  <summary>List of automated talents:</summary>
  
- Sound Constitution
- Superior Chirurgeon / Nerves of Steel (+x SL type talents)
- Talented (x)
- Death or Glory
- Die Hard
- Formidable
- Hardened Soul
- Last Man Standing
- Resistance (x)
- Shield Wall
- Bulwark of Faith
- Unshakeable Faith
- Urge the Penitent
- Decadence
- Potentia Coil Induction
- Skilled Rider (contextual +10 tests from actor-sheet actions)
- Warp Shield
- Accustomed to Crowds (free Awareness action; terrain and Reaction resolution still require GM adjudication)
- Bloodhound (mark one prey per mission and gain Advantage when targeting it for Navigation (Tracking))
- Cat Fall (+20 to Athletics (Jump); fall distance adjustment still requires GM adjudication)
- Coward's Grace (automatically increases Speed with the Flee action; does not add another boost when Adrenaline Acceleration is owned; advancement restriction requires GM adjudication)
- Enviable Grace (prevents Restrained (Minor); terrain and narrow-space movement require GM adjudication)
- Surefoot Wayfinder (once-per-session Navigation (Tracking) reroll; terrain movement still requires GM adjudication)
- Ace Operator (prompt to spend Fate and adjust failed Piloting/Riding SL)
- Best of the Best (wins tied opposed Piloting/Riding Tests)
- Drop Trooper (actor-sheet action for a Grav-Chute Dodge reroll; chute duration is manual)
- Hotspot Pilot (prompt to suffer Fatigued (Minor) and adjust Piloting/Riding SL)
- Mounted Warrior (prepare the next standard weapon attack from a moving vehicle/mount; environmental modifiers and special vehicle attacks may need manual handling)
- Push the Limit (optional +2 SL once per combat round; rolls 1d5 on a triggered critical, table application is manual)
- Ambush (bonus damage against a manually marked surprised target; the GM must adjudicate Surprise)
- Deference for Darkness (+2 SL on relevant Stealth Tests and attacks while hidden in Dark/Poorly Lit zones; successful Hide Tests track Hidden automatically)
- Accelerated Repairs (+20 on the Rush Job Engineering Test and a Careful Repairs time reminder; base repair time is task-specific)
- Armor-Monger (assign Intelligence Bonus Armor Points by hit location; applies only while wearing covering armor; daily maintenance is manual)
- Battlefield Tech-Wrigth (choose how many distraction-based Disadvantages to ignore or gain +10 for poor tools/conditions on the next Tech Test)
- Rite of Static Overload (Challenging Tech (Augmetics) Test and linked cybernetic weapon attacks gain Stunned; duration/-4 SL shut down is tracked, while verifying eligible limbs and disabling unlinked attacks/equipment require GM adjudication)
- Telecryptographer (+2 SL to initiated Tech (Security) jam/intercept/decode Tests; encryption threshold is recorded, bypass is adjudicated by the GM)
- Weapon-Tech (once per combat as a Free Action, enhance an equipped Las/Melta/Plasma/Power weapon until your next turn for Intelligence Bonus damage and Penetrating, if the weapon has that trait)
</details>

### Expanded Armouries
Contains many more item options (weapons, armor, drugs, wargear, etc) from various sources.
- [ ] Import Data
  - [x] Weapons
  - [ ] Armor
  - [ ] Gear
  - [ ] Cybernetics
  - [ ] Consumables
- [ ] Automate complex items, like cybernetic and drugs which may require writing effects
- [x] Inject Expanded Weapon Traits to ImpMal system
- [ ] Add automation rules for new traits
  - [x] Inflict (x)
  - [x] Twin-Linked, Triple-Linked, Quad-Linked
  - [x] Gyro-Stabilized
  - [x] Transonic
  - [x] Sanctified
  - [x] Vespid
  - [x] Haywire
  - [x] Luminagen
  - [x] Phase
  - [x] Grav
  - [x] Accurate
  - [x] Fast

#### Protection Maker
The protection maker generates Foundry protection items from `rawdata/armor_src.json` and writes them to `packs/malexp_protection`, grouped into folders by source. Run it from the repository root after updating the source JSON:

```bash
npm run generateProtection
```

This command replaces the existing contents of `packs/malexp_protection`, so review the generated files before committing them. To make the generated protection items available in Foundry, run `npm run build` afterwards and follow the Json-to-Foundry workflow below.

### Expanded Bestiary
- [x] Import Star Children (credits: Stexinator)
- [x] Import Necron (credits: Miguel)
- [x] Import Adeptus Mechanicus (credits: Miguel)
- [x] Import Aeldari (credits: Miguel)
- [x] Import Drukhari (credits: Miguel)
- [x] Import Hostile Fauna (credits: Miguel)
- [x] Import Heretics (credits: Miguel)
- [x] Import Legiones Daemonica (credits: Miguel)
- [x] Import Star Children (credits: Miguel)
- [x] Import Tau Empire (credits: Miguel)
- [x] Import Adeptus Administratum (credits: Miguel)
- [x] Import Adeptus Arbites (credits: Miguel)
- [x] Import Adeptus Ministorum (credits: Miguel)
- [x] Import Adeptus Astra Militarum (credits: Miguel)
- [x] Import Infractionists (credits: Miguel)
- [x] Import Inquisition (credits: Miguel)
- [x] Import Logos Historica Veritus (credits: Miguel)
- [x] Import Magistratum Imperialis (credits: Miguel)
- [x] Import Logos Historica Veritus (credits: Miguel)
- [x] Import Navis Imperialis (credits: Miguel)
- [x] Import Naviagor Houses (credits: Miguel)
- [x] Import Planetary Government (credits: Miguel)
- [x] Import Orks (credits: Miguel)

### Expanded Character Creation
- [ ] Import New Species
  - [x] Ogryns (Species PoC as transfer Item)
- [ ] Import Origins
- [ ] Import Factions

# Changelog
- v1.0.0: Initial module setup with talents only.
- v1.0.2: Weapon import, release script
- v1.1.0: First Bestiary entries
- v1.2.0: Ogryn PoC, more Bestiary
- v1.3.0: Necrons & AdMech Bestiary
- v1.4.0: Improved Weapon Traits, Bestiary imports: Necrons, Tau, Drukhari, Aeldari, Heretics, Daemons, Star Children, Hostile Fauna
- v1.5.0: Automation for more weapon traits and talents, Bestairy imports for: Administratum, Arbites, Ministorum, Nobility, Naviagor, Astra Militarum, Infractionsis, Orks, Planetary Government, Magistratum (and more)

# Development
**Setup:** Make sure you have npm and nodejs (20+) installed. Run `npm install` in the repository root folder.

## Workflow: Foundry-to-git
1. Make changes in foundry.
2. Lock the compendium once changes are done. Shutdown foundry world.
3. Copy foundry ldb file from the module to `build/packs/`
4. Run `npm run extractPacks`
5. Review and Commit changes applied to the extracted json files in `packs/...`

## Workflow: Json-to-Foundry
1. Make changes to json files under `packs/...`
2. Run `npm run build` to pack json's into *.ldb file
3. Shutdown foundry. Copy ldb file over the existing one in foundry module/data
4. Start foundry and check changes

## Release
There is a github action hooked to making a new release, that will pack the json content from `packs/...` into ldb(s), adjust the module version in `module.json` and create a release zip artifact.
Adjust the version number in [module.json](module.json) - it will be used to name the packed release file.


