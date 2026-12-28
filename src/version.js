// Build metadata injected by Vite (`define`); safe fallbacks keep unit tests and
// unusual bundling setups working.
/* global __APP_VERSION__, __APP_COMMIT__, __APP_BUILD_DATE__ */

export const VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.0.0';
export const COMMIT = typeof __APP_COMMIT__ !== 'undefined' ? __APP_COMMIT__ : '';
export const BUILD_DATE = typeof __APP_BUILD_DATE__ !== 'undefined' ? __APP_BUILD_DATE__ : '';
