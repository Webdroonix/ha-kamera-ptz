"""Konfiguracja Kamera PTZ: jedna instancja, opcja auto-powrotu."""
from __future__ import annotations

import voluptuous as vol

from homeassistant import config_entries
from homeassistant.core import callback

from .const import CONF_POWROT, DOMAIN, DOMYSLNY_POWROT


class KameraPtzFlow(config_entries.ConfigFlow, domain=DOMAIN):
    VERSION = 1

    async def async_step_user(self, user_input=None):
        if self._async_current_entries():
            return self.async_abort(reason="single_instance_allowed")
        if user_input is not None:
            return self.async_create_entry(title="Kamera PTZ", data={}, options=user_input)
        return self.async_show_form(step_id="user", data_schema=vol.Schema({
            vol.Optional(CONF_POWROT, default=DOMYSLNY_POWROT): vol.All(int, vol.Range(min=0, max=120))}))

    @staticmethod
    @callback
    def async_get_options_flow(entry):
        return KameraPtzOpcje()


class KameraPtzOpcje(config_entries.OptionsFlow):
    async def async_step_init(self, user_input=None):
        if user_input is not None:
            return self.async_create_entry(data=user_input)
        teraz = self.config_entry.options.get(CONF_POWROT, DOMYSLNY_POWROT)
        return self.async_show_form(step_id="init", data_schema=vol.Schema({
            vol.Optional(CONF_POWROT, default=teraz): vol.All(int, vol.Range(min=0, max=120))}))
