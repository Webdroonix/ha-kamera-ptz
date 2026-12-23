"""Kamera PTZ – obracanie kamer Tuya PTZ, auto-powrót i mówienie przez głośnik.

Serwisy: kamera_ptz.obroc / stop / kalibruj / wroc / ustaw_dom.
Endpoint: POST /api/kamera_ptz/mow?glosnik=media_player.x (nagranie z przeglądarki → mp3 → głośnik).
Karta: custom:kamera-ptz-card (ładowana automatycznie).
"""
from __future__ import annotations

import asyncio
import logging
import os
import secrets
import time
from pathlib import Path

import voluptuous as vol
from aiohttp import web

from homeassistant.components import frontend
from homeassistant.components.camera import DATA_COMPONENT
from homeassistant.components.http import HomeAssistantView, StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, ServiceCall
from homeassistant.exceptions import HomeAssistantError
import homeassistant.helpers.config_validation as cv
from homeassistant.helpers.event import async_call_later
from homeassistant.helpers.network import NoURLAvailableError, get_url
from homeassistant.helpers.storage import Store

from .const import CARD_URL, CONF_POWROT, DOMAIN, DOMYSLNY_POWROT, KIERUNKI, VERSION, WEKTOR

_LOGGER = logging.getLogger(__name__)
CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)
SERWISY = ("obroc", "stop", "kalibruj", "wroc", "ustaw_dom")
SCHEMAT_KAMERY = vol.Schema({vol.Required("entity_id"): cv.entity_id})


def _encja(hass: HomeAssistant, entity_id: str):
    comp = hass.data.get(DATA_COMPONENT)
    ent = comp.get_entity(entity_id) if comp else None
    if ent is None or not hasattr(ent, "device"):
        raise HomeAssistantError(f"{entity_id}: to nie jest kamera Tuya")
    if "ptz_control" not in getattr(ent.device, "function", {}):
        raise HomeAssistantError(f"{entity_id}: kamera nie ma obrotu (ptz_control)")
    return ent


async def _wyslij(hass: HomeAssistant, ent, komendy: list[dict]) -> None:
    if hasattr(ent, "_send_command"):
        await hass.async_add_executor_job(ent._send_command, komendy)
        return
    mgr = getattr(ent, "device_manager", None) or getattr(ent, "_device_manager", None)
    if mgr is None:
        raise HomeAssistantError("brak dostępu do menedżera Tuya")
    await hass.async_add_executor_job(mgr.send_commands, ent.device.id, komendy)


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    dane = hass.data.setdefault(DOMAIN, {})
    blokady: dict[str, asyncio.Lock] = {}
    timery: dict[str, object] = {}
    store = Store(hass, 1, f"{DOMAIN}.przesuniecie")
    # przesunięcie od pozycji „dom” w sekundach pracy silnika: {encja: [poziomo(+prawo), pionowo(+góra)]}
    przes: dict[str, list[float]] = (await store.async_load()) or {}
    dane.update(timery=timery)

    def powrot_s() -> int:
        return int(entry.options.get(CONF_POWROT, DOMYSLNY_POWROT)) * 60

    async def _ruch(ent, kierunek: str, czas: float) -> None:
        await _wyslij(hass, ent, [{"code": "ptz_control", "value": KIERUNKI[kierunek]}])
        await asyncio.sleep(czas)
        await _wyslij(hass, ent, [{"code": "ptz_stop", "value": True}])

    def _zapisz() -> None:
        store.async_delay_save(lambda: przes, 1)

    def _anuluj_timer(eid: str) -> None:
        stary = timery.pop(eid, None)
        if stary:
            stary()

    async def _wroc(eid: str) -> None:
        ent = _encja(hass, eid)
        dx, dy = przes.get(eid, [0.0, 0.0])
        async with blokady.setdefault(eid, asyncio.Lock()):
            if abs(dx) >= 0.05:
                await _ruch(ent, "lewo" if dx > 0 else "prawo", min(abs(dx), 15))
                await asyncio.sleep(0.4)
            if abs(dy) >= 0.05:
                await _ruch(ent, "dol" if dy > 0 else "gora", min(abs(dy), 15))
        przes[eid] = [0.0, 0.0]
        _zapisz()

    async def obroc(call: ServiceCall) -> None:
        eid, kier = call.data["entity_id"], call.data["kierunek"]
        ent = _encja(hass, eid)
        czas = float(call.data["czas"])
        async with blokady.setdefault(eid, asyncio.Lock()):
            await _ruch(ent, kier, czas)
        vx, vy = WEKTOR[kier]
        p = przes.setdefault(eid, [0.0, 0.0])
        p[0] += vx * czas
        p[1] += vy * czas
        _zapisz()
        _anuluj_timer(eid)
        if call.data["auto_powrot"] and powrot_s() > 0:
            async def _auto(_now, eid=eid) -> None:
                timery.pop(eid, None)
                try:
                    await _wroc(eid)
                except HomeAssistantError as err:
                    _LOGGER.warning("auto-powrót %s: %s", eid, err)
            timery[eid] = async_call_later(hass, powrot_s(), _auto)

    async def stop(call: ServiceCall) -> None:
        await _wyslij(hass, _encja(hass, call.data["entity_id"]), [{"code": "ptz_stop", "value": True}])

    async def kalibruj(call: ServiceCall) -> None:
        eid = call.data["entity_id"]
        await _wyslij(hass, _encja(hass, eid), [{"code": "ptz_calibration", "value": True}])
        przes[eid] = [0.0, 0.0]
        _zapisz()

    async def wroc(call: ServiceCall) -> None:
        _anuluj_timer(call.data["entity_id"])
        await _wroc(call.data["entity_id"])

    async def ustaw_dom(call: ServiceCall) -> None:
        _anuluj_timer(call.data["entity_id"])
        przes[call.data["entity_id"]] = [0.0, 0.0]
        _zapisz()

    hass.services.async_register(DOMAIN, "obroc", obroc, schema=vol.Schema({
        vol.Required("entity_id"): cv.entity_id,
        vol.Required("kierunek"): vol.In(list(KIERUNKI)),
        vol.Optional("czas", default=0.6): vol.All(vol.Coerce(float), vol.Range(min=0.1, max=5)),
        vol.Optional("auto_powrot", default=True): cv.boolean,
    }))
    for nazwa, fn in (("stop", stop), ("kalibruj", kalibruj), ("wroc", wroc), ("ustaw_dom", ustaw_dom)):
        hass.services.async_register(DOMAIN, nazwa, fn, schema=SCHEMAT_KAMERY)

    if not dane.get("http"):
        dane["http"] = True
        hass.http.register_view(MowaView())
        await hass.http.async_register_static_paths([
            StaticPathConfig(CARD_URL, str(Path(__file__).parent / "www" / "kamera-ptz-card.js"), True)])
        frontend.add_extra_js_url(hass, f"{CARD_URL}?v={VERSION}")
    entry.async_on_unload(entry.add_update_listener(_po_zmianie))
    return True


async def _po_zmianie(hass: HomeAssistant, entry: ConfigEntry) -> None:
    await hass.config_entries.async_reload(entry.entry_id)


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    for anuluj in hass.data.get(DOMAIN, {}).get("timery", {}).values():
        anuluj()
    for nazwa in SERWISY:
        hass.services.async_remove(DOMAIN, nazwa)
    return True


class MowaView(HomeAssistantView):
    """POST /api/kamera_ptz/mow?glosnik=media_player.x – nagranie z przeglądarki → mp3 → głośnik."""

    url = f"/api/{DOMAIN}/mow"
    name = f"api:{DOMAIN}:mow"
    requires_auth = True

    async def post(self, request: web.Request) -> web.Response:
        hass: HomeAssistant = request.app["hass"]
        glosnik = request.query.get("glosnik", "")
        if not glosnik.startswith("media_player.") or hass.states.get(glosnik) is None:
            return self.json_message("nieznany głośnik", 400)
        dane = await request.read()
        if not 500 < len(dane) < 8_000_000:
            return self.json_message("nagranie puste albo za duże", 400)
        kat = hass.config.path("www", f"{DOMAIN}_mowa")
        nazwa = f"m_{int(time.time())}_{secrets.token_hex(8)}"
        wej, wyj = f"{kat}/{nazwa}.in", f"{kat}/{nazwa}.mp3"
        await hass.async_add_executor_job(_zapisz_plik, kat, wej, dane)
        proc = await asyncio.create_subprocess_exec(
            _ffmpeg(hass), "-hide_banner", "-loglevel", "error", "-y", "-i", wej,
            "-af", "highpass=f=120,loudnorm=I=-14:TP=-1.5,adelay=300", "-ac", "1", "-ar", "44100", "-b:a", "128k", wyj,
            stdout=asyncio.subprocess.DEVNULL, stderr=asyncio.subprocess.PIPE)
        _, err = await proc.communicate()
        await hass.async_add_executor_job(_sprzatnij, kat, wej)
        if proc.returncode != 0:
            _LOGGER.warning("ffmpeg: %s", err.decode(errors="ignore")[:300])
            return self.json_message("nie udało się przerobić nagrania", 500)
        try:
            baza = get_url(hass, allow_external=False, prefer_external=False)
        except NoURLAvailableError:
            return self.json_message("ustaw wewnętrzny adres HA (Ustawienia → Sieć)", 500)
        await hass.services.async_call("media_player", "play_media", {
            "entity_id": glosnik, "media_content_id": f"{baza}/local/{DOMAIN}_mowa/{nazwa}.mp3",
            "media_content_type": "music"}, blocking=False)
        return self.json({"ok": True})


def _ffmpeg(hass: HomeAssistant) -> str:
    try:
        from homeassistant.components.ffmpeg import get_ffmpeg_manager
        return get_ffmpeg_manager(hass).binary
    except Exception:  # noqa: BLE001
        return "ffmpeg"


def _zapisz_plik(kat: str, sciezka: str, dane: bytes) -> None:
    os.makedirs(kat, exist_ok=True)
    with open(sciezka, "wb") as plik:
        plik.write(dane)


def _sprzatnij(kat: str, wej: str) -> None:
    try:
        os.remove(wej)
    except OSError:
        pass
    teraz = time.time()
    for nazwa in os.listdir(kat):
        sciezka = os.path.join(kat, nazwa)
        if teraz - os.path.getmtime(sciezka) > 3600:
            try:
                os.remove(sciezka)
            except OSError:
                pass
