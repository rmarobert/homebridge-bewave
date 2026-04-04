"use strict";
const settings_1 = require("./settings");
const bewave_platform_1 = require("./bewave.platform");
module.exports = (api) => {
    api.registerPlatform(settings_1.PLUGIN_NAME, settings_1.PLATFORM_NAME, bewave_platform_1.BeWavePlatform);
};
