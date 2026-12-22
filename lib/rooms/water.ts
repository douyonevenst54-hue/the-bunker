// Draft Dec 21, 2026 safety-review candidate — exact bilingual qualified human sign-off still required.
import type { Room } from "./types";

export const waterRoom: Room = {
 "id": "water",
 "n": 1,
 "emoji": "💧",
 "sortWeight": 0.3,
 "next": "medical",
 "ui": {
  "en": {
   "room": "Room 1 · Water Management",
   "title": "Safe water for everyone",
   "intro1": "A family of five is coming to your bunker. Without safe water, people can only survive a few days.",
   "intro2": "Your mission: pick the right supplies, store them safely, figure out how much you need, then get through a hurricane.",
   "catSort": "Choosing supplies"
  },
  "ht": {
   "room": "Chanm 1 · Jesyon Dlo",
   "title": "Dlo pwòp pou tout moun",
   "intro1": "Yon fanmi senk moun ap vin nan bunker ou a. San dlo pwòp, moun ka viv sèlman kèk jou.",
   "intro2": "Misyon ou: chwazi bon materyèl yo, sere yo san danje, kalkile konbyen ou bezwen, epi travèse yon siklòn.",
   "catSort": "Chwazi materyèl"
  }
 },
 "items": [
  {
   "e": "/icons/water-bottle.svg",
   "b": "u",
   "en": [
    "Sealed store-bought bottled water",
    "Unopened commercial water is the safest water to store. Keep it sealed until you need it."
   ],
   "ht": [
    "Dlo nan boutèy ki sele, achte nan magazen",
    "Dlo komèsyal ki poko louvri se dlo ki pi an sekirite pou sere. Kite l fèmen jiskaske ou bezwen l."
   ]
  },
  {
   "e": "/icons/water-jug.svg",
   "b": "u",
   "en": [
    "Food-grade 5-gallon water jugs",
    "Containers made for drinking water won't leak chemicals into it. Look for food-grade plastic."
   ],
   "ht": [
    "Galon dlo 5 galon fèt pou manje",
    "Resipyan ki fèt pou dlo pou bwè pa lage pwodui chimik nan dlo a. Chèche plastik ki fèt pou manje."
   ]
  },
  {
   "e": "/icons/milk-jug.svg",
   "b": "a",
   "en": [
    "Old milk jugs",
    "Milk proteins and sugars can't be fully washed out, so bacteria grow. The plastic also breaks down and leaks."
   ],
   "ht": [
    "Vye galon lèt",
    "Pwoteyin ak sik lèt la pa janm soti nèt, kidonk mikwòb pouse ladan. Plastik la kraze epi li koule tou."
   ]
  },
  {
   "e": "/icons/soda-bottle.svg",
   "b": "u",
   "en": [
    "Clean 2-liter soda bottles",
    "If you reuse bottles, FEMA says soda bottles are the right choice. Wash and sanitize them first."
   ],
   "ht": [
    "Boutèy kola 2 lit ki pwòp",
    "Si w ap reitilize boutèy, FEMA di boutèy kola se bon chwa a. Lave yo epi dezenfekte yo anvan."
   ]
  },
  {
   "e": "🪣",
   "b": "a",
   "en": [
    "Bucket that held paint or chemicals",
    "You can't clean out chemicals well enough to make the bucket safe for drinking water."
   ],
   "ht": [
    "Bokit ki te gen penti oswa pwodui chimik",
    "Ou pa ka netwaye pwodui chimik yo ase pou bokit la vin san danje pou dlo pou bwè."
   ],
   "critical": true
  },
  {
   "e": "🧴",
   "b": "u",
   "en": [
    "Suitable plain unscented household chlorine bleach",
    "Prefer safe bottled water; boil if local instructions permit. If boiling is impossible and the risk is germs, use suitable unscented chlorine bleach only as instructed for the exact concentration. Use safe bottled water or local health guidance; never use water suspected of fuel, toxic chemicals or radioactive contamination. Boiling or disinfecting cannot make that water safe."
   ],
   "ht": [
    "Klowòks likid senp san odè ki apwopriye",
    "Prefere dlo nan boutèy san danje; bouyi si konsèy lokal pèmèt sa. Si bouyi pa posib epi risk la se mikwòb, sèvi ak klowòks san odè ki apwopriye sèlman dapre enstriksyon konsantrasyon egzak la. Sèvi ak dlo nan boutèy san danje oswa suiv konsèy sante lokal; pa janm itilize dlo ou sispèk ki gen konbistib, pwodui chimik toksik oswa materyèl radyoaktif. Bouyi oswa dezenfekte pa rann dlo sa a san danje."
   ]
  },
  {
   "e": "🌸",
   "b": "a",
   "en": [
    "Scented or “splashless” bleach",
    "Scented, color-safe, or splashless bleach has added chemicals or is too weak. Never use it on drinking water."
   ],
   "ht": [
    "Klowòks ki gen odè oswa “splashless”",
    "Klowòks ki gen odè oswa ki “splashless” gen lòt pwodui chimik ladan l oswa li twò fèb. Pa janm mete l nan dlo pou bwè."
   ],
   "critical": true
  },
  {
   "e": "/icons/dropper.svg",
   "b": "u",
   "en": [
    "Eyedropper",
    "You measure bleach in drops. A dropper keeps the dose accurate."
   ],
   "ht": [
    "Konngout",
    "Klowòks la mezire an gout. Yon konngout ede w mete bon kantite a."
   ]
  },
  {
   "e": "🍲",
   "b": "u",
   "en": [
    "Pot and a safe way to heat it",
    "Boiling is the surest way to kill germs. Never run a gas stove or grill inside a closed space."
   ],
   "ht": [
    "Chodyè ak yon fason san danje pou chofe l",
    "Bouyi dlo se fason ki pi sèten pou touye mikwòb. Pa janm sèvi ak recho gaz oswa griy anndan yon kote ki fèmen."
   ]
  },
  {
   "e": "/icons/filter.svg",
   "b": "u",
   "en": [
    "Clean cloths or coffee filters",
    "Cloudy water must be filtered or settled first. Germ killers work poorly on dirty water."
   ],
   "ht": [
    "Twal pwòp oswa filt kafe",
    "Fòk ou filtre dlo ki twoub la oswa kite l repoze anvan. Bagay ki touye mikwòb yo pa mache byen nan dlo sal."
   ]
  },
  {
   "e": "⛲",
   "b": "s",
   "en": [
    "Decorative water fountain",
    "Nice to look at, but it wastes space and water. Every gallon counts."
   ],
   "ht": [
    "Ti fontèn dekorasyon",
    "Li bèl, men li pran plas epi li gaspiye dlo. Chak galon konte."
   ]
  },
  {
   "e": "🎈",
   "b": "s",
   "en": [
    "Water balloons",
    "Fun, but no use for survival. Save the space and water."
   ],
   "ht": [
    "Blad dlo pou jwe",
    "Li amizan, men li pa itil pou siviv. Sere plas la ak dlo a."
   ]
  }
 ],
 "stages": [
  {
   "key": "place",
   "kind": "place",
   "w": 0.2,
   "label": {
    "en": "Stage 2 · Place",
    "ht": "Etap 2 · Plase"
   },
   "cat": {
    "en": "Safe placement",
    "ht": "Plase san danje"
   },
   "zones": [
    {
     "id": "shelf",
     "label": {
      "en": "Cool, dark shelf off the floor",
      "ht": "Etajè fre, nan nwa, pa atè"
     },
     "x": 10,
     "y": 10,
     "w": 165,
     "h": 87
    },
    {
     "id": "high",
     "label": {
      "en": "High locked cabinet",
      "ht": "Kabinè wo ki fèmen akle"
     },
     "x": 185,
     "y": 10,
     "w": 165,
     "h": 87
    },
    {
     "id": "kitchen",
     "label": {
      "en": "Kitchen counter",
      "ht": "Kontwa kwizin nan"
     },
     "x": 10,
     "y": 107,
     "w": 165,
     "h": 87
    },
    {
     "id": "window",
     "label": {
      "en": "Sunny window ledge",
      "ht": "Rebò fenèt nan solèy"
     },
     "x": 185,
     "y": 107,
     "w": 165,
     "h": 87
    },
    {
     "id": "fuel",
     "label": {
      "en": "Next to fuel & paint cans",
      "ht": "Bò galon gaz ak penti"
     },
     "x": 10,
     "y": 204,
     "w": 165,
     "h": 87
    },
    {
     "id": "kids",
     "label": {
      "en": "Kids' play corner (low, open)",
      "ht": "Kwen jwèt timoun (ba, louvri)"
     },
     "x": 185,
     "y": 204,
     "w": 165,
     "h": 87
    }
   ],
   "items": [
    {
     "id": "jugs",
     "e": "/icons/water-jug.svg",
     "name": {
      "en": "Water jugs",
      "ht": "Galon dlo"
     },
     "ok": [
      "shelf"
     ],
     "unsafe": [
      "fuel"
     ],
     "why": {
      "ok": {
       "en": "Cool, dark and off the floor keeps stored water fresh.",
       "ht": "Yon kote fre, nan nwa, pa atè kenbe dlo a fre."
      },
      "wrong": {
       "en": "Heat and sun spoil stored water and weaken plastic. Keep it cool and dark.",
       "ht": "Chalè ak solèy gate dlo ou sere a epi yo fè plastik la fèb. Kenbe l fre e nan nwa."
      },
      "unsafe": {
       "en": "Fuel and paint fumes can get into plastic jugs and contaminate the water.",
       "ht": "Lafimen gaz ak penti ka antre nan galon plastik yo epi kontamine dlo a."
      }
     }
    },
    {
     "id": "bleach",
     "e": "🧴",
     "name": {
      "en": "Bleach & eyedropper",
      "ht": "Klowòks ak konngout"
     },
     "ok": [
      "high"
     ],
     "unsafe": [
      "kids"
     ],
     "why": {
      "ok": {
       "en": "Up high and locked: children can't reach it, and it can't spill on food or water.",
       "ht": "Wo epi fèmen akle: timoun pa ka rive ladan l, epi li pa ka koule sou manje oswa dlo."
      },
      "wrong": {
       "en": "Bleach needs its own high, locked spot, away from food, water and children.",
       "ht": "Klowòks bezwen pwòp kote pa l, wo e fèmen akle, lwen manje, dlo ak timoun."
      },
      "unsafe": {
       "en": "Within a child's reach, bleach can poison or burn. Always store it up high and locked.",
       "ht": "Si timoun ka rive ladan l, klowòks ka anpwazonnen oswa brile yo. Toujou sere l wo epi fèmen akle."
      }
     }
    },
    {
     "id": "pot",
     "e": "🍲",
     "name": {
      "en": "Pot for boiling water",
      "ht": "Chodyè pou bouyi dlo"
     },
     "ok": [
      "kitchen"
     ],
     "why": {
      "ok": {
       "en": "Right where you cook, ready to boil water fast.",
       "ht": "Kote ou kwit manje a, pare pou bouyi dlo vit."
      },
      "wrong": {
       "en": "Keep the pot where you cook so you can boil water quickly when you need to.",
       "ht": "Kenbe chodyè a kote ou kwit manje pou ou ka bouyi dlo vit lè ou bezwen."
      }
     }
    },
    {
     "id": "filters",
     "e": "/icons/filter.svg",
     "hint": {
      "en": "Filters clean cloudy water BEFORE you disinfect it. Keep them with your water supplies.",
      "ht": "Filtè yo netwaye dlo twoub ANVAN ou trete l. Kenbe yo ak pwovizyon dlo ou yo."
     },
     "name": {
      "en": "Clean cloths & coffee filters",
      "ht": "Twal pwòp ak filt kafe"
     },
     "ok": [
      "kitchen",
      "shelf"
     ],
     "why": {
      "ok": {
       "en": "Clean, dry and close to where you treat water.",
       "ht": "Pwòp, sèk, epi toupre kote ou trete dlo a."
      },
      "wrong": {
       "en": "Filters clean cloudy water BEFORE you disinfect it. Keep them clean and dry, with your water supplies or near where you cook.",
       "ht": "Filtè yo netwaye dlo twoub ANVAN ou trete l. Kenbe yo pwòp e sèk, ak pwovizyon dlo ou yo oswa toupre kote ou kwit manje."
      }
     }
    }
   ]
  },
  {
   "key": "store",
   "w": 0.2,
   "label": {
    "en": "Stage 3 · Store",
    "ht": "Etap 3 · Sere"
   },
   "cat": {
    "en": "Safe storage",
    "ht": "Sere san danje"
   },
   "qs": [
    {
     "en": {
      "q": "Where should you store the water containers?",
      "o": [
       "In a cool, dark place, off bare concrete, away from chemicals",
       "Next to the gasoline and paint cans",
       "By the sunny window so you can see the levels",
       "On top of the generator to save space"
      ],
      "x": "Heat, light and nearby chemicals all spoil stored water. Pick a cool, dark spot away from fuel and toxic products."
     },
     "ht": {
      "q": "Ki kote ou dwe sere resipyan dlo yo?",
      "o": [
       "Nan yon kote ki fre, ki fè nwa, pa atè sou beton, lwen pwodui chimik",
       "Bò kote galon gazolin ak penti yo",
       "Bò fenèt la nan solèy pou w ka wè nivo a",
       "Sou tèt jeneratè a pou ekonomize plas"
      ],
      "x": "Chalè, limyè ak pwodui chimik ki toupre gate dlo ou sere a. Chwazi yon kote ki fre, ki fè nwa, lwen gaz ak pwodui toksik."
     },
     "a": 0
    },
    {
     "en": {
      "q": "You filled your own containers with tap water. How often should you replace it?",
      "o": [
       "Never, water doesn't expire",
       "Every 6 months",
       "Every 5 years",
       "Only if it smells bad"
      ],
      "x": "Ready.gov recommends replacing water you stored yourself every six months. Store-bought water: follow the date on the bottle."
     },
     "ht": {
      "q": "Ou ranpli resipyan ou yo ak dlo tiyo. Chak konbyen tan ou dwe chanje l?",
      "o": [
       "Pa janm, dlo pa ekspire",
       "Chak 6 mwa",
       "Chak 5 an",
       "Sèlman si li gen move odè"
      ],
      "x": "Ready.gov rekòmande pou chanje dlo ou sere tèt ou chak sis mwa. Dlo ki soti nan magazen: swiv dat ki sou boutèy la."
     },
     "a": 1
    },
    {
     "en": {
      "q": "What should you write on each container?",
      "o": [
       "Nothing",
       "Your name",
       "“DRINKING WATER” and the date you filled it",
       "The brand of the container"
      ],
      "x": "A label stops mix-ups and tells you when it's time to rotate the water."
     },
     "ht": {
      "q": "Kisa ou dwe ekri sou chak resipyan?",
      "o": [
       "Anyen",
       "Non ou",
       "“DLO POU BWÈ” ak dat ou te ranpli l",
       "Mak resipyan an"
      ],
      "x": "Yon etikèt anpeche konfizyon epi li di w ki lè pou chanje dlo a."
     },
     "a": 2
    }
   ]
  },
  {
   "key": "calc",
   "w": 0.2,
   "label": {
    "en": "Stage 4 · Calculate",
    "ht": "Etap 4 · Kalkile"
   },
   "cat": {
    "en": "Planning amounts",
    "ht": "Planifye kantite"
   },
   "qs": [
    {
     "en": {
      "q": "Planning minimum: 1 US gallon per person per day. How much for 5 people for 30 days?",
      "o": [
       "30 US gallons",
       "75 US gallons",
       "150 US gallons",
       "300 US gallons"
      ],
      "x": "5 × 1 US gallon × 30 = 150 US gallons (about 568 L). This is a planning exercise for drinking, cooking and hygiene; needs vary. Find more safe water or assistance rather than restricting drinking water below your needs."
     },
     "ht": {
      "q": "Minimòm planifikasyon: 1 galon ameriken pa moun pa jou. Konbyen pou 5 moun pandan 30 jou?",
      "o": [
       "30 galon ameriken",
       "75 galon ameriken",
       "150 galon ameriken",
       "300 galon ameriken"
      ],
      "x": "5 × 1 galon ameriken × 30 = 150 galon ameriken (apeprè 568 L). Se yon egzèsis planifikasyon pou bwè, kwit manje ak lijyèn; bezwen yo varye. Chèche plis dlo san danje oswa asistans olye ou limite dlo pou bwè pi ba pase bezwen ou."
     },
     "a": 2
    },
    {
     "en": {
      "q": "Grandma is sick, a mother is breastfeeding, and it's very hot. What changes?",
      "o": [
       "Nothing, 1 gallon is always enough",
       "Plan for MORE water",
       "Give them less so the kids get more"
      ],
      "x": "Children, nursing mothers, sick people and hot weather all raise water needs. 1 gallon is the floor, not the ceiling."
     },
     "ht": {
      "q": "Grann malad, yon manman ap bay tete, epi fè cho anpil. Kisa ki chanje?",
      "o": [
       "Anyen, 1 galon toujou ase",
       "Planifye PLIS dlo",
       "Ba yo mwens pou timoun yo ka jwenn plis"
      ],
      "x": "Timoun, manman k ap bay tete, moun malad ak gwo chalè fè moun bezwen plis dlo. 1 galon se minimòm nan, se pa maksimòm nan."
     },
     "a": 1
    },
    {
     "en": {
      "q": "You can't afford 30 days of water right now. Where should a real family start?",
      "o": [
       "Don't bother unless you can do 30 days",
       "At least 3 days, then build toward 2 weeks or more",
       "One bottle per person"
      ],
      "x": "Ready.gov: keep at least a several-day supply, and aim for two weeks. Start small and build up."
     },
     "ht": {
      "q": "Ou pa gen mwayen pou achte dlo pou 30 jou kounye a. Ki kote yon fanmi dwe kòmanse?",
      "o": [
       "Pa fatige w si ou pa ka fè 30 jou",
       "Omwen 3 jou, epi ogmante l pou rive 2 semèn oswa plis",
       "Yon boutèy pa moun"
      ],
      "x": "Ready.gov: kenbe dlo pou omwen kèk jou, epi vize de semèn. Kòmanse piti epi ogmante."
     },
     "a": 1
    }
   ]
  },
  {
   "key": "emerg",
   "w": 0.3,
   "label": {
    "en": "Stage 5 · Emergency",
    "ht": "Etap 5 · Ijans"
   },
   "cat": {
    "en": "Emergency response",
    "ht": "Reyaksyon nan ijans"
   },
   "scene": {
    "en": "🌀 Hurricane",
    "ht": "🌀 Siklòn"
   },
   "qs": [
    {
     "en": {
      "q": "Hurricane passed. Your stored water is low and the tap water comes out brown and cloudy. Officials issued a boil-water notice. What do you do FIRST?",
      "o": [
       "Drink it quickly before it gets worse",
       "Let it settle, then filter it through a clean cloth",
       "Add bleach right away without filtering",
       "Wait until it looks clear, then drink it"
      ],
      "x": "Under a boil-water advisory for germs, use safe bottled water if possible. Otherwise settle/filter cloudy water, then treat it as instructed; clear-looking water can still contain germs. Use safe bottled water or local health guidance; never use water suspected of fuel, toxic chemicals or radioactive contamination. Boiling or disinfecting cannot make that water safe."
     },
     "ht": {
      "q": "Siklòn nan pase. Dlo ou te sere a prèske fini, epi dlo tiyo a soti mawon e twoub. Otorite yo bay yon avi pou bouyi dlo. Kisa ou fè AN PREMYE?",
      "o": [
       "Bwè l vit anvan li vin pi mal",
       "Kite l repoze, epi filtre l nan yon twal pwòp",
       "Mete klowòks touswit san filtre",
       "Tann li sanble klè epi bwè l"
      ],
      "x": "Lè gen avi pou bouyi dlo pou mikwòb, sèvi ak dlo nan boutèy san danje si posib. Sinon kite dlo twoub la repoze, filtre l epi trete l dapre enstriksyon; menm dlo klè ka gen mikwòb. Sèvi ak dlo nan boutèy san danje oswa suiv konsèy sante lokal; pa janm itilize dlo ou sispèk ki gen konbistib, pwodui chimik toksik oswa materyèl radyoaktif. Bouyi oswa dezenfekte pa rann dlo sa a san danje."
     },
     "a": 1,
     "critical": true
    },
    {
     "en": {
      "q": "You can boil it. How long?",
      "o": [
       "Until the first bubbles appear",
       "A rolling boil for at least 1 minute",
       "10 seconds",
       "Just warm it up"
      ],
      "x": "In this EPA example, bring clear water to a rolling boil for at least 1 minute; above 5,000 ft (about 1,524 m), 3 minutes. Cool safely in a clean covered container. Follow local instructions; CDC uses a different high-altitude cutoff."
     },
     "ht": {
      "q": "Ou ka bouyi l. Pandan konbyen tan?",
      "o": [
       "Jiskaske premye ti boul yo parèt",
       "Bon bouyon pandan omwen 1 minit",
       "10 segonn",
       "Annik chofe l"
      ],
      "x": "Nan egzanp EPA sa a, fè dlo klè bouyi byen fò omwen 1 minit; pi wo pase 5,000 pye (apeprè 1,524 m), 3 minit. Kite l refwadi nan yon veso pwòp ki kouvri. Suiv enstriksyon lokal; CDC itilize yon lòt limit altitid."
     },
     "a": 1
    },
    {
     "en": {
      "q": "EPA practice example: boiling is impossible. The water is now clear, with no suspected chemical contamination, and local officials permit disinfection. Suitable unscented 6% chlorine bleach: how many drops per US gallon?",
      "o": [
       "2 drops",
       "8 drops",
       "16 drops",
       "A full cup"
      ],
      "x": "For this clear-water EPA 6% example: 8 drops per US gallon. EPA doubles that dose if water remains cloudy, colored or very cold. Other concentrations need their own EPA table; never improvise, and follow local health guidance."
     },
     "ht": {
      "q": "Egzanp pratik EPA: bouyi pa posib. Dlo a klè kounye a, ou pa sispèk kontaminasyon chimik, epi otorite lokal pèmèt dezenfeksyon. Klowòks san odè 6% ki apwopriye: konbyen gout pa galon ameriken?",
      "o": [
       "2 gout",
       "8 gout",
       "16 gout",
       "Yon tas plen"
      ],
      "x": "Pou egzanp EPA 6% ak dlo klè sa a: 8 gout pa galon ameriken. EPA double dòz sa a si dlo a toujou twoub, gen koulè oswa frèt anpil. Lòt konsantrasyon bezwen pwòp tablo EPA yo; pa enpwovize, epi suiv gid sante lokal."
     },
     "a": 1,
     "critical": true
    },
    {
     "en": {
      "q": "In this EPA example, after adding the correct bleach dose, how long before anyone drinks?",
      "o": [
       "Drink immediately",
       "Stir and wait 30 minutes",
       "Wait 3 days"
      ],
      "x": "Under the EPA protocol, stir and wait 30 minutes. If there is no slight chlorine smell, EPA says repeat the same dose once and wait another 15 minutes. Follow instructions and local advice; this is not a remedy for chemical contamination."
     },
     "ht": {
      "q": "Nan egzanp EPA sa a, apre ou mete bon dòz klowòks la, konbyen tan anvan moun bwè?",
      "o": [
       "Bwè l touswit",
       "Brase l epi tann 30 minit",
       "Tann 3 jou"
      ],
      "x": "Dapre pwotokòl EPA a, brase epi tann 30 minit. Si pa gen yon ti sant klò, EPA di repete menm dòz la yon fwa epi tann 15 minit anplis. Suiv enstriksyon ak konsèy lokal; sa pa yon solisyon pou kontaminasyon chimik."
     },
     "a": 1,
     "critical": true
    },
    {
     "en": {
      "q": "Flood water got into the tank and it smells like gasoline. Boil or bleach it?",
      "o": [
       "Boil it longer",
       "Double the bleach",
       "Neither. Don't drink it. Use stored water and call your local health department."
      ],
      "x": "Use safe bottled water or local health guidance; never use water suspected of fuel, toxic chemicals or radioactive contamination. Boiling or disinfecting cannot make that water safe."
     },
     "ht": {
      "q": "Dlo inondasyon antre nan rezèvwa a epi li santi gazolin. Bouyi l oswa mete klowòks?",
      "o": [
       "Bouyi l pi lontan",
       "Double klowòks la",
       "Ni youn ni lòt. Pa bwè l. Sèvi ak dlo ou sere a epi rele depatman sante lokal la."
      ],
      "x": "Sèvi ak dlo nan boutèy san danje oswa suiv konsèy sante lokal; pa janm itilize dlo ou sispèk ki gen konbistib, pwodui chimik toksik oswa materyèl radyoaktif. Bouyi oswa dezenfekte pa rann dlo sa a san danje."
     },
     "a": 2,
     "critical": true
    },
    {
     "en": {
      "q": "Day 20. Water is running low. What's the safe move?",
      "o": [
       "Cut everyone to one cup a day",
       "Drink what you need today, and look for safe water and outside help now",
       "Give it all to the adults"
      ],
      "x": "FEMA: never ration water. Drink what you need today, and start finding more safe water or help, including evacuation if officials call for it."
     },
     "ht": {
      "q": "Jou 20. Dlo a prèske fini. Kisa ki pi an sekirite?",
      "o": [
       "Bay chak moun yon tas pa jou sèlman",
       "Bwè sa ou bezwen jodi a, epi chèche dlo pwòp ak èd deyò kounye a",
       "Bay granmoun yo tout dlo a"
      ],
      "x": "FEMA: pa janm rasyone dlo. Bwè sa ou bezwen jodi a, epi kòmanse chèche plis dlo pwòp oswa èd, menm evakye si otorite yo mande l."
     },
     "a": 1
    }
   ]
  }
 ],
 "check": {
  "en": [
   "Plan at least 1 US gallon per person per day for drinking, cooking and hygiene; at least 3 days, 2 weeks if possible",
   "Use sealed bottled water or food-grade containers. No milk jugs, no chemical buckets",
   "Label each container “DRINKING WATER” with the date",
   "Replace water you bottled yourself every 6 months",
   "Keep water in a cool, dark place away from fuel and chemicals",
   "Suitable unscented chlorine bleach and dropper; follow concentration-specific label and health guidance",
   "Clean cloths or coffee filters for cloudy water",
   "A pot and a SAFE way to boil water (never a grill indoors)",
   "Use safe bottled water or local health guidance; never use water suspected of fuel, toxic chemicals or radioactive contamination. Boiling or disinfecting cannot make that water safe."
  ],
  "ht": [
   "Planifye omwen 1 galon ameriken pa moun pa jou pou bwè, kwit manje ak lijyèn; omwen 3 jou, 2 semèn si posib",
   "Sèvi ak dlo nan boutèy ki sele oswa resipyan ki fèt pou manje. Pa galon lèt, pa bokit pwodui chimik",
   "Ekri “DLO POU BWÈ” ak dat la sou chak resipyan",
   "Chanje dlo ou te mete nan boutèy tèt ou chak 6 mwa",
   "Sere dlo a nan yon kote ki fre, ki fè nwa, lwen gaz ak pwodui chimik",
   "Klowòks san odè ki apwopriye ak konngout; suiv etikèt pou konsantrasyon an ak konsèy sante",
   "Twal pwòp oswa filt kafe pou dlo twoub",
   "Yon chodyè ak yon fason SAN DANJE pou bouyi dlo (pa janm griy anndan kay)",
   "Sèvi ak dlo nan boutèy san danje oswa suiv konsèy sante lokal; pa janm itilize dlo ou sispèk ki gen konbistib, pwodui chimik toksik oswa materyèl radyoaktif. Bouyi oswa dezenfekte pa rann dlo sa a san danje."
  ]
 },
 "sources": [
  [
   "EPA · Emergency Disinfection of Drinking Water",
   "https://www.epa.gov/ground-water-and-drinking-water/emergency-disinfection-drinking-water"
  ],
  [
   "Ready.gov (FEMA) · Water",
   "https://www.ready.gov/water"
  ],
  [
   "CDC · Emergency water supply",
   "https://www.cdc.gov/water-emergency/about/how-to-create-and-store-an-emergency-water-supply.html"
  ],
  [
   "CDC · Make water safe in an emergency",
   "https://www.cdc.gov/water-emergency/about/"
  ]
 ]
};
