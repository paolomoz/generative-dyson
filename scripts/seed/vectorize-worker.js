
// Vectorize Seeding Worker
// Deploy this worker and call it once to seed the Vectorize index

export default {
  async fetch(request, env) {
    if (request.method !== 'POST') {
      return new Response('POST to this endpoint to seed Vectorize', { status: 405 });
    }

    const documents = [
  {
    "id": "product-V15-DETECT-ABSOLUTE",
    "text": "Product: Dyson V15 Detect Absolute. Category: vacuum - cordless. Series: V15. Dyson's most powerful cordless vacuum with laser dust detection and piezo sensor technology. Reveals microscopic dust on hard floors and automatically adjusts suction power.. Features: Laser dust detection, Piezo sensor, LCD screen shows particle count, Up to 60 min runtime, HEPA filtration, Hair screw tool. Tags: laser,detect,smart,pet-hair,allergy,hepa,powerful,cordless. Suction power: 230 AW. Runtime: 60 minutes. Weight: 3.1 kg. Filtration: Whole-machine HEPA",
    "metadata": {
      "type": "product",
      "sku": "V15-DETECT-ABSOLUTE",
      "name": "Dyson V15 Detect Absolute",
      "category": "vacuum",
      "subcategory": "cordless",
      "series": "V15",
      "price": 699.99,
      "feature_tags": "laser,detect,smart,pet-hair,allergy,hepa,powerful,cordless"
    }
  },
  {
    "id": "product-V15-DETECT-COMPLETE",
    "text": "Product: Dyson V15 Detect Complete. Category: vacuum - cordless. Series: V15. Complete cleaning system with additional accessories for whole-home cleaning. Features laser dust detection and intelligent suction adjustment.. Features: Laser dust detection, Piezo sensor, LCD screen, Up to 60 min runtime, HEPA filtration, 10 accessories included. Tags: laser,detect,smart,pet-hair,allergy,hepa,powerful,cordless,complete. Suction power: 230 AW. Runtime: 60 minutes. Weight: 3.1 kg. Filtration: Whole-machine HEPA",
    "metadata": {
      "type": "product",
      "sku": "V15-DETECT-COMPLETE",
      "name": "Dyson V15 Detect Complete",
      "category": "vacuum",
      "subcategory": "cordless",
      "series": "V15",
      "price": 749.99,
      "feature_tags": "laser,detect,smart,pet-hair,allergy,hepa,powerful,cordless,complete"
    }
  },
  {
    "id": "product-GEN5-DETECT-ABSOLUTE",
    "text": "Product: Dyson Gen5detect Absolute. Category: vacuum - cordless. Series: Gen5. The most powerful Dyson cordless vacuum ever. Gen5 Hyperdymium motor generates 262 AW of suction. Detects dust down to 0.1 microns.. Features: 262 AW suction, Gen5 Hyperdymium motor, 0.1 micron detection, LCD screen, Up to 70 min runtime, Root-cyclone technology. Tags: most-powerful,gen5,detect,smart,pet-hair,allergy,hepa,cordless. Suction power: 262 AW. Runtime: 70 minutes. Weight: 3.2 kg. Filtration: Whole-machine HEPA",
    "metadata": {
      "type": "product",
      "sku": "GEN5-DETECT-ABSOLUTE",
      "name": "Dyson Gen5detect Absolute",
      "category": "vacuum",
      "subcategory": "cordless",
      "series": "Gen5",
      "price": 949.99,
      "feature_tags": "most-powerful,gen5,detect,smart,pet-hair,allergy,hepa,cordless"
    }
  },
  {
    "id": "product-V12-DETECT-SLIM",
    "text": "Product: Dyson V12 Detect Slim. Category: vacuum - cordless. Series: V12. Lightweight cordless vacuum with laser dust detection. Weighs just 2.2kg for easy maneuverability. Perfect for smaller homes and quick clean-ups.. Features: Laser dust detection, Lightweight 2.2kg, Up to 60 min runtime, HEPA filtration, LCD screen. Tags: lightweight,laser,detect,smart,allergy,hepa,cordless,easy-to-use. Suction power: 150 AW. Runtime: 60 minutes. Weight: 2.2 kg. Filtration: Whole-machine HEPA",
    "metadata": {
      "type": "product",
      "sku": "V12-DETECT-SLIM",
      "name": "Dyson V12 Detect Slim",
      "category": "vacuum",
      "subcategory": "cordless",
      "series": "V12",
      "price": 549.99,
      "feature_tags": "lightweight,laser,detect,smart,allergy,hepa,cordless,easy-to-use"
    }
  },
  {
    "id": "product-V8-ABSOLUTE",
    "text": "Product: Dyson V8 Absolute. Category: vacuum - cordless. Series: V8. Versatile cordless vacuum for all floor types. Includes soft roller cleaner head for hard floors and motorized head for carpets.. Features: 40 min runtime, Two cleaner heads, HEPA filtration, Transforms to handheld, Whole-machine filtration. Tags: value,versatile,allergy,hepa,cordless,lightweight. Suction power: 115 AW. Runtime: 40 minutes. Weight: 2.6 kg. Filtration: Whole-machine filtration",
    "metadata": {
      "type": "product",
      "sku": "V8-ABSOLUTE",
      "name": "Dyson V8 Absolute",
      "category": "vacuum",
      "subcategory": "cordless",
      "series": "V8",
      "price": 399.99,
      "feature_tags": "value,versatile,allergy,hepa,cordless,lightweight"
    }
  },
  {
    "id": "product-PURIFIER-HOT-COOL",
    "text": "Product: Dyson Purifier Hot+Cool. Category: air - purifier. Series: Purifier. Purifies, heats and cools. HEPA H13 filter captures 99.97% of particles. Air Multiplier technology for powerful airflow.. Features: HEPA H13 filtration, Heating and cooling, Real-time air quality display, Night mode, App control, Voice control compatible. Tags: purifier,heater,cooler,hepa,allergy,smart,quiet. Weight: 5.7 kg",
    "metadata": {
      "type": "product",
      "sku": "PURIFIER-HOT-COOL",
      "name": "Dyson Purifier Hot+Cool",
      "category": "air",
      "subcategory": "purifier",
      "series": "Purifier",
      "price": 649.99,
      "feature_tags": "purifier,heater,cooler,hepa,allergy,smart,quiet"
    }
  },
  {
    "id": "product-PURIFIER-BIG-QUIET",
    "text": "Product: Dyson Purifier Big+Quiet Formaldehyde. Category: air - purifier. Series: Big+Quiet. Large room purifier with formaldehyde destruction. Covers up to 1000 sq ft. Whisper quiet operation at just 56dB.. Features: Formaldehyde destruction, 1000 sq ft coverage, 56dB quiet operation, HEPA H13, Activated carbon filter, App control. Tags: large-room,quiet,formaldehyde,hepa,allergy,smart. Weight: 8.2 kg",
    "metadata": {
      "type": "product",
      "sku": "PURIFIER-BIG-QUIET",
      "name": "Dyson Purifier Big+Quiet Formaldehyde",
      "category": "air",
      "subcategory": "purifier",
      "series": "Big+Quiet",
      "price": 899.99,
      "feature_tags": "large-room,quiet,formaldehyde,hepa,allergy,smart"
    }
  },
  {
    "id": "product-SUPERSONIC-ORIGIN",
    "text": "Product: Dyson Supersonic Origin. Category: hair - dryer. Series: Supersonic. Fast drying, no extreme heat. Digital motor V9 for powerful airflow. Intelligent heat control to protect hair from damage.. Features: Fast drying, Intelligent heat control, 3 speed settings, 4 heat settings, Cold shot, Magnetic attachments. Tags: hair-dryer,fast,heat-protection,professional. Weight: 0.72 kg",
    "metadata": {
      "type": "product",
      "sku": "SUPERSONIC-ORIGIN",
      "name": "Dyson Supersonic Origin",
      "category": "hair",
      "subcategory": "dryer",
      "series": "Supersonic",
      "price": 329.99,
      "feature_tags": "hair-dryer,fast,heat-protection,professional"
    }
  },
  {
    "id": "product-SUPERSONIC-NURAL",
    "text": "Product: Dyson Supersonic Nural. Category: hair - dryer. Series: Supersonic. Intelligent hair dryer with scalp-sensing technology. Automatically adjusts heat for scalp protection while maintaining fast drying.. Features: Scalp-sensing technology, Auto heat adjustment, Fast drying, 5 styling attachments, App connectivity, Personalized drying. Tags: hair-dryer,smart,scalp-protection,professional,intelligent. Weight: 0.73 kg",
    "metadata": {
      "type": "product",
      "sku": "SUPERSONIC-NURAL",
      "name": "Dyson Supersonic Nural",
      "category": "hair",
      "subcategory": "dryer",
      "series": "Supersonic",
      "price": 499.99,
      "feature_tags": "hair-dryer,smart,scalp-protection,professional,intelligent"
    }
  },
  {
    "id": "product-AIRWRAP-COMPLETE",
    "text": "Product: Dyson Airwrap Multi-styler Complete. Category: hair - styler. Series: Airwrap. Multi-styler for multiple hair types and styles. Curl, wave, smooth and dry with no extreme heat. Coanda airflow technology.. Features: Coanda airflow, No extreme heat, Multiple attachments, Curl and wave, Smooth and control, Dry and style. Tags: styler,curls,waves,heat-protection,versatile,professional. Weight: 0.67 kg",
    "metadata": {
      "type": "product",
      "sku": "AIRWRAP-COMPLETE",
      "name": "Dyson Airwrap Multi-styler Complete",
      "category": "hair",
      "subcategory": "styler",
      "series": "Airwrap",
      "price": 599.99,
      "feature_tags": "styler,curls,waves,heat-protection,versatile,professional"
    }
  },
  {
    "id": "product-CORRALE-STRAIGHTENER",
    "text": "Product: Dyson Corrale Straightener. Category: hair - straightener. Series: Corrale. Cordless straightener with flexing copper plates. Reduces hair damage by 50% compared to other straighteners. 30 minute cordless runtime.. Features: Flexing plates, 50% less damage, Cordless, 30 min runtime, 3 heat settings, Flight-ready. Tags: straightener,cordless,heat-protection,travel,professional. Runtime: 30 minutes. Weight: 0.56 kg",
    "metadata": {
      "type": "product",
      "sku": "CORRALE-STRAIGHTENER",
      "name": "Dyson Corrale Straightener",
      "category": "hair",
      "subcategory": "straightener",
      "series": "Corrale",
      "price": 499.99,
      "feature_tags": "straightener,cordless,heat-protection,travel,professional"
    }
  },
  {
    "id": "product-LIGHTCYCLE-MORPH",
    "text": "Product: Dyson Lightcycle Morph Desk. Category: lighting - desk. Series: Lightcycle. Intelligent desk light that tracks local daylight. 4-in-1 light transforms from task light to indirect light to feature light to ambient light.. Features: Daylight tracking, 4-in-1 design, Heat pipe technology, 60+ year lifespan, USB-C charging, App control. Tags: desk-light,smart,daylight,long-lasting,versatile. Weight: 3.4 kg",
    "metadata": {
      "type": "product",
      "sku": "LIGHTCYCLE-MORPH",
      "name": "Dyson Lightcycle Morph Desk",
      "category": "lighting",
      "subcategory": "desk",
      "series": "Lightcycle",
      "price": 649.99,
      "feature_tags": "desk-light,smart,daylight,long-lasting,versatile"
    }
  },
  {
    "id": "accessory-ACC-HEPA-FILTER-V15",
    "text": "Accessory: HEPA Filter for V15/V12. Category: filter. Replacement HEPA filter. Wash monthly, replace annually for optimal performance.. Compatible with: [\"V15-DETECT-ABSOLUTE\",\"V15-DETECT-COMPLETE\",\"V12-DETECT-SLIM\"]. Replace every 12 months",
    "metadata": {
      "type": "accessory",
      "sku": "ACC-HEPA-FILTER-V15",
      "name": "HEPA Filter for V15/V12",
      "category": "filter",
      "price": 39.99,
      "compatible_products": "[\"V15-DETECT-ABSOLUTE\",\"V15-DETECT-COMPLETE\",\"V12-DETECT-SLIM\"]"
    }
  },
  {
    "id": "accessory-ACC-HEPA-FILTER-GEN5",
    "text": "Accessory: HEPA Filter for Gen5detect. Category: filter. Advanced HEPA filtration for Gen5detect vacuums.. Compatible with: [\"GEN5-DETECT-ABSOLUTE\"]. Replace every 12 months",
    "metadata": {
      "type": "accessory",
      "sku": "ACC-HEPA-FILTER-GEN5",
      "name": "HEPA Filter for Gen5detect",
      "category": "filter",
      "price": 44.99,
      "compatible_products": "[\"GEN5-DETECT-ABSOLUTE\"]"
    }
  },
  {
    "id": "accessory-ACC-BATTERY-V15",
    "text": "Accessory: Click-in Battery for V15. Category: battery. Spare click-in battery for extended cleaning sessions.. Compatible with: [\"V15-DETECT-ABSOLUTE\",\"V15-DETECT-COMPLETE\"]. Replace every 36 months",
    "metadata": {
      "type": "accessory",
      "sku": "ACC-BATTERY-V15",
      "name": "Click-in Battery for V15",
      "category": "battery",
      "price": 149.99,
      "compatible_products": "[\"V15-DETECT-ABSOLUTE\",\"V15-DETECT-COMPLETE\"]"
    }
  },
  {
    "id": "accessory-ACC-HAIR-SCREW-TOOL",
    "text": "Accessory: Hair Screw Tool. Category: attachment. Anti-tangle conical brush for pet hair and long hair removal.. Compatible with: [\"V15-DETECT-ABSOLUTE\",\"V15-DETECT-COMPLETE\",\"GEN5-DETECT-ABSOLUTE\",\"V12-DETECT-SLIM\"]",
    "metadata": {
      "type": "accessory",
      "sku": "ACC-HAIR-SCREW-TOOL",
      "name": "Hair Screw Tool",
      "category": "attachment",
      "price": 39.99,
      "compatible_products": "[\"V15-DETECT-ABSOLUTE\",\"V15-DETECT-COMPLETE\",\"GEN5-DETECT-ABSOLUTE\",\"V12-DETECT-SLIM\"]"
    }
  },
  {
    "id": "accessory-ACC-MOTORBAR-HEAD",
    "text": "Accessory: Digital Motorbar Cleaner Head. Category: attachment. Deep cleans carpets and hard floors. De-tangling vanes remove hair.. Compatible with: [\"V15-DETECT-ABSOLUTE\",\"V15-DETECT-COMPLETE\",\"GEN5-DETECT-ABSOLUTE\"]",
    "metadata": {
      "type": "accessory",
      "sku": "ACC-MOTORBAR-HEAD",
      "name": "Digital Motorbar Cleaner Head",
      "category": "attachment",
      "price": 119.99,
      "compatible_products": "[\"V15-DETECT-ABSOLUTE\",\"V15-DETECT-COMPLETE\",\"GEN5-DETECT-ABSOLUTE\"]"
    }
  },
  {
    "id": "accessory-ACC-FLUFFY-HEAD",
    "text": "Accessory: Fluffy Cleaner Head. Category: attachment. Soft woven nylon for gentle hard floor cleaning.. Compatible with: [\"V15-DETECT-ABSOLUTE\",\"V15-DETECT-COMPLETE\",\"V12-DETECT-SLIM\",\"V8-ABSOLUTE\"]",
    "metadata": {
      "type": "accessory",
      "sku": "ACC-FLUFFY-HEAD",
      "name": "Fluffy Cleaner Head",
      "category": "attachment",
      "price": 99.99,
      "compatible_products": "[\"V15-DETECT-ABSOLUTE\",\"V15-DETECT-COMPLETE\",\"V12-DETECT-SLIM\",\"V8-ABSOLUTE\"]"
    }
  },
  {
    "id": "accessory-ACC-FLOOR-DOCK",
    "text": "Accessory: Floor Dok. Category: stand. Floor-standing charging dock with accessory storage.. Compatible with: [\"V15-DETECT-ABSOLUTE\",\"V15-DETECT-COMPLETE\",\"GEN5-DETECT-ABSOLUTE\",\"V12-DETECT-SLIM\"]",
    "metadata": {
      "type": "accessory",
      "sku": "ACC-FLOOR-DOCK",
      "name": "Floor Dok",
      "category": "stand",
      "price": 79.99,
      "compatible_products": "[\"V15-DETECT-ABSOLUTE\",\"V15-DETECT-COMPLETE\",\"GEN5-DETECT-ABSOLUTE\",\"V12-DETECT-SLIM\"]"
    }
  },
  {
    "id": "accessory-ACC-PURIFIER-FILTER",
    "text": "Accessory: HEPA+Carbon Filter for Purifier. Category: filter. Combined HEPA and activated carbon filter for air purifiers.. Compatible with: [\"PURIFIER-HOT-COOL\"]. Replace every 12 months",
    "metadata": {
      "type": "accessory",
      "sku": "ACC-PURIFIER-FILTER",
      "name": "HEPA+Carbon Filter for Purifier",
      "category": "filter",
      "price": 69.99,
      "compatible_products": "[\"PURIFIER-HOT-COOL\"]"
    }
  },
  {
    "id": "accessory-ACC-DIFFUSER-SUPERSONIC",
    "text": "Accessory: Diffuser Attachment. Category: attachment. Disperses air evenly for defined curls and waves.. Compatible with: [\"SUPERSONIC-ORIGIN\",\"SUPERSONIC-NURAL\"]",
    "metadata": {
      "type": "accessory",
      "sku": "ACC-DIFFUSER-SUPERSONIC",
      "name": "Diffuser Attachment",
      "category": "attachment",
      "price": 39.99,
      "compatible_products": "[\"SUPERSONIC-ORIGIN\",\"SUPERSONIC-NURAL\"]"
    }
  },
  {
    "id": "accessory-ACC-AIRWRAP-BARRELS-30MM",
    "text": "Accessory: 30mm Airwrap Barrels. Category: attachment. Create tight curls and ringlets with 30mm barrels.. Compatible with: [\"AIRWRAP-COMPLETE\"]",
    "metadata": {
      "type": "accessory",
      "sku": "ACC-AIRWRAP-BARRELS-30MM",
      "name": "30mm Airwrap Barrels",
      "category": "attachment",
      "price": 49.99,
      "compatible_products": "[\"AIRWRAP-COMPLETE\"]"
    }
  },
  {
    "id": "guide-deep-clean-carpet",
    "text": "Cleaning Guide: Deep Clean Carpet. Surface type: carpet. Difficulty: medium. Time required: 30 minutes. Steps: 1. Remove loose items and furniture from the area 2. Use crevice tool along edges and corners 3. Attach motorbar cleaner head 4. Set to boost mode for high-traffic areas 5. Make slow, overlapping passes 6. Empty bin when indicator shows full. Tips: For best results, vacuum in multiple directions to lift carpet fibers and capture deeply embedded dirt.. Recommended products: [\"V15-DETECT-ABSOLUTE\",\"GEN5-DETECT-ABSOLUTE\"]",
    "metadata": {
      "type": "guide",
      "title": "Deep Clean Carpet",
      "slug": "deep-clean-carpet",
      "surface_type": "carpet",
      "difficulty": "medium",
      "time_minutes": 30
    }
  },
  {
    "id": "guide-hardwood-floor-care",
    "text": "Cleaning Guide: Hardwood Floor Care. Surface type: hardwood. Difficulty: easy. Time required: 15 minutes. Steps: 1. Attach soft roller (Fluffy) cleaner head 2. Enable laser dust detection to see fine particles 3. Use auto mode for intelligent suction adjustment 4. Move in the direction of wood grain 5. Check LCD screen to verify dust removal. Tips: The laser reveals dust invisible to the naked eye. Watch the particle count drop on the LCD screen.. Recommended products: [\"V15-DETECT-ABSOLUTE\",\"V12-DETECT-SLIM\"]",
    "metadata": {
      "type": "guide",
      "title": "Hardwood Floor Care",
      "slug": "hardwood-floor-care",
      "surface_type": "hardwood",
      "difficulty": "easy",
      "time_minutes": 15
    }
  },
  {
    "id": "guide-pet-hair-removal",
    "text": "Cleaning Guide: Pet Hair Removal. Surface type: upholstery. Difficulty: medium. Time required: 20 minutes. Steps: 1. Attach hair screw tool for upholstery 2. Work in sections across furniture 3. Use short, overlapping strokes 4. The anti-tangle technology prevents hair wrap 5. Switch to crevice tool for cushion gaps. Tips: The conical brush bar design prevents hair from wrapping, so you spend less time on maintenance.. Recommended products: [\"V15-DETECT-COMPLETE\",\"GEN5-DETECT-ABSOLUTE\"]",
    "metadata": {
      "type": "guide",
      "title": "Pet Hair Removal",
      "slug": "pet-hair-removal",
      "surface_type": "upholstery",
      "difficulty": "medium",
      "time_minutes": 20
    }
  },
  {
    "id": "guide-mattress-cleaning",
    "text": "Cleaning Guide: Mattress Cleaning. Surface type: mattress. Difficulty: thorough. Time required: 25 minutes. Steps: 1. Strip all bedding from mattress 2. Use mini motorized tool or mattress tool 3. Vacuum entire surface in overlapping rows 4. Pay extra attention to seams and edges 5. Vacuum both sides if possible 6. Allow mattress to air out before remaking. Tips: HEPA filtration captures allergens like dust mites. Clean mattresses monthly for allergy relief.. Recommended products: [\"V15-DETECT-ABSOLUTE\",\"GEN5-DETECT-ABSOLUTE\"]",
    "metadata": {
      "type": "guide",
      "title": "Mattress Cleaning",
      "slug": "mattress-cleaning",
      "surface_type": "mattress",
      "difficulty": "thorough",
      "time_minutes": 25
    }
  },
  {
    "id": "guide-car-interior-detailing",
    "text": "Cleaning Guide: Car Interior Detailing. Surface type: car. Difficulty: thorough. Time required: 45 minutes. Steps: 1. Remove floor mats and shake out debris 2. Use crevice tool for seat rails and tight spaces 3. Vacuum seats with mini motorized tool 4. Clean dashboard vents with soft brush 5. Vacuum floor mats separately 6. Replace mats and do final pass. Tips: The lightweight V12 is ideal for car cleaning. The extension hose reaches every corner.. Recommended products: [\"V12-DETECT-SLIM\",\"V8-ABSOLUTE\"]",
    "metadata": {
      "type": "guide",
      "title": "Car Interior Detailing",
      "slug": "car-interior-detailing",
      "surface_type": "car",
      "difficulty": "thorough",
      "time_minutes": 45
    }
  },
  {
    "id": "guide-allergy-friendly-home",
    "text": "Cleaning Guide: Allergy-Friendly Home. Surface type: whole-home. Difficulty: thorough. Time required: 60 minutes. Steps: 1. Start with air purifier on max for 30 minutes 2. Vacuum soft furnishings and curtains 3. Clean all carpeted areas thoroughly 4. Vacuum hard floors with laser detection 5. Clean mattresses and pillows 6. Leave purifier running on auto mode. Tips: Whole-machine HEPA filtration captures 99.97% of particles as small as 0.3 microns.. Recommended products: [\"GEN5-DETECT-ABSOLUTE\",\"PURIFIER-HOT-COOL\"]",
    "metadata": {
      "type": "guide",
      "title": "Allergy-Friendly Home",
      "slug": "allergy-friendly-home",
      "surface_type": "whole-home",
      "difficulty": "thorough",
      "time_minutes": 60
    }
  },
  {
    "id": "faq-1",
    "text": "FAQ: How long does the battery last on a cordless Dyson vacuum?. Answer: Battery runtime varies by model and power mode. The V15 Detect offers up to 60 minutes in Eco mode, while the Gen5detect provides up to 70 minutes. Runtime decreases in Boost mode for intensive cleaning. You can extend cleaning time with a spare click-in battery.. Category: product - battery. Topics: battery,runtime,charging,cordless",
    "metadata": {
      "type": "faq",
      "question": "How long does the battery last on a cordless Dyson vacuum?",
      "category": "product",
      "subcategory": "battery",
      "topic_tags": "battery,runtime,charging,cordless",
      "products_related": "[\"V15-DETECT-ABSOLUTE\",\"GEN5-DETECT-ABSOLUTE\",\"V12-DETECT-SLIM\",\"V8-ABSOLUTE\"]"
    }
  },
  {
    "id": "faq-2",
    "text": "FAQ: How often should I wash my Dyson filter?. Answer: Wash your filter at least once a month under cold running water. Gently squeeze out excess water and leave to dry completely for at least 24 hours before refitting. Never put the filter in a dishwasher or washing machine, and don't use detergent.. Category: maintenance - filter. Topics: filter,maintenance,cleaning,wash",
    "metadata": {
      "type": "faq",
      "question": "How often should I wash my Dyson filter?",
      "category": "maintenance",
      "subcategory": "filter",
      "topic_tags": "filter,maintenance,cleaning,wash",
      "products_related": "[\"V15-DETECT-ABSOLUTE\",\"GEN5-DETECT-ABSOLUTE\",\"V12-DETECT-SLIM\",\"V8-ABSOLUTE\"]"
    }
  },
  {
    "id": "faq-3",
    "text": "FAQ: My Dyson vacuum is pulsing on and off. What should I do?. Answer: Pulsing usually indicates a blockage or that the bin needs emptying. First, empty the bin completely. Then check for blockages in the wand, cleaner head, and inlet. Remove any debris. Also ensure the filter is clean and completely dry. If pulsing continues, the battery may need charging.. Category: troubleshooting - power. Topics: pulsing,blockage,troubleshooting,power",
    "metadata": {
      "type": "faq",
      "question": "My Dyson vacuum is pulsing on and off. What should I do?",
      "category": "troubleshooting",
      "subcategory": "power",
      "topic_tags": "pulsing,blockage,troubleshooting,power",
      "products_related": "[\"V15-DETECT-ABSOLUTE\",\"GEN5-DETECT-ABSOLUTE\",\"V12-DETECT-SLIM\",\"V8-ABSOLUTE\"]"
    }
  },
  {
    "id": "faq-4",
    "text": "FAQ: What is the Dyson warranty period?. Answer: Dyson offers a 2-year warranty on most products when purchased directly from Dyson or authorized retailers. Some products like Lightcycle lighting have extended 5-year warranties. Register your product online to activate warranty coverage and receive software updates.. Category: warranty - coverage. Topics: warranty,guarantee,coverage,registration",
    "metadata": {
      "type": "faq",
      "question": "What is the Dyson warranty period?",
      "category": "warranty",
      "subcategory": "coverage",
      "topic_tags": "warranty,guarantee,coverage,registration",
      "products_related": "[]"
    }
  },
  {
    "id": "faq-5",
    "text": "FAQ: Which Dyson vacuum is best for pet hair?. Answer: For pet owners, we recommend the V15 Detect Complete or Gen5detect with the Hair Screw tool. The anti-tangle technology prevents hair from wrapping around the brush bar, and the powerful suction removes embedded pet hair from carpets and upholstery. HEPA filtration captures pet allergens.. Category: product - recommendation. Topics: pet,pet-hair,recommendation,allergy",
    "metadata": {
      "type": "faq",
      "question": "Which Dyson vacuum is best for pet hair?",
      "category": "product",
      "subcategory": "recommendation",
      "topic_tags": "pet,pet-hair,recommendation,allergy",
      "products_related": "[\"V15-DETECT-COMPLETE\",\"GEN5-DETECT-ABSOLUTE\"]"
    }
  },
  {
    "id": "faq-6",
    "text": "FAQ: How does laser dust detection work?. Answer: The laser dust detection system uses a precisely angled green laser in the Fluffy cleaner head to illuminate microscopic dust particles invisible to the naked eye. The piezo sensor then measures and categorizes particles by size, displaying real-time counts on the LCD screen so you know when the floor is truly clean.. Category: technology - features. Topics: laser,detection,technology,dust",
    "metadata": {
      "type": "faq",
      "question": "How does laser dust detection work?",
      "category": "technology",
      "subcategory": "features",
      "topic_tags": "laser,detection,technology,dust",
      "products_related": "[\"V15-DETECT-ABSOLUTE\",\"V15-DETECT-COMPLETE\",\"V12-DETECT-SLIM\",\"GEN5-DETECT-ABSOLUTE\"]"
    }
  },
  {
    "id": "faq-7",
    "text": "FAQ: Can I use my Dyson vacuum on hardwood floors?. Answer: Yes, Dyson cordless vacuums are excellent for hardwood floors. Use the Fluffy or Laser Slim Fluffy cleaner head, which has soft woven nylon that won't scratch delicate surfaces. The laser detection helps you see fine dust on hard floors. Auto mode adjusts suction automatically.. Category: product - usage. Topics: hardwood,floors,fluffy,usage",
    "metadata": {
      "type": "faq",
      "question": "Can I use my Dyson vacuum on hardwood floors?",
      "category": "product",
      "subcategory": "usage",
      "topic_tags": "hardwood,floors,fluffy,usage",
      "products_related": "[\"V15-DETECT-ABSOLUTE\",\"V12-DETECT-SLIM\",\"V8-ABSOLUTE\"]"
    }
  },
  {
    "id": "faq-8",
    "text": "FAQ: How do I empty the bin on my Dyson vacuum?. Answer: Hold your vacuum over a bin and pull the red bin release lever to open the base. Dirt will drop out. For a deeper clean, slide the shroud down to clear any debris from the mesh. Never wash the bin or cyclone assembly - just wipe with a dry cloth.. Category: maintenance - cleaning. Topics: bin,empty,cleaning,maintenance",
    "metadata": {
      "type": "faq",
      "question": "How do I empty the bin on my Dyson vacuum?",
      "category": "maintenance",
      "subcategory": "cleaning",
      "topic_tags": "bin,empty,cleaning,maintenance",
      "products_related": "[\"V15-DETECT-ABSOLUTE\",\"GEN5-DETECT-ABSOLUTE\",\"V12-DETECT-SLIM\",\"V8-ABSOLUTE\"]"
    }
  },
  {
    "id": "faq-9",
    "text": "FAQ: Does the Dyson air purifier remove viruses?. Answer: Dyson purifiers with HEPA H13 filtration capture 99.97% of particles as small as 0.3 microns, including some bacteria and viruses. The fully sealed system ensures captured pollutants stay trapped. However, no air purifier can guarantee complete virus removal from a space.. Category: product - features. Topics: purifier,hepa,virus,filtration,health",
    "metadata": {
      "type": "faq",
      "question": "Does the Dyson air purifier remove viruses?",
      "category": "product",
      "subcategory": "features",
      "topic_tags": "purifier,hepa,virus,filtration,health",
      "products_related": "[\"PURIFIER-HOT-COOL\",\"PURIFIER-BIG-QUIET\"]"
    }
  },
  {
    "id": "faq-10",
    "text": "FAQ: Will the Dyson Airwrap damage my hair?. Answer: The Airwrap uses the Coanda effect to style hair with air, not extreme heat. This significantly reduces heat damage compared to traditional styling tools. The intelligent heat control measures airflow temperature over 40 times per second to prevent extreme heat damage.. Category: product - safety. Topics: airwrap,heat,damage,hair,safety",
    "metadata": {
      "type": "faq",
      "question": "Will the Dyson Airwrap damage my hair?",
      "category": "product",
      "subcategory": "safety",
      "topic_tags": "airwrap,heat,damage,hair,safety",
      "products_related": "[\"AIRWRAP-COMPLETE\"]"
    }
  },
  {
    "id": "faq-11",
    "text": "FAQ: How do I contact Dyson customer support?. Answer: You can reach Dyson support by phone at 0800 298 0298 (UK), available Monday-Friday 8am-8pm and Saturday-Sunday 9am-6pm. You can also use live chat on the Dyson website, message via WhatsApp, or visit the support hub at dyson.co.uk/support for self-service options.. Category: support - contact. Topics: support,contact,phone,help",
    "metadata": {
      "type": "faq",
      "question": "How do I contact Dyson customer support?",
      "category": "support",
      "subcategory": "contact",
      "topic_tags": "support,contact,phone,help",
      "products_related": "[]"
    }
  },
  {
    "id": "faq-12",
    "text": "FAQ: What's the difference between V15 and Gen5detect?. Answer: The Gen5detect is Dyson's most powerful cordless vacuum with 262 AW of suction (vs 230 AW for V15). It detects particles down to 0.1 microns (vs 10 microns for V15) and offers up to 70 minutes runtime (vs 60 minutes). Both feature laser dust detection and HEPA filtration.. Category: product - comparison. Topics: comparison,v15,gen5,difference",
    "metadata": {
      "type": "faq",
      "question": "What's the difference between V15 and Gen5detect?",
      "category": "product",
      "subcategory": "comparison",
      "topic_tags": "comparison,v15,gen5,difference",
      "products_related": "[\"V15-DETECT-ABSOLUTE\",\"GEN5-DETECT-ABSOLUTE\"]"
    }
  },
  {
    "id": "video-sample-v15-overview",
    "text": "Video: V15 Detect - Complete Overview. Discover the features of the Dyson V15 Detect cordless vacuum with laser dust detection.. Categories: [\"product\",\"overview\"]. Products featured: [\"V15-DETECT-ABSOLUTE\",\"V15-DETECT-COMPLETE\"]. Duration: 4 minutes",
    "metadata": {
      "type": "video",
      "title": "V15 Detect - Complete Overview",
      "video_id": "sample-v15-overview",
      "duration_seconds": 245,
      "categories": "[\"product\",\"overview\"]",
      "products_mentioned": "[\"V15-DETECT-ABSOLUTE\",\"V15-DETECT-COMPLETE\"]"
    }
  },
  {
    "id": "video-sample-gen5-launch",
    "text": "Video: Introducing Gen5detect. Meet the most powerful Dyson cordless vacuum ever made.. Categories: [\"product\",\"launch\"]. Products featured: [\"GEN5-DETECT-ABSOLUTE\"]. Duration: 3 minutes",
    "metadata": {
      "type": "video",
      "title": "Introducing Gen5detect",
      "video_id": "sample-gen5-launch",
      "duration_seconds": 180,
      "categories": "[\"product\",\"launch\"]",
      "products_mentioned": "[\"GEN5-DETECT-ABSOLUTE\"]"
    }
  },
  {
    "id": "video-sample-pet-hair-howto",
    "text": "Video: How to Remove Pet Hair. Tips and techniques for removing pet hair from carpets and furniture.. Categories: [\"how-to\",\"cleaning\"]. Products featured: [\"V15-DETECT-COMPLETE\",\"GEN5-DETECT-ABSOLUTE\"]. Duration: 5 minutes",
    "metadata": {
      "type": "video",
      "title": "How to Remove Pet Hair",
      "video_id": "sample-pet-hair-howto",
      "duration_seconds": 320,
      "categories": "[\"how-to\",\"cleaning\"]",
      "products_mentioned": "[\"V15-DETECT-COMPLETE\",\"GEN5-DETECT-ABSOLUTE\"]"
    }
  },
  {
    "id": "video-sample-filter-cleaning",
    "text": "Video: How to Clean Your Dyson Filter. Step-by-step guide to washing and maintaining your vacuum filter.. Categories: [\"how-to\",\"maintenance\"]. Products featured: [\"V15-DETECT-ABSOLUTE\",\"V12-DETECT-SLIM\",\"V8-ABSOLUTE\"]. Duration: 3 minutes",
    "metadata": {
      "type": "video",
      "title": "How to Clean Your Dyson Filter",
      "video_id": "sample-filter-cleaning",
      "duration_seconds": 195,
      "categories": "[\"how-to\",\"maintenance\"]",
      "products_mentioned": "[\"V15-DETECT-ABSOLUTE\",\"V12-DETECT-SLIM\",\"V8-ABSOLUTE\"]"
    }
  },
  {
    "id": "video-sample-v15-vs-v12",
    "text": "Video: V15 vs V12 Comparison. Which cordless vacuum is right for you? We compare the V15 and V12.. Categories: [\"comparison\"]. Products featured: [\"V15-DETECT-ABSOLUTE\",\"V12-DETECT-SLIM\"]. Duration: 7 minutes",
    "metadata": {
      "type": "video",
      "title": "V15 vs V12 Comparison",
      "video_id": "sample-v15-vs-v12",
      "duration_seconds": 420,
      "categories": "[\"comparison\"]",
      "products_mentioned": "[\"V15-DETECT-ABSOLUTE\",\"V12-DETECT-SLIM\"]"
    }
  },
  {
    "id": "video-sample-purifier-setup",
    "text": "Video: Setting Up Your Dyson Purifier. Unboxing and initial setup guide for Dyson air purifiers.. Categories: [\"how-to\",\"setup\"]. Products featured: [\"PURIFIER-HOT-COOL\",\"PURIFIER-BIG-QUIET\"]. Duration: 4 minutes",
    "metadata": {
      "type": "video",
      "title": "Setting Up Your Dyson Purifier",
      "video_id": "sample-purifier-setup",
      "duration_seconds": 280,
      "categories": "[\"how-to\",\"setup\"]",
      "products_mentioned": "[\"PURIFIER-HOT-COOL\",\"PURIFIER-BIG-QUIET\"]"
    }
  },
  {
    "id": "video-sample-airwrap-styling",
    "text": "Video: Airwrap Styling Tutorial. Create curls, waves, and smooth styles with the Dyson Airwrap.. Categories: [\"how-to\",\"styling\"]. Products featured: [\"AIRWRAP-COMPLETE\"]. Duration: 9 minutes",
    "metadata": {
      "type": "video",
      "title": "Airwrap Styling Tutorial",
      "video_id": "sample-airwrap-styling",
      "duration_seconds": 540,
      "categories": "[\"how-to\",\"styling\"]",
      "products_mentioned": "[\"AIRWRAP-COMPLETE\"]"
    }
  },
  {
    "id": "video-sample-supersonic-tips",
    "text": "Video: Supersonic Hair Dryer Tips. Get the most from your Dyson Supersonic with these professional tips.. Categories: [\"how-to\",\"tips\"]. Products featured: [\"SUPERSONIC-ORIGIN\",\"SUPERSONIC-NURAL\"]. Duration: 6 minutes",
    "metadata": {
      "type": "video",
      "title": "Supersonic Hair Dryer Tips",
      "video_id": "sample-supersonic-tips",
      "duration_seconds": 360,
      "categories": "[\"how-to\",\"tips\"]",
      "products_mentioned": "[\"SUPERSONIC-ORIGIN\",\"SUPERSONIC-NURAL\"]"
    }
  }
];

    const results = [];
    const batchSize = 10;

    for (let i = 0; i < documents.length; i += batchSize) {
      const batch = documents.slice(i, i + batchSize);

      // Generate embeddings for batch
      const texts = batch.map(d => d.text);
      const embeddings = await env.AI.run('@cf/baai/bge-base-en-v1.5', { text: texts });

      // Prepare vectors for upsert
      const vectors = batch.map((doc, idx) => ({
        id: doc.id,
        values: embeddings.data[idx],
        metadata: doc.metadata,
      }));

      // Upsert to Vectorize
      await env.VECTORIZE.upsert(vectors);
      results.push({ batch: i / batchSize + 1, count: vectors.length });
    }

    return Response.json({
      success: true,
      indexed: documents.length,
      batches: results,
    });
  },
};
