<p align="center"><img src="images/icon.png" width="128" alt="Kamera PTZ"></p>

<h1 align="center">Kamera PTZ (Tuya) dla Home Assistant</h1>

<p align="center">
  <a href="https://github.com/hacs/integration"><img src="https://img.shields.io/badge/HACS-Custom-41BDF5.svg" alt="HACS"></a>
  <a href="https://github.com/Webdroonix/ha-kamera-ptz/releases"><img src="https://img.shields.io/github/v/release/Webdroonix/ha-kamera-ptz" alt="Wydanie"></a>
  <a href="https://github.com/Webdroonix/ha-kamera-ptz/actions/workflows/validate.yml"><img src="https://github.com/Webdroonix/ha-kamera-ptz/actions/workflows/validate.yml/badge.svg" alt="Walidacja"></a>
</p>

<p align="center">
  <a href="https://my.home-assistant.io/redirect/hacs_repository/?owner=Webdroonix&repository=ha-kamera-ptz&category=integration"><img src="https://my.home-assistant.io/badges/hacs_repository.svg" alt="Otwórz w HACS"></a>
</p>

Oficjalna integracja **Tuya** pokazuje obraz z kamer obrotowych (np. LSC Smart Camera PTZ z Action), ale **nie pozwala ich obracać**. Ta integracja to dodaje – razem z gotową kartą do pulpitu.

## Co potrafi

- 🎮 **Obracanie strzałkami** – w górę, w dół, w lewo i w prawo; przytrzymanie strzałki = kolejne kroki. Po skosie – przez usługę.
- 🏠 **Pozycja domowa** – zapamiętaj widok usługą `kamera_ptz.ustaw_dom` i wracaj do niego przyciskiem na karcie (albo automatycznie po X minutach). Powrót liczony jest z czasu pracy silnika, więc jest przybliżony.
- 🗣️ **Mówienie przez głośnik** – wpisz tekst (TTS) albo przytrzymaj i powiedz własnym głosem (przez https).
- 📱 **Pełny ekran po obróceniu telefonu** – karta sama przechodzi na cały ekran w poziomie.
- 🙈 **Tryb prywatności** – jeśli kamera ma przełącznik zasłaniania, karta go pokazuje.
- 🔌 **Bez dodatkowych kluczy** – korzysta z połączenia, które już ma integracja Tuya (sterowanie idzie przez chmurę Tuya).

## Wymagania

- Home Assistant 2025.1 lub nowszy.
- Kamera dodana przez oficjalną integrację **Tuya**, z funkcją obrotu (`ptz_control`).

## Instalacja

### HACS (polecane)

1. Kliknij przycisk **Otwórz w HACS** powyżej (albo HACS → ⋮ → *Własne repozytoria* → `https://github.com/Webdroonix/ha-kamera-ptz`, kategoria *Integracja*).
2. Pobierz **Kamera PTZ (Tuya)** i uruchom ponownie Home Assistant.
3. **Ustawienia → Urządzenia i usługi → Dodaj integrację → Kamera PTZ**.

### Ręcznie

Skopiuj folder `custom_components/kamera_ptz` do `config/custom_components/`, uruchom ponownie HA i dodaj integrację jak wyżej.

## Karta

Karta ładuje się sama – nie trzeba dodawać zasobu. Dodaj na pulpicie kartę **Kamera PTZ** albo wklej:

```yaml
type: custom:kamera-ptz-card
entity: camera.kuchnia
```

| Opcja | Domyślnie | Opis |
|---|---|---|
| `entity` | – | **Wymagane.** Kamera Tuya. |
| `nazwa` | `Kamera` | Nazwa w pasku „NA ŻYWO” na pełnym ekranie. |
| `krok` | `0.2` | Ile sekund kręci się silnik na jedno stuknięcie (0,1 s ≈ 10°). |
| `privacy` | – | Przełącznik zasłaniania kamery (`switch.…`). |
| `glosnik` | – | Głośnik (`media_player.…`) – włącza przycisk mówienia. |
| `tts` | pierwszy `tts.*` | Silnik TTS do mówienia tekstem. |
| `glos` | – | Głos TTS, np. `pl-PL-ZofiaNeural` (Edge TTS). |
| `jezyk` | język HA | Język TTS, np. `pl-PL`. |
| `auto_pelny` | `true` | Pełny ekran po obróceniu telefonu poziomo. |
| `back` | – | Ścieżka przycisku „wstecz”, np. `/lovelace/0`. |

> **Mówienie własnym głosem** działa tylko, gdy HA jest otwarty przez **https** (tak wymagają przeglądarki). Po http zostaje mówienie tekstem – na telefonie wystarczy dyktowanie z klawiatury 🎤.

## Usługi

| Usługa | Co robi |
|---|---|
| `kamera_ptz.obroc` | Obraca kamerę (`kierunek`, `czas` w sekundach, `auto_powrot`). |
| `kamera_ptz.stop` | Zatrzymuje silnik. |
| `kamera_ptz.kalibruj` | Pełny obrót kalibracyjny – kamera wraca na środek. |
| `kamera_ptz.wroc` | Wraca do pozycji domowej. |
| `kamera_ptz.ustaw_dom` | Obecny widok staje się pozycją domową. |

Przykład – obróć kamerę w stronę drzwi, gdy ktoś zadzwoni:

```yaml
action: kamera_ptz.obroc
data:
  entity_id: camera.kuchnia
  kierunek: lewo
  czas: 1.2
```

## Opcje

**Auto-powrót** (minuty, domyślnie `0` = wyłączony): po tylu minutach od ostatniego obrotu kamera sama wraca do pozycji domowej. Zmienisz to w *Ustawienia → Urządzenia i usługi → Kamera PTZ → Konfiguruj*.

---

### English

Adds pan/tilt control to Tuya cameras that the official Tuya integration shows but can't move. Includes a Lovelace card (`custom:kamera-ptz-card`) with arrows, home position, talk-through-speaker and automatic fullscreen in landscape. Install via HACS (custom repository, category *Integration*), restart, then add the **Kamera PTZ** integration.

---

Twórca: [Webdroonix](https://webdroonix.github.io/o-mnie/) · Licencja: MIT
