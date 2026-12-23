"""Stałe integracji Kamera PTZ."""
DOMAIN = "kamera_ptz"
VERSION = "1.0.0"
CONF_POWROT = "powrot_min"
DOMYSLNY_POWROT = 0  # minut; 0 = kamera zostaje tam, gdzie ją obrócono
CARD_URL = f"/{DOMAIN}/kamera-ptz-card.js"
KIERUNKI = {"gora": "0", "gora_prawo": "1", "prawo": "2", "dol_prawo": "3",
            "dol": "4", "dol_lewo": "5", "lewo": "6", "gora_lewo": "7"}
WEKTOR = {"gora": (0, 1), "gora_prawo": (1, 1), "prawo": (1, 0), "dol_prawo": (1, -1),
          "dol": (0, -1), "dol_lewo": (-1, -1), "lewo": (-1, 0), "gora_lewo": (-1, 1)}
