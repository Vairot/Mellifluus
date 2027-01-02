// Speisekarte als Daten: eine Quelle für Bestellseite, Tablets und Server-Preisprüfung.
// Aus index.html übernommen (Stand Dezember 2026). Preise in Cent.
// station: "kitchen" = Küchen-Tablet, "bar" = Bar-Tablet. vat: Umsatzsteuer in Prozent
// (seit 1.1.2026: Speisen 7 %, Getränke 19 %). Allergene und Zusatzstoffe fehlen noch (allergens / additives, siehe food-info.js).
export const CATEGORIES = [
  {
    "id": "heisse",
    "name": "Heiße Getränke",
    "station": "bar",
    "vat": 19
  },
  {
    "id": "kalte",
    "name": "Kalte Getränke",
    "station": "bar",
    "vat": 19
  },
  {
    "id": "speisen",
    "name": "Speisen & Süßes",
    "station": "kitchen",
    "vat": 7
  }
];

export const GROUPS = [
  {
    "id": "heisse-specialty-coffee",
    "category": "heisse",
    "name": "Specialty Coffee",
    "subtitle": ""
  },
  {
    "id": "heisse-signature-klassiker",
    "category": "heisse",
    "name": "Signature & Klassiker",
    "subtitle": ""
  },
  {
    "id": "heisse-matcha",
    "category": "heisse",
    "name": "Matcha",
    "subtitle": ""
  },
  {
    "id": "kalte-iced-matcha",
    "category": "kalte",
    "name": "Iced Matcha",
    "subtitle": ""
  },
  {
    "id": "kalte-iced-signatures",
    "category": "kalte",
    "name": "Iced Signatures",
    "subtitle": ""
  },
  {
    "id": "kalte-iced-coffee",
    "category": "kalte",
    "name": "Iced Coffee",
    "subtitle": ""
  },
  {
    "id": "kalte-erfrischendes",
    "category": "kalte",
    "name": "Erfrischendes",
    "subtitle": ""
  },
  {
    "id": "speisen-open-toast",
    "category": "speisen",
    "name": "Open Toast",
    "subtitle": "Sauerteigbrot"
  },
  {
    "id": "speisen-warme-toasts",
    "category": "speisen",
    "name": "Warme Toasts",
    "subtitle": "Fladenbrot"
  },
  {
    "id": "speisen-brioche",
    "category": "speisen",
    "name": "Brioche",
    "subtitle": "Egg Drop"
  },
  {
    "id": "speisen-suppe",
    "category": "speisen",
    "name": "Suppe",
    "subtitle": "Hausgemacht"
  },
  {
    "id": "speisen-fruhstucksteller",
    "category": "speisen",
    "name": "Frühstücksteller",
    "subtitle": ""
  },
  {
    "id": "speisen-frische-waffeln",
    "category": "speisen",
    "name": "Frische Waffeln",
    "subtitle": ""
  },
  {
    "id": "speisen-griess-helva",
    "category": "speisen",
    "name": "Griess-Helva",
    "subtitle": ""
  },
  {
    "id": "speisen-bowls",
    "category": "speisen",
    "name": "Bowls",
    "subtitle": ""
  },
  {
    "id": "speisen-eis",
    "category": "speisen",
    "name": "Eis",
    "subtitle": "Regional"
  }
];

export const ITEMS = [
  {
    "id": "espresso",
    "group": "heisse-specialty-coffee",
    "name": "Espresso",
    "station": "bar",
    "vat": 19,
    "price": 250,
    "options": [
      {
        "id": "size",
        "name": "Größe",
        "type": "one",
        "showDefault": true,
        "choices": [
          {
            "id": "single",
            "name": "Single",
            "price": 0
          },
          {
            "id": "double",
            "name": "Double",
            "price": 70
          }
        ]
      },
      {
        "id": "bohne",
        "name": "Bohne",
        "type": "one",
        "choices": [
          {
            "id": "standard",
            "name": "Hausbohne",
            "price": 0
          },
          {
            "id": "spezial",
            "name": "Fruchtig-beeriger Spezialitätenkaffee",
            "price": 40
          }
        ]
      },
      {
        "id": "decaf",
        "name": "Koffein",
        "type": "one",
        "choices": [
          {
            "id": "normal",
            "name": "Normal",
            "price": 0
          },
          {
            "id": "decaf",
            "name": "Entkoffeiniert",
            "price": 0
          }
        ]
      }
    ]
  },
  {
    "id": "espresso-macchiato",
    "group": "heisse-specialty-coffee",
    "name": "Espresso Macchiato",
    "station": "bar",
    "vat": 19,
    "price": 320,
    "options": [
      {
        "id": "milch",
        "name": "Milch",
        "type": "one",
        "choices": [
          {
            "id": "vollmilch",
            "name": "Vollmilch",
            "price": 0
          },
          {
            "id": "hafer",
            "name": "Hafer",
            "price": 30
          },
          {
            "id": "kokos-reis",
            "name": "Kokos-Reis",
            "price": 30
          },
          {
            "id": "vanille",
            "name": "Vanille",
            "price": 30
          }
        ]
      },
      {
        "id": "bohne",
        "name": "Bohne",
        "type": "one",
        "choices": [
          {
            "id": "standard",
            "name": "Hausbohne",
            "price": 0
          },
          {
            "id": "spezial",
            "name": "Fruchtig-beeriger Spezialitätenkaffee",
            "price": 40
          }
        ]
      },
      {
        "id": "decaf",
        "name": "Koffein",
        "type": "one",
        "choices": [
          {
            "id": "normal",
            "name": "Normal",
            "price": 0
          },
          {
            "id": "decaf",
            "name": "Entkoffeiniert",
            "price": 0
          }
        ]
      }
    ]
  },
  {
    "id": "cortado",
    "group": "heisse-specialty-coffee",
    "name": "Cortado",
    "station": "bar",
    "vat": 19,
    "price": 360,
    "options": [
      {
        "id": "milch",
        "name": "Milch",
        "type": "one",
        "choices": [
          {
            "id": "vollmilch",
            "name": "Vollmilch",
            "price": 0
          },
          {
            "id": "hafer",
            "name": "Hafer",
            "price": 30
          },
          {
            "id": "kokos-reis",
            "name": "Kokos-Reis",
            "price": 30
          },
          {
            "id": "vanille",
            "name": "Vanille",
            "price": 30
          }
        ]
      },
      {
        "id": "bohne",
        "name": "Bohne",
        "type": "one",
        "choices": [
          {
            "id": "standard",
            "name": "Hausbohne",
            "price": 0
          },
          {
            "id": "spezial",
            "name": "Fruchtig-beeriger Spezialitätenkaffee",
            "price": 40
          }
        ]
      },
      {
        "id": "decaf",
        "name": "Koffein",
        "type": "one",
        "choices": [
          {
            "id": "normal",
            "name": "Normal",
            "price": 0
          },
          {
            "id": "decaf",
            "name": "Entkoffeiniert",
            "price": 0
          }
        ]
      }
    ]
  },
  {
    "id": "americano",
    "group": "heisse-specialty-coffee",
    "name": "Americano",
    "station": "bar",
    "vat": 19,
    "price": 360,
    "options": [
      {
        "id": "bohne",
        "name": "Bohne",
        "type": "one",
        "choices": [
          {
            "id": "standard",
            "name": "Hausbohne",
            "price": 0
          },
          {
            "id": "spezial",
            "name": "Fruchtig-beeriger Spezialitätenkaffee",
            "price": 40
          }
        ]
      },
      {
        "id": "decaf",
        "name": "Koffein",
        "type": "one",
        "choices": [
          {
            "id": "normal",
            "name": "Normal",
            "price": 0
          },
          {
            "id": "decaf",
            "name": "Entkoffeiniert",
            "price": 0
          }
        ]
      }
    ]
  },
  {
    "id": "cappuccino",
    "group": "heisse-specialty-coffee",
    "name": "Cappuccino",
    "station": "bar",
    "vat": 19,
    "price": 390,
    "options": [
      {
        "id": "milch",
        "name": "Milch",
        "type": "one",
        "choices": [
          {
            "id": "vollmilch",
            "name": "Vollmilch",
            "price": 0
          },
          {
            "id": "hafer",
            "name": "Hafer",
            "price": 30
          },
          {
            "id": "kokos-reis",
            "name": "Kokos-Reis",
            "price": 30
          },
          {
            "id": "vanille",
            "name": "Vanille",
            "price": 30
          }
        ]
      },
      {
        "id": "bohne",
        "name": "Bohne",
        "type": "one",
        "choices": [
          {
            "id": "standard",
            "name": "Hausbohne",
            "price": 0
          },
          {
            "id": "spezial",
            "name": "Fruchtig-beeriger Spezialitätenkaffee",
            "price": 40
          }
        ]
      },
      {
        "id": "decaf",
        "name": "Koffein",
        "type": "one",
        "choices": [
          {
            "id": "normal",
            "name": "Normal",
            "price": 0
          },
          {
            "id": "decaf",
            "name": "Entkoffeiniert",
            "price": 0
          }
        ]
      }
    ]
  },
  {
    "id": "flat-white",
    "group": "heisse-specialty-coffee",
    "name": "Flat White",
    "station": "bar",
    "vat": 19,
    "price": 410,
    "options": [
      {
        "id": "milch",
        "name": "Milch",
        "type": "one",
        "choices": [
          {
            "id": "vollmilch",
            "name": "Vollmilch",
            "price": 0
          },
          {
            "id": "hafer",
            "name": "Hafer",
            "price": 30
          },
          {
            "id": "kokos-reis",
            "name": "Kokos-Reis",
            "price": 30
          },
          {
            "id": "vanille",
            "name": "Vanille",
            "price": 30
          }
        ]
      },
      {
        "id": "bohne",
        "name": "Bohne",
        "type": "one",
        "choices": [
          {
            "id": "standard",
            "name": "Hausbohne",
            "price": 0
          },
          {
            "id": "spezial",
            "name": "Fruchtig-beeriger Spezialitätenkaffee",
            "price": 40
          }
        ]
      },
      {
        "id": "decaf",
        "name": "Koffein",
        "type": "one",
        "choices": [
          {
            "id": "normal",
            "name": "Normal",
            "price": 0
          },
          {
            "id": "decaf",
            "name": "Entkoffeiniert",
            "price": 0
          }
        ]
      }
    ]
  },
  {
    "id": "latte-macchiato",
    "group": "heisse-specialty-coffee",
    "name": "Latte Macchiato",
    "station": "bar",
    "vat": 19,
    "price": 420,
    "options": [
      {
        "id": "milch",
        "name": "Milch",
        "type": "one",
        "choices": [
          {
            "id": "vollmilch",
            "name": "Vollmilch",
            "price": 0
          },
          {
            "id": "hafer",
            "name": "Hafer",
            "price": 30
          },
          {
            "id": "kokos-reis",
            "name": "Kokos-Reis",
            "price": 30
          },
          {
            "id": "vanille",
            "name": "Vanille",
            "price": 30
          }
        ]
      },
      {
        "id": "bohne",
        "name": "Bohne",
        "type": "one",
        "choices": [
          {
            "id": "standard",
            "name": "Hausbohne",
            "price": 0
          },
          {
            "id": "spezial",
            "name": "Fruchtig-beeriger Spezialitätenkaffee",
            "price": 40
          }
        ]
      },
      {
        "id": "decaf",
        "name": "Koffein",
        "type": "one",
        "choices": [
          {
            "id": "normal",
            "name": "Normal",
            "price": 0
          },
          {
            "id": "decaf",
            "name": "Entkoffeiniert",
            "price": 0
          }
        ]
      }
    ]
  },
  {
    "id": "mocha",
    "group": "heisse-specialty-coffee",
    "name": "Mocha",
    "station": "bar",
    "vat": 19,
    "price": 460,
    "options": [
      {
        "id": "variante",
        "name": "Sorte",
        "type": "one",
        "showDefault": true,
        "choices": [
          {
            "id": "vollmilch",
            "name": "Vollmilch",
            "price": 0
          },
          {
            "id": "zartbitter",
            "name": "Zartbitter",
            "price": 0
          }
        ]
      },
      {
        "id": "milch",
        "name": "Milch",
        "type": "one",
        "choices": [
          {
            "id": "vollmilch",
            "name": "Vollmilch",
            "price": 0
          },
          {
            "id": "hafer",
            "name": "Hafer",
            "price": 30
          },
          {
            "id": "kokos-reis",
            "name": "Kokos-Reis",
            "price": 30
          },
          {
            "id": "vanille",
            "name": "Vanille",
            "price": 30
          }
        ]
      },
      {
        "id": "bohne",
        "name": "Bohne",
        "type": "one",
        "choices": [
          {
            "id": "standard",
            "name": "Hausbohne",
            "price": 0
          },
          {
            "id": "spezial",
            "name": "Fruchtig-beeriger Spezialitätenkaffee",
            "price": 40
          }
        ]
      },
      {
        "id": "decaf",
        "name": "Koffein",
        "type": "one",
        "choices": [
          {
            "id": "normal",
            "name": "Normal",
            "price": 0
          },
          {
            "id": "decaf",
            "name": "Entkoffeiniert",
            "price": 0
          }
        ]
      }
    ]
  },
  {
    "id": "filterkaffee",
    "group": "heisse-specialty-coffee",
    "name": "Filterkaffee",
    "station": "bar",
    "vat": 19,
    "price": 350,
    "options": [
      {
        "id": "bohne",
        "name": "Bohne",
        "type": "one",
        "choices": [
          {
            "id": "standard",
            "name": "Hausbohne",
            "price": 0
          },
          {
            "id": "spezial",
            "name": "Fruchtig-beeriger Spezialitätenkaffee",
            "price": 40
          }
        ]
      },
      {
        "id": "decaf",
        "name": "Koffein",
        "type": "one",
        "choices": [
          {
            "id": "normal",
            "name": "Normal",
            "price": 0
          },
          {
            "id": "decaf",
            "name": "Entkoffeiniert",
            "price": 0
          }
        ]
      }
    ]
  },
  {
    "id": "milchkaffee",
    "group": "heisse-specialty-coffee",
    "name": "Milchkaffee",
    "station": "bar",
    "vat": 19,
    "price": 390,
    "options": [
      {
        "id": "milch",
        "name": "Milch",
        "type": "one",
        "choices": [
          {
            "id": "vollmilch",
            "name": "Vollmilch",
            "price": 0
          },
          {
            "id": "hafer",
            "name": "Hafer",
            "price": 30
          },
          {
            "id": "kokos-reis",
            "name": "Kokos-Reis",
            "price": 30
          },
          {
            "id": "vanille",
            "name": "Vanille",
            "price": 30
          }
        ]
      },
      {
        "id": "bohne",
        "name": "Bohne",
        "type": "one",
        "choices": [
          {
            "id": "standard",
            "name": "Hausbohne",
            "price": 0
          },
          {
            "id": "spezial",
            "name": "Fruchtig-beeriger Spezialitätenkaffee",
            "price": 40
          }
        ]
      },
      {
        "id": "decaf",
        "name": "Koffein",
        "type": "one",
        "choices": [
          {
            "id": "normal",
            "name": "Normal",
            "price": 0
          },
          {
            "id": "decaf",
            "name": "Entkoffeiniert",
            "price": 0
          }
        ]
      }
    ]
  },
  {
    "id": "heisse-schokolade",
    "group": "heisse-signature-klassiker",
    "name": "Heiße Schokolade",
    "station": "bar",
    "vat": 19,
    "price": 450,
    "options": [
      {
        "id": "variante",
        "name": "Sorte",
        "type": "one",
        "showDefault": true,
        "choices": [
          {
            "id": "vollmilch",
            "name": "Vollmilch",
            "price": 0
          },
          {
            "id": "zartbitter",
            "name": "Zartbitter",
            "price": 0
          },
          {
            "id": "weiss",
            "name": "Weiß",
            "price": 0
          }
        ]
      },
      {
        "id": "milch",
        "name": "Milch",
        "type": "one",
        "choices": [
          {
            "id": "vollmilch",
            "name": "Vollmilch",
            "price": 0
          },
          {
            "id": "hafer",
            "name": "Hafer",
            "price": 30
          },
          {
            "id": "kokos-reis",
            "name": "Kokos-Reis",
            "price": 30
          },
          {
            "id": "vanille",
            "name": "Vanille",
            "price": 30
          }
        ]
      }
    ]
  },
  {
    "id": "goldene-milch",
    "group": "heisse-signature-klassiker",
    "name": "Goldene Milch",
    "station": "bar",
    "vat": 19,
    "price": 470,
    "options": [
      {
        "id": "milch",
        "name": "Milch",
        "type": "one",
        "choices": [
          {
            "id": "vollmilch",
            "name": "Vollmilch",
            "price": 0
          },
          {
            "id": "hafer",
            "name": "Hafer",
            "price": 30
          },
          {
            "id": "kokos-reis",
            "name": "Kokos-Reis",
            "price": 30
          },
          {
            "id": "vanille",
            "name": "Vanille",
            "price": 30
          }
        ]
      }
    ]
  },
  {
    "id": "spanish-latte",
    "group": "heisse-signature-klassiker",
    "name": "Spanish Latte",
    "station": "bar",
    "vat": 19,
    "price": 470,
    "options": [
      {
        "id": "milch",
        "name": "Milch",
        "type": "one",
        "choices": [
          {
            "id": "vollmilch",
            "name": "Vollmilch",
            "price": 0
          },
          {
            "id": "hafer",
            "name": "Hafer",
            "price": 30
          },
          {
            "id": "kokos-reis",
            "name": "Kokos-Reis",
            "price": 30
          },
          {
            "id": "vanille",
            "name": "Vanille",
            "price": 30
          }
        ]
      },
      {
        "id": "bohne",
        "name": "Bohne",
        "type": "one",
        "choices": [
          {
            "id": "standard",
            "name": "Hausbohne",
            "price": 0
          },
          {
            "id": "spezial",
            "name": "Fruchtig-beeriger Spezialitätenkaffee",
            "price": 40
          }
        ]
      },
      {
        "id": "decaf",
        "name": "Koffein",
        "type": "one",
        "choices": [
          {
            "id": "normal",
            "name": "Normal",
            "price": 0
          },
          {
            "id": "decaf",
            "name": "Entkoffeiniert",
            "price": 0
          }
        ]
      }
    ]
  },
  {
    "id": "chai-latte",
    "group": "heisse-signature-klassiker",
    "name": "Chai Latte",
    "station": "bar",
    "vat": 19,
    "price": 450,
    "options": [
      {
        "id": "milch",
        "name": "Milch",
        "type": "one",
        "choices": [
          {
            "id": "vollmilch",
            "name": "Vollmilch",
            "price": 0
          },
          {
            "id": "hafer",
            "name": "Hafer",
            "price": 30
          },
          {
            "id": "kokos-reis",
            "name": "Kokos-Reis",
            "price": 30
          },
          {
            "id": "vanille",
            "name": "Vanille",
            "price": 30
          }
        ]
      }
    ]
  },
  {
    "id": "traditional-mokka",
    "group": "heisse-signature-klassiker",
    "name": "Traditional Mokka",
    "station": "bar",
    "vat": 19,
    "price": 350,
    "options": []
  },
  {
    "id": "helva-latte",
    "group": "heisse-signature-klassiker",
    "name": "Helva Latte",
    "station": "bar",
    "vat": 19,
    "price": 490,
    "options": [
      {
        "id": "milch",
        "name": "Milch",
        "type": "one",
        "choices": [
          {
            "id": "vollmilch",
            "name": "Vollmilch",
            "price": 0
          },
          {
            "id": "hafer",
            "name": "Hafer",
            "price": 30
          },
          {
            "id": "kokos-reis",
            "name": "Kokos-Reis",
            "price": 30
          },
          {
            "id": "vanille",
            "name": "Vanille",
            "price": 30
          }
        ]
      }
    ]
  },
  {
    "id": "tee-nach-wahl",
    "group": "heisse-signature-klassiker",
    "name": "Tee nach Wahl",
    "station": "bar",
    "vat": 19,
    "price": 290,
    "options": []
  },
  {
    "id": "matcha-latte",
    "group": "heisse-matcha",
    "name": "Matcha Latte",
    "station": "bar",
    "vat": 19,
    "price": 490,
    "options": [
      {
        "id": "milch",
        "name": "Milch",
        "type": "one",
        "choices": [
          {
            "id": "hafer",
            "name": "Hafer (Standard)",
            "price": 0
          },
          {
            "id": "vollmilch",
            "name": "Vollmilch",
            "price": 0
          },
          {
            "id": "kokos-reis",
            "name": "Kokos-Reis",
            "price": 30
          },
          {
            "id": "vanille",
            "name": "Vanille",
            "price": 30
          }
        ]
      }
    ]
  },
  {
    "id": "dirty-matcha-latte",
    "group": "heisse-matcha",
    "name": "Dirty Matcha Latte",
    "station": "bar",
    "vat": 19,
    "price": 520,
    "options": [
      {
        "id": "milch",
        "name": "Milch",
        "type": "one",
        "choices": [
          {
            "id": "hafer",
            "name": "Hafer (Standard)",
            "price": 0
          },
          {
            "id": "vollmilch",
            "name": "Vollmilch",
            "price": 0
          },
          {
            "id": "kokos-reis",
            "name": "Kokos-Reis",
            "price": 30
          },
          {
            "id": "vanille",
            "name": "Vanille",
            "price": 30
          }
        ]
      }
    ]
  },
  {
    "id": "white-choc-matcha-latte",
    "group": "heisse-matcha",
    "name": "White Choc. Matcha Latte",
    "station": "bar",
    "vat": 19,
    "price": 550,
    "options": [
      {
        "id": "milch",
        "name": "Milch",
        "type": "one",
        "choices": [
          {
            "id": "hafer",
            "name": "Hafer (Standard)",
            "price": 0
          },
          {
            "id": "vollmilch",
            "name": "Vollmilch",
            "price": 0
          },
          {
            "id": "kokos-reis",
            "name": "Kokos-Reis",
            "price": 30
          },
          {
            "id": "vanille",
            "name": "Vanille",
            "price": 30
          }
        ]
      }
    ]
  },
  {
    "id": "matcha-pure",
    "group": "heisse-matcha",
    "name": "Matcha Pure",
    "station": "bar",
    "vat": 19,
    "price": 450,
    "options": []
  },
  {
    "id": "spanish-matcha-latte",
    "group": "heisse-matcha",
    "name": "Spanish Matcha Latte",
    "station": "bar",
    "vat": 19,
    "price": 520,
    "options": [
      {
        "id": "milch",
        "name": "Milch",
        "type": "one",
        "choices": [
          {
            "id": "hafer",
            "name": "Hafer (Standard)",
            "price": 0
          },
          {
            "id": "vollmilch",
            "name": "Vollmilch",
            "price": 0
          },
          {
            "id": "kokos-reis",
            "name": "Kokos-Reis",
            "price": 30
          },
          {
            "id": "vanille",
            "name": "Vanille",
            "price": 30
          }
        ]
      }
    ]
  },
  {
    "id": "iced-matcha-pure",
    "group": "kalte-iced-matcha",
    "name": "Iced Matcha Pure",
    "station": "bar",
    "vat": 19,
    "price": 550,
    "options": []
  },
  {
    "id": "iced-matcha-latte",
    "group": "kalte-iced-matcha",
    "name": "Iced Matcha Latte",
    "station": "bar",
    "vat": 19,
    "price": 590,
    "options": [
      {
        "id": "milch",
        "name": "Milch",
        "type": "one",
        "choices": [
          {
            "id": "hafer",
            "name": "Hafer (Standard)",
            "price": 0
          },
          {
            "id": "vollmilch",
            "name": "Vollmilch",
            "price": 0
          },
          {
            "id": "kokos-reis",
            "name": "Kokos-Reis",
            "price": 30
          },
          {
            "id": "vanille",
            "name": "Vanille",
            "price": 30
          }
        ]
      }
    ]
  },
  {
    "id": "strawberry-matcha-latte",
    "group": "kalte-iced-matcha",
    "name": "Iced Strawberry Matcha Latte",
    "station": "bar",
    "vat": 19,
    "price": 650,
    "options": [
      {
        "id": "milch",
        "name": "Milch",
        "type": "one",
        "choices": [
          {
            "id": "hafer",
            "name": "Hafer (Standard)",
            "price": 0
          },
          {
            "id": "vollmilch",
            "name": "Vollmilch",
            "price": 0
          },
          {
            "id": "kokos-reis",
            "name": "Kokos-Reis",
            "price": 30
          },
          {
            "id": "vanille",
            "name": "Vanille",
            "price": 30
          }
        ]
      }
    ]
  },
  {
    "id": "mango-matcha-latte",
    "group": "kalte-iced-matcha",
    "name": "Iced Mango Matcha Latte",
    "station": "bar",
    "vat": 19,
    "price": 650,
    "options": [
      {
        "id": "milch",
        "name": "Milch",
        "type": "one",
        "choices": [
          {
            "id": "hafer",
            "name": "Hafer (Standard)",
            "price": 0
          },
          {
            "id": "vollmilch",
            "name": "Vollmilch",
            "price": 0
          },
          {
            "id": "kokos-reis",
            "name": "Kokos-Reis",
            "price": 30
          },
          {
            "id": "vanille",
            "name": "Vanille",
            "price": 30
          }
        ]
      }
    ]
  },
  {
    "id": "vanilla-sea-salt-matcha",
    "group": "kalte-iced-matcha",
    "name": "Iced Vanilla Sea Salt Matcha",
    "station": "bar",
    "vat": 19,
    "price": 650,
    "options": [
      {
        "id": "milch",
        "name": "Milch",
        "type": "one",
        "choices": [
          {
            "id": "hafer",
            "name": "Hafer (Standard)",
            "price": 0
          },
          {
            "id": "vollmilch",
            "name": "Vollmilch",
            "price": 0
          },
          {
            "id": "kokos-reis",
            "name": "Kokos-Reis",
            "price": 30
          },
          {
            "id": "vanille",
            "name": "Vanille",
            "price": 30
          }
        ]
      }
    ]
  },
  {
    "id": "ube-matcha-latte",
    "group": "kalte-iced-matcha",
    "name": "Iced Ube Matcha Latte",
    "station": "bar",
    "vat": 19,
    "price": 700,
    "options": [
      {
        "id": "milch",
        "name": "Milch",
        "type": "one",
        "choices": [
          {
            "id": "hafer",
            "name": "Hafer (Standard)",
            "price": 0
          },
          {
            "id": "vollmilch",
            "name": "Vollmilch",
            "price": 0
          },
          {
            "id": "kokos-reis",
            "name": "Kokos-Reis",
            "price": 30
          },
          {
            "id": "vanille",
            "name": "Vanille",
            "price": 30
          }
        ]
      }
    ]
  },
  {
    "id": "iced-dirty-matcha-latte",
    "group": "kalte-iced-matcha",
    "name": "Iced Dirty Matcha Latte",
    "station": "bar",
    "vat": 19,
    "price": 680,
    "options": [
      {
        "id": "milch",
        "name": "Milch",
        "type": "one",
        "choices": [
          {
            "id": "hafer",
            "name": "Hafer (Standard)",
            "price": 0
          },
          {
            "id": "vollmilch",
            "name": "Vollmilch",
            "price": 0
          },
          {
            "id": "kokos-reis",
            "name": "Kokos-Reis",
            "price": 30
          },
          {
            "id": "vanille",
            "name": "Vanille",
            "price": 30
          }
        ]
      }
    ]
  },
  {
    "id": "orange-matcha",
    "group": "kalte-iced-matcha",
    "name": "Iced Orange Matcha",
    "station": "bar",
    "vat": 19,
    "price": 650,
    "options": [
      {
        "id": "milch",
        "name": "Milch",
        "type": "one",
        "choices": [
          {
            "id": "hafer",
            "name": "Hafer (Standard)",
            "price": 0
          },
          {
            "id": "vollmilch",
            "name": "Vollmilch",
            "price": 0
          },
          {
            "id": "kokos-reis",
            "name": "Kokos-Reis",
            "price": 30
          },
          {
            "id": "vanille",
            "name": "Vanille",
            "price": 30
          }
        ]
      }
    ]
  },
  {
    "id": "lychee-matcha",
    "group": "kalte-iced-matcha",
    "name": "Iced Lychee Matcha",
    "station": "bar",
    "vat": 19,
    "price": 750,
    "options": [
      {
        "id": "milch",
        "name": "Milch",
        "type": "one",
        "choices": [
          {
            "id": "hafer",
            "name": "Hafer (Standard)",
            "price": 0
          },
          {
            "id": "vollmilch",
            "name": "Vollmilch",
            "price": 0
          },
          {
            "id": "kokos-reis",
            "name": "Kokos-Reis",
            "price": 30
          },
          {
            "id": "vanille",
            "name": "Vanille",
            "price": 30
          }
        ]
      }
    ]
  },
  {
    "id": "iced-spanish-matcha-latte",
    "group": "kalte-iced-matcha",
    "name": "Iced Spanish Matcha Latte",
    "station": "bar",
    "vat": 19,
    "price": 650,
    "options": [
      {
        "id": "milch",
        "name": "Milch",
        "type": "one",
        "choices": [
          {
            "id": "hafer",
            "name": "Hafer (Standard)",
            "price": 0
          },
          {
            "id": "vollmilch",
            "name": "Vollmilch",
            "price": 0
          },
          {
            "id": "kokos-reis",
            "name": "Kokos-Reis",
            "price": 30
          },
          {
            "id": "vanille",
            "name": "Vanille",
            "price": 30
          }
        ]
      }
    ]
  },
  {
    "id": "bananabread-matcha-latte",
    "group": "kalte-iced-matcha",
    "name": "Iced Bananabread Matcha Latte",
    "station": "bar",
    "vat": 19,
    "price": 650,
    "options": [
      {
        "id": "milch",
        "name": "Milch",
        "type": "one",
        "choices": [
          {
            "id": "hafer",
            "name": "Hafer (Standard)",
            "price": 0
          },
          {
            "id": "vollmilch",
            "name": "Vollmilch",
            "price": 0
          },
          {
            "id": "kokos-reis",
            "name": "Kokos-Reis",
            "price": 30
          },
          {
            "id": "vanille",
            "name": "Vanille",
            "price": 30
          }
        ]
      }
    ]
  },
  {
    "id": "kokoswasser-matcha-cloud",
    "group": "kalte-iced-matcha",
    "name": "Iced Kokoswasser Matcha Cloud",
    "station": "bar",
    "vat": 19,
    "price": 650,
    "options": []
  },
  {
    "id": "frappe-caramel",
    "group": "kalte-iced-signatures",
    "name": "Frappé Caramel",
    "station": "bar",
    "vat": 19,
    "price": 600,
    "options": [
      {
        "id": "milch",
        "name": "Milch",
        "type": "one",
        "choices": [
          {
            "id": "vollmilch",
            "name": "Vollmilch",
            "price": 0
          },
          {
            "id": "hafer",
            "name": "Hafer",
            "price": 30
          },
          {
            "id": "kokos-reis",
            "name": "Kokos-Reis",
            "price": 30
          },
          {
            "id": "vanille",
            "name": "Vanille",
            "price": 30
          }
        ]
      },
      {
        "id": "bohne",
        "name": "Bohne",
        "type": "one",
        "choices": [
          {
            "id": "standard",
            "name": "Hausbohne",
            "price": 0
          },
          {
            "id": "spezial",
            "name": "Fruchtig-beeriger Spezialitätenkaffee",
            "price": 40
          }
        ]
      },
      {
        "id": "decaf",
        "name": "Koffein",
        "type": "one",
        "choices": [
          {
            "id": "normal",
            "name": "Normal",
            "price": 0
          },
          {
            "id": "decaf",
            "name": "Entkoffeiniert",
            "price": 0
          }
        ]
      }
    ]
  },
  {
    "id": "orange-espresso-tonic",
    "group": "kalte-iced-signatures",
    "name": "Orange Espresso Tonic",
    "station": "bar",
    "vat": 19,
    "price": 550,
    "options": [
      {
        "id": "bohne",
        "name": "Bohne",
        "type": "one",
        "choices": [
          {
            "id": "standard",
            "name": "Hausbohne",
            "price": 0
          },
          {
            "id": "spezial",
            "name": "Fruchtig-beeriger Spezialitätenkaffee",
            "price": 40
          }
        ]
      },
      {
        "id": "decaf",
        "name": "Koffein",
        "type": "one",
        "choices": [
          {
            "id": "normal",
            "name": "Normal",
            "price": 0
          },
          {
            "id": "decaf",
            "name": "Entkoffeiniert",
            "price": 0
          }
        ]
      }
    ]
  },
  {
    "id": "vanilla-ube-latte",
    "group": "kalte-iced-signatures",
    "name": "Vanilla Ube Latte",
    "station": "bar",
    "vat": 19,
    "price": 650,
    "options": [
      {
        "id": "milch",
        "name": "Milch",
        "type": "one",
        "choices": [
          {
            "id": "vollmilch",
            "name": "Vollmilch",
            "price": 0
          },
          {
            "id": "hafer",
            "name": "Hafer",
            "price": 30
          },
          {
            "id": "kokos-reis",
            "name": "Kokos-Reis",
            "price": 30
          },
          {
            "id": "vanille",
            "name": "Vanille",
            "price": 30
          }
        ]
      }
    ]
  },
  {
    "id": "iced-goldene-milch",
    "group": "kalte-iced-signatures",
    "name": "Iced Goldene Milch",
    "station": "bar",
    "vat": 19,
    "price": 550,
    "options": [
      {
        "id": "milch",
        "name": "Milch",
        "type": "one",
        "choices": [
          {
            "id": "vollmilch",
            "name": "Vollmilch",
            "price": 0
          },
          {
            "id": "hafer",
            "name": "Hafer",
            "price": 30
          },
          {
            "id": "kokos-reis",
            "name": "Kokos-Reis",
            "price": 30
          },
          {
            "id": "vanille",
            "name": "Vanille",
            "price": 30
          }
        ]
      }
    ]
  },
  {
    "id": "iced-chai-latte",
    "group": "kalte-iced-signatures",
    "name": "Iced Chai Latte",
    "station": "bar",
    "vat": 19,
    "price": 550,
    "options": [
      {
        "id": "milch",
        "name": "Milch",
        "type": "one",
        "choices": [
          {
            "id": "vollmilch",
            "name": "Vollmilch",
            "price": 0
          },
          {
            "id": "hafer",
            "name": "Hafer",
            "price": 30
          },
          {
            "id": "kokos-reis",
            "name": "Kokos-Reis",
            "price": 30
          },
          {
            "id": "vanille",
            "name": "Vanille",
            "price": 30
          }
        ]
      }
    ]
  },
  {
    "id": "iced-chocolate-latte",
    "group": "kalte-iced-signatures",
    "name": "Iced Chocolate Latte",
    "station": "bar",
    "vat": 19,
    "price": 500,
    "options": [
      {
        "id": "milch",
        "name": "Milch",
        "type": "one",
        "choices": [
          {
            "id": "vollmilch",
            "name": "Vollmilch",
            "price": 0
          },
          {
            "id": "hafer",
            "name": "Hafer",
            "price": 30
          },
          {
            "id": "kokos-reis",
            "name": "Kokos-Reis",
            "price": 30
          },
          {
            "id": "vanille",
            "name": "Vanille",
            "price": 30
          }
        ]
      }
    ]
  },
  {
    "id": "affogato",
    "group": "kalte-iced-signatures",
    "name": "Affogato",
    "station": "bar",
    "vat": 19,
    "price": 500,
    "options": [
      {
        "id": "bohne",
        "name": "Bohne",
        "type": "one",
        "choices": [
          {
            "id": "standard",
            "name": "Hausbohne",
            "price": 0
          },
          {
            "id": "spezial",
            "name": "Fruchtig-beeriger Spezialitätenkaffee",
            "price": 40
          }
        ]
      },
      {
        "id": "decaf",
        "name": "Koffein",
        "type": "one",
        "choices": [
          {
            "id": "normal",
            "name": "Normal",
            "price": 0
          },
          {
            "id": "decaf",
            "name": "Entkoffeiniert",
            "price": 0
          }
        ]
      }
    ]
  },
  {
    "id": "milchshake",
    "group": "kalte-iced-signatures",
    "name": "Milchshake",
    "station": "bar",
    "vat": 19,
    "price": 600,
    "options": [
      {
        "id": "milch",
        "name": "Milch",
        "type": "one",
        "choices": [
          {
            "id": "vollmilch",
            "name": "Vollmilch",
            "price": 0
          },
          {
            "id": "hafer",
            "name": "Hafer",
            "price": 30
          },
          {
            "id": "kokos-reis",
            "name": "Kokos-Reis",
            "price": 30
          },
          {
            "id": "vanille",
            "name": "Vanille",
            "price": 30
          }
        ]
      }
    ]
  },
  {
    "id": "kokoswasser-espresso-cloud",
    "group": "kalte-iced-signatures",
    "name": "Kokoswasser Espresso Cloud",
    "station": "bar",
    "vat": 19,
    "price": 600,
    "options": [
      {
        "id": "bohne",
        "name": "Bohne",
        "type": "one",
        "choices": [
          {
            "id": "standard",
            "name": "Hausbohne",
            "price": 0
          },
          {
            "id": "spezial",
            "name": "Fruchtig-beeriger Spezialitätenkaffee",
            "price": 40
          }
        ]
      },
      {
        "id": "decaf",
        "name": "Koffein",
        "type": "one",
        "choices": [
          {
            "id": "normal",
            "name": "Normal",
            "price": 0
          },
          {
            "id": "decaf",
            "name": "Entkoffeiniert",
            "price": 0
          }
        ]
      }
    ]
  },
  {
    "id": "earl-grey-lavender",
    "group": "kalte-iced-signatures",
    "name": "Earl Grey Lavender",
    "station": "bar",
    "vat": 19,
    "price": 550,
    "options": []
  },
  {
    "id": "iced-latte",
    "group": "kalte-iced-coffee",
    "name": "Iced Latte",
    "station": "bar",
    "vat": 19,
    "price": 500,
    "options": [
      {
        "id": "milch",
        "name": "Milch",
        "type": "one",
        "choices": [
          {
            "id": "vollmilch",
            "name": "Vollmilch",
            "price": 0
          },
          {
            "id": "hafer",
            "name": "Hafer",
            "price": 30
          },
          {
            "id": "kokos-reis",
            "name": "Kokos-Reis",
            "price": 30
          },
          {
            "id": "vanille",
            "name": "Vanille",
            "price": 30
          }
        ]
      },
      {
        "id": "bohne",
        "name": "Bohne",
        "type": "one",
        "choices": [
          {
            "id": "standard",
            "name": "Hausbohne",
            "price": 0
          },
          {
            "id": "spezial",
            "name": "Fruchtig-beeriger Spezialitätenkaffee",
            "price": 40
          }
        ]
      },
      {
        "id": "decaf",
        "name": "Koffein",
        "type": "one",
        "choices": [
          {
            "id": "normal",
            "name": "Normal",
            "price": 0
          },
          {
            "id": "decaf",
            "name": "Entkoffeiniert",
            "price": 0
          }
        ]
      }
    ]
  },
  {
    "id": "iced-americano",
    "group": "kalte-iced-coffee",
    "name": "Iced Americano",
    "station": "bar",
    "vat": 19,
    "price": 420,
    "options": [
      {
        "id": "bohne",
        "name": "Bohne",
        "type": "one",
        "choices": [
          {
            "id": "standard",
            "name": "Hausbohne",
            "price": 0
          },
          {
            "id": "spezial",
            "name": "Fruchtig-beeriger Spezialitätenkaffee",
            "price": 40
          }
        ]
      },
      {
        "id": "decaf",
        "name": "Koffein",
        "type": "one",
        "choices": [
          {
            "id": "normal",
            "name": "Normal",
            "price": 0
          },
          {
            "id": "decaf",
            "name": "Entkoffeiniert",
            "price": 0
          }
        ]
      }
    ]
  },
  {
    "id": "iced-americano-vanilla-cloud",
    "group": "kalte-iced-coffee",
    "name": "Iced Americano Vanilla Cloud",
    "station": "bar",
    "vat": 19,
    "price": 550,
    "options": [
      {
        "id": "bohne",
        "name": "Bohne",
        "type": "one",
        "choices": [
          {
            "id": "standard",
            "name": "Hausbohne",
            "price": 0
          },
          {
            "id": "spezial",
            "name": "Fruchtig-beeriger Spezialitätenkaffee",
            "price": 40
          }
        ]
      },
      {
        "id": "decaf",
        "name": "Koffein",
        "type": "one",
        "choices": [
          {
            "id": "normal",
            "name": "Normal",
            "price": 0
          },
          {
            "id": "decaf",
            "name": "Entkoffeiniert",
            "price": 0
          }
        ]
      }
    ]
  },
  {
    "id": "iced-vanilla-latte",
    "group": "kalte-iced-coffee",
    "name": "Iced Vanilla Latte",
    "station": "bar",
    "vat": 19,
    "price": 600,
    "options": [
      {
        "id": "milch",
        "name": "Milch",
        "type": "one",
        "choices": [
          {
            "id": "vollmilch",
            "name": "Vollmilch",
            "price": 0
          },
          {
            "id": "hafer",
            "name": "Hafer",
            "price": 30
          },
          {
            "id": "kokos-reis",
            "name": "Kokos-Reis",
            "price": 30
          },
          {
            "id": "vanille",
            "name": "Vanille",
            "price": 30
          }
        ]
      },
      {
        "id": "bohne",
        "name": "Bohne",
        "type": "one",
        "choices": [
          {
            "id": "standard",
            "name": "Hausbohne",
            "price": 0
          },
          {
            "id": "spezial",
            "name": "Fruchtig-beeriger Spezialitätenkaffee",
            "price": 40
          }
        ]
      },
      {
        "id": "decaf",
        "name": "Koffein",
        "type": "one",
        "choices": [
          {
            "id": "normal",
            "name": "Normal",
            "price": 0
          },
          {
            "id": "decaf",
            "name": "Entkoffeiniert",
            "price": 0
          }
        ]
      }
    ]
  },
  {
    "id": "cold-brew",
    "group": "kalte-iced-coffee",
    "name": "Cold Brew",
    "station": "bar",
    "vat": 19,
    "price": 450,
    "options": [
      {
        "id": "bohne",
        "name": "Bohne",
        "type": "one",
        "choices": [
          {
            "id": "standard",
            "name": "Hausbohne",
            "price": 0
          },
          {
            "id": "spezial",
            "name": "Fruchtig-beeriger Spezialitätenkaffee",
            "price": 40
          }
        ]
      },
      {
        "id": "decaf",
        "name": "Koffein",
        "type": "one",
        "choices": [
          {
            "id": "normal",
            "name": "Normal",
            "price": 0
          },
          {
            "id": "decaf",
            "name": "Entkoffeiniert",
            "price": 0
          }
        ]
      }
    ]
  },
  {
    "id": "cold-brew-vanilla-cloud",
    "group": "kalte-iced-coffee",
    "name": "Cold Brew Vanilla Cloud",
    "station": "bar",
    "vat": 19,
    "price": 600,
    "options": [
      {
        "id": "bohne",
        "name": "Bohne",
        "type": "one",
        "choices": [
          {
            "id": "standard",
            "name": "Hausbohne",
            "price": 0
          },
          {
            "id": "spezial",
            "name": "Fruchtig-beeriger Spezialitätenkaffee",
            "price": 40
          }
        ]
      },
      {
        "id": "decaf",
        "name": "Koffein",
        "type": "one",
        "choices": [
          {
            "id": "normal",
            "name": "Normal",
            "price": 0
          },
          {
            "id": "decaf",
            "name": "Entkoffeiniert",
            "price": 0
          }
        ]
      }
    ]
  },
  {
    "id": "iced-spanish-latte",
    "group": "kalte-iced-coffee",
    "name": "Iced Spanish Latte",
    "station": "bar",
    "vat": 19,
    "price": 550,
    "options": [
      {
        "id": "milch",
        "name": "Milch",
        "type": "one",
        "choices": [
          {
            "id": "vollmilch",
            "name": "Vollmilch",
            "price": 0
          },
          {
            "id": "hafer",
            "name": "Hafer",
            "price": 30
          },
          {
            "id": "kokos-reis",
            "name": "Kokos-Reis",
            "price": 30
          },
          {
            "id": "vanille",
            "name": "Vanille",
            "price": 30
          }
        ]
      },
      {
        "id": "bohne",
        "name": "Bohne",
        "type": "one",
        "choices": [
          {
            "id": "standard",
            "name": "Hausbohne",
            "price": 0
          },
          {
            "id": "spezial",
            "name": "Fruchtig-beeriger Spezialitätenkaffee",
            "price": 40
          }
        ]
      },
      {
        "id": "decaf",
        "name": "Koffein",
        "type": "one",
        "choices": [
          {
            "id": "normal",
            "name": "Normal",
            "price": 0
          },
          {
            "id": "decaf",
            "name": "Entkoffeiniert",
            "price": 0
          }
        ]
      }
    ]
  },
  {
    "id": "homemade-bio-limonade",
    "group": "kalte-erfrischendes",
    "name": "Homemade Bio Limonade",
    "station": "bar",
    "vat": 19,
    "price": 500,
    "options": []
  },
  {
    "id": "homemade-beeren-eistee",
    "group": "kalte-erfrischendes",
    "name": "Homemade Beeren-Eistee",
    "station": "bar",
    "vat": 19,
    "price": 500,
    "options": []
  },
  {
    "id": "slush-smoothie",
    "group": "kalte-erfrischendes",
    "name": "Slush Smoothie",
    "station": "bar",
    "vat": 19,
    "price": 550,
    "options": []
  },
  {
    "id": "orangensaft-apfelsaft",
    "group": "kalte-erfrischendes",
    "name": "Saft",
    "station": "bar",
    "vat": 19,
    "price": 300,
    "options": [
      {
        "id": "sorte",
        "name": "Sorte",
        "type": "one",
        "showDefault": true,
        "choices": [
          {
            "id": "orangensaft",
            "name": "Orangensaft",
            "price": 0
          },
          {
            "id": "apfelsaft",
            "name": "Apfelsaft",
            "price": 0
          }
        ]
      }
    ]
  },
  {
    "id": "wasser",
    "group": "kalte-erfrischendes",
    "name": "Wasser",
    "station": "bar",
    "vat": 19,
    "price": 250,
    "options": []
  },
  {
    "id": "avocado-ei",
    "group": "speisen-open-toast",
    "name": "Avocado-Ei",
    "station": "kitchen",
    "vat": 7,
    "price": 990,
    "options": [],
    "desc": "Avocadocreme, Blattsalat, Ei, Sprossen"
  },
  {
    "id": "burrata-bella",
    "group": "speisen-open-toast",
    "name": "Burrata Bella",
    "station": "kitchen",
    "vat": 7,
    "price": 1190,
    "options": [],
    "desc": "Pesto, Burrata, Hähnchenbrust, Tomate, Blattsalat"
  },
  {
    "id": "pastirma",
    "group": "speisen-open-toast",
    "name": "Pastırma",
    "station": "kitchen",
    "vat": 7,
    "price": 1090,
    "options": [],
    "desc": "Dattel-Curry Creme, Rinderschinken, Blattsalat, Weichkäse, Schnittlauch"
  },
  {
    "id": "lachs-avocado",
    "group": "speisen-open-toast",
    "name": "Lachs-Avocado",
    "station": "kitchen",
    "vat": 7,
    "price": 1150,
    "options": [
      {
        "id": "extras",
        "name": "Extras",
        "type": "many",
        "choices": [
          {
            "id": "cremiges-ei",
            "name": "Cremiges Ei",
            "price": 150
          }
        ]
      }
    ],
    "desc": "Dattel-Curry Creme, Räucherlachs, Avocado, Dill, Sprossen, Lauch"
  },
  {
    "id": "vegan-garden",
    "group": "speisen-open-toast",
    "name": "Vegan Garden",
    "station": "kitchen",
    "vat": 7,
    "price": 1050,
    "options": [],
    "desc": "Auberginencreme, Tomate, Zwiebel, Blattsalat, Sprossen, Granatapfelsauce",
    "tags": [
      "vegan"
    ]
  },
  {
    "id": "susser-camembert",
    "group": "speisen-open-toast",
    "name": "Süßer Camembert",
    "station": "kitchen",
    "vat": 7,
    "price": 950,
    "options": [],
    "desc": "Butter, Camembert, Apfel, Preiselbeer-Marmelade, Walnüsse"
  },
  {
    "id": "heisser-weichkase-fladen",
    "group": "speisen-warme-toasts",
    "name": "Heißer Weichkäse Fladen",
    "station": "kitchen",
    "vat": 7,
    "price": 750,
    "options": [],
    "desc": "Hausgemachte Kräuterbutter, Weichkäse"
  },
  {
    "id": "istanbul-toast",
    "group": "speisen-warme-toasts",
    "name": "Istanbul Toast",
    "station": "kitchen",
    "vat": 7,
    "price": 890,
    "options": [
      {
        "id": "wurst",
        "name": "Belag",
        "type": "one",
        "showDefault": true,
        "choices": [
          {
            "id": "sucuk",
            "name": "Sucuk",
            "price": 0
          },
          {
            "id": "pastirma",
            "name": "Pastırma",
            "price": 0
          }
        ]
      }
    ],
    "desc": "Tomaten-Paprikacreme, Sucuk/Pastırma, Käse, Frische Tomaten"
  },
  {
    "id": "fluffiges-brioche-sandwich",
    "group": "speisen-brioche",
    "name": "Fluffiges Brioche Sandwich",
    "station": "kitchen",
    "vat": 7,
    "price": 890,
    "options": [
      {
        "id": "extras",
        "name": "Extras",
        "type": "many",
        "choices": [
          {
            "id": "rinderschinken-pastirma",
            "name": "Rinderschinken (Pastırma)",
            "price": 250
          },
          {
            "id": "raucherlachs",
            "name": "Räucherlachs",
            "price": 300
          },
          {
            "id": "hahnchenbrust",
            "name": "Hähnchenbrust",
            "price": 200
          }
        ]
      }
    ],
    "desc": "Rührei, Avocado, Käse, Dattel-Curry-Mayo"
  },
  {
    "id": "linsensuppe",
    "group": "speisen-suppe",
    "name": "Linsensuppe (Mercimek)",
    "station": "kitchen",
    "vat": 7,
    "price": 790,
    "options": [],
    "desc": "Rote Linsen mit feinem Gemüse und orientalischen Gewürzen, serviert mit einer frischen Zitronenspalte",
    "tags": [
      "vegan",
      "glutenfrei"
    ]
  },
  {
    "id": "klassisches",
    "group": "speisen-fruhstucksteller",
    "name": "Klassisches",
    "station": "kitchen",
    "vat": 7,
    "price": 990,
    "options": [],
    "desc": "Ei, Käse, Hähnchenbrust, Marmelade, Butter, Gurken, Tomaten, 1 Brötchen, 1 Croissant"
  },
  {
    "id": "glow-up",
    "group": "speisen-fruhstucksteller",
    "name": "Glow UP",
    "station": "kitchen",
    "vat": 7,
    "price": 1250,
    "options": [],
    "desc": "Rührei, Sauerteigbrot, Avocado, Butter, Chiapudding, Obst"
  },
  {
    "id": "turkisches-fruhstuck",
    "group": "speisen-fruhstucksteller",
    "name": "Türkisches Frühstück",
    "station": "kitchen",
    "vat": 7,
    "price": 1290,
    "options": [],
    "desc": "Menemen (geschmorte Tomaten, Zwiebeln, Paprika, Ei) – serviert mit Oliven, Weichkäse, Fladenbrot und Tee"
  },
  {
    "id": "beerentraum",
    "group": "speisen-frische-waffeln",
    "name": "Beerentraum",
    "station": "kitchen",
    "vat": 7,
    "price": 750,
    "options": [],
    "desc": "Beeren, Sahne, Erdbeersauce, Puderzucker"
  },
  {
    "id": "matcha-erdbeere",
    "group": "speisen-frische-waffeln",
    "name": "Matcha-Erdbeere",
    "station": "kitchen",
    "vat": 7,
    "price": 850,
    "options": [],
    "desc": "Matchacreme, Erdbeeren, Erdbeersauce, Puderzucker"
  },
  {
    "id": "mellifluus-special",
    "group": "speisen-frische-waffeln",
    "name": "Mellifluus Special",
    "station": "kitchen",
    "vat": 7,
    "price": 950,
    "options": [],
    "desc": "Hausgemachte Honigcreme, Honig, Walnüsse, Eis nach Wahl"
  },
  {
    "id": "biscoff-lotus",
    "group": "speisen-frische-waffeln",
    "name": "Biscoff-Lotus",
    "station": "kitchen",
    "vat": 7,
    "price": 790,
    "options": [],
    "desc": "Lotus Biscoff Sauce, Lotus Kekse, Sahne"
  },
  {
    "id": "nutella",
    "group": "speisen-frische-waffeln",
    "name": "Nutella",
    "station": "kitchen",
    "vat": 7,
    "price": 790,
    "options": [],
    "desc": "Nutella, Banane, Haselnüsse, Sahne"
  },
  {
    "id": "blaubeer-zitronenzeste",
    "group": "speisen-frische-waffeln",
    "name": "Blaubeer-Zitronenzeste",
    "station": "kitchen",
    "vat": 7,
    "price": 850,
    "options": [],
    "desc": "Blaubeeren, Vanillesauce, Bio-Zitronenschale"
  },
  {
    "id": "kraftpaket",
    "group": "speisen-frische-waffeln",
    "name": "Kraftpaket",
    "station": "kitchen",
    "vat": 7,
    "price": 900,
    "options": [],
    "desc": "Erdnussmus, Bananen, Blaubeeren, Hanfsamen, Puderzucker",
    "tags": [
      "vegan"
    ]
  },
  {
    "id": "tahin-helva",
    "group": "speisen-griess-helva",
    "name": "Tahin-Helva",
    "station": "kitchen",
    "vat": 7,
    "price": 550,
    "options": [],
    "desc": "Helva mit Sesampaste und Kugel Vanilleeis"
  },
  {
    "id": "lotus-helva",
    "group": "speisen-griess-helva",
    "name": "Lotus-Helva",
    "station": "kitchen",
    "vat": 7,
    "price": 600,
    "options": [],
    "desc": "Helva mit Lotus Sauce und Kugel Vanilleeis"
  },
  {
    "id": "joghurt-chia-bowl",
    "group": "speisen-bowls",
    "name": "Joghurt Chia Bowl",
    "station": "kitchen",
    "vat": 7,
    "price": 1090,
    "options": [],
    "desc": "Griechischer Joghurt, Chia Pudding, Granola, Marmelade, Blaubeeren, Erdnussmus, Ahornsirup"
  },
  {
    "id": "buchweizen-porridge",
    "group": "speisen-bowls",
    "name": "Buchweizen Porridge",
    "station": "kitchen",
    "vat": 7,
    "price": 1250,
    "options": [],
    "desc": "Karamellisierte Banane, Schokolade, Erdnussmus",
    "tags": [
      "glutenfrei"
    ]
  },
  {
    "id": "booster-porridge",
    "group": "speisen-bowls",
    "name": "Booster Porridge",
    "station": "kitchen",
    "vat": 7,
    "price": 1190,
    "options": [],
    "desc": "Haferflocken, pflanzliche Milch, Banane, Beeren, Erdnussmus, Walnüsse, Hanfsamen, Ahornsirup",
    "tags": [
      "vegan"
    ]
  },
  {
    "id": "turkish-eggs",
    "group": "speisen-bowls",
    "name": "Turkish Eggs (Çılbır)",
    "station": "kitchen",
    "vat": 7,
    "price": 1390,
    "options": [],
    "desc": "Cremig gekochte Eier, Joghurt, frischer Dill & Minze, warme Chili-Butter, Weichkäse, Sauerteigbrot"
  },
  {
    "id": "acai-protein-bowl",
    "group": "speisen-bowls",
    "name": "Açaí Protein Bowl",
    "station": "kitchen",
    "vat": 7,
    "price": 1350,
    "options": [],
    "desc": "Açaí-Püree mit Beeren & Banane, Erdnussmus, Hanfsamen, Granola. 100% natürliches Pflanzeneiweiß",
    "tags": [
      "vegan"
    ]
  },
  {
    "id": "kugel-eis",
    "group": "speisen-eis",
    "name": "Kugel Eis",
    "station": "kitchen",
    "vat": 7,
    "price": 210,
    "options": [],
    "desc": "Verschiedene Eissorten vorne an der Eistheke"
  },
  {
    "id": "beeren-becher",
    "group": "speisen-eis",
    "name": "Beeren Becher",
    "station": "kitchen",
    "vat": 7,
    "price": 850,
    "options": [
      {
        "id": "extras",
        "name": "Extras",
        "type": "many",
        "choices": [
          {
            "id": "hanfsamen",
            "name": "Hanfsamen",
            "price": 150
          },
          {
            "id": "zuckerstreusel",
            "name": "Zuckerstreusel",
            "price": 80
          },
          {
            "id": "schokostreusel",
            "name": "Schokostreusel",
            "price": 80
          }
        ]
      }
    ],
    "desc": "3 Kugeln Eis, Beeren, Sahne, Erdbeersauce"
  }
];
