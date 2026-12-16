# Hackathon educational review — December 15, 2026

Status: preliminary source audit; all changes are proposals pending bilingual and qualified human review. Do not merge or publish until approved. Baseline ddc9bada3b6ea44441e343744581fb060a1a5816. Review owner: project owner plus qualified first-aid reviewer, not yet assigned/confirmed. Live database overrides have not been checked.

| ID | Claim / location | Primary source (accessed 2026-12-15) | Applicability / version | Status |
|---|---|---|---|---|
| W01 | water items: bleach is for germs, not fuel or toxic chemicals | https://www.epa.gov/ground-water-and-drinking-water/emergency-disinfection-drinking-water | US EPA, current HTML | EN/HT corrected; review pending |
| W02 | water emergency quiz: 6% bleach question must specify still cloudy after filtering; no chemical hazard | same EPA guidance | US gallon; concentration-specific | EN/HT clarified; review pending |
| W03 | water planning and hurricane kit: water supply includes hygiene, not all consumed as drinking water | https://www.cdc.gov/water-emergency/about/cistern-safety-and-disasters-before-during-and-after.html | CDC Aug 20 2024; US planning guidance | EN/HT corrected; verify local adaptation |
| F01 | food room cooler and outage quiz: preserve safe temperature before warming; discard unsafe perishables | https://www.foodsafety.gov/food-safety-charts/food-safety-during-power-outage | US food safety chart | EN/HT corrected; review pending |
| FL01 | flooded private well: safe alternate source and local advice; boiling cannot remove chemicals | https://www.cdc.gov/water-emergency/about/how-to-disinfect-wells-after-an-emergency.html | CDC May 29 2025 | EN/HT corrected; review pending |
| H01 | hurricane simulation: home designated safe, obey evacuation orders, meters fictional | https://www.ready.gov/hurricanes | general hazard advice; verify local authority | EN/HT clarified; review pending |
| M01 | medical CPR: AED access and age/training distinctions, compression depth and stopping conditions | https://cpr.heart.org/en/resuscitation-science/cpr-and-ecc-guidelines/adult-basic-life-support | 2025 AHA adult BLS; clinical reviewer required | draft corrected Dec 16; sign-off pending |
| I01 | storm/survival infant feeding: ready-to-feed priority for formula-fed infants, safe preparation and feeding utensils | https://www.cdc.gov/infant-feeding-emergencies-toolkit/php/faqs.html | CDC Aug 12 2026; infant-feeding review | draft corrected Dec 16; sign-off pending |
| E01 | power-outage oxygen device: manufacturer-approved backup and contingency planning | https://www.ready.gov/power-outages | verify equipment-specific constraints | open |
| A01 | air/energy: alarm testing/placement, generator distances, exhaust and weather | https://www.cdc.gov/carbon-monoxide/about/index.html | US; check exact manufacturer/local rules | open |
| S01 | fire escape/extinguisher conditions and correct guidance | https://www.usfa.fema.gov/prevention/ | US; verify current page and local differences | open |
| G01 | emergency numbers and universal shelter assumptions, across all content | https://www.ifrc.org/document/public-awareness-and-public-education-disaster-risk-reduction-key-messages-2nd-edition | PAPE 2nd ed; localize by jurisdiction | open |

Additional work: audit every source, item, answer key, distractor, scenario branch and approved database-backed revision; verify translations with a fluent reviewer. Water and medical source headers claim historical review but are not proof of current revision sign-off. Require version-specific human approval. Review game incentives so a safe conservative choice is not treated as wrong or penalized for choosing safety over points. All essential emergency guidance should remain accessible without payment; assess current paywalls and Pi rewards separately. Tests cover structure/score gates, not factual truth, translation quality or certification.

Learning design: short missions, optional hints, explanatory feedback, retrieval review and progressively complex scenarios. Sailer & Homner (2020), doi:10.1007/s10648-019-09498-w; Agarwal et al. (2021), doi:10.1007/s10648-021-09595-9. Research informs design, does not establish efficacy for this game. Pilot targets (not results): 70–85% first-attempt noncritical accuracy, all critical misses remediated before mastery, optional equivalent pre/post and delayed recall, completion/enjoyment, no unnecessary identifiers. Test mobile, keyboard, 2D alternative and low-powered phones.

Release gates: complete review packet by Dec 22, qualified sign-off and isolated regression by Dec 28, freeze Dec 29, real demo Dec 30–31. Pi rules (https://minepi.com/pi-next/): all team members register; one submits; Mainnet Pi app eligibility, English name/description, compliant logo, actual preview images, PiNet, privacy policy, publicly accessible video at most 3 minutes. Official deadline Jan 5 2027 23:59 PST; internal Dec 31 Eastern. Console access and listing status unverified. No publishing without authorization.

Infrastructure: production and preview environment variable targets overlap (including database/auth); do not assume isolation. Automatic Vercel deployments disabled for this branch only. Preview migration guard is defense in depth, not proof of database isolation. No live payments, production data or portal changes. Before any preview, establish dedicated staging database, distinct secrets and sandbox integrations, and verify preview protections. Existing PR #1 is independent; do not merge or interfere. CI checks use no DB or payment secrets.

## December 16 — draft clinical and infant-feeding corrections

Sources rechecked December 16, 2026; applicability: US clinical/public health guidance, adaptable to local emergency services, not certification. Review owner: qualified clinical reviewer and fluent Haitian Creole reviewer, not yet confirmed. **No new clinical sign-off.**

| Claim | Location / commit | Source / version | Disposition |
|---|---|---|---|
| M01 adult arrest recognition, early emergency call, AED, adult CPR depth/rate and trained/untrained differences | medical.ts / bef9464 | [AHA adult BLS](https://cpr.heart.org/en/resuscitation-science/cpr-and-ecc-guidelines/adult-basic-life-support), 2025 | EN/HT draft corrected; clinical and language review pending |
| M02 tetanus history and referral | medical.ts / bef9464 | [CDC wound management](https://www.cdc.gov/tetanus/hcp/clinical-guidance/index.html), current HTML | EN/HT draft corrected; verify vaccination history conditions with clinician |
| I01 formula feeding during disasters | storm.ts / e8d0f58; hurricane72.ts / 63f6b30 | [CDC emergency feeding FAQs](https://www.cdc.gov/infant-feeding-emergencies-toolkit/php/faqs.html), Aug 2026; [formula preparation](https://www.cdc.gov/infant-toddler-nutrition/formula-feeding/preparation-and-storage.html), current HTML | EN/HT ready-to-feed preference, breastfeeding continuation and extra precautions; human review pending. Check alternate safe feeding paths if kit unavailable. |

Regression assertions added in ed2b0b7. Previous workflow 49551596568 passed npm ci, lint and content-audit tests; new revision requires separate results. No preview or live database override validation. Main independently advanced to b52bd617 (Pi payout changes); reconcile on a feature branch before full acceptance, no main merge. Official Pi Next rules rechecked Dec 16 at https://minepi.com/pi-next/; registration and portal status remain unverified.

Human review packet: verify each translated CPR/AED and tetanus answer and explanation; confirm adult-only versus infant/child instructions, emergency-number localization and safe referral. Review infant feeding options including safe alternatives when supplies unavailable; do not mark mastery or sign-off on structural tests alone. Remaining first aid and alarm/fire/electrical claims, UI accessibility and scoring pathways remain open.
