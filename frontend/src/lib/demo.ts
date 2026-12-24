/** Demo online? Ditentukan saat build lewat DEMO_MODE. Penguncian sebenarnya ada di server; ini hanya tampilannya. */
declare const __DEMO__: boolean | undefined;
export const isDemo = typeof __DEMO__ !== 'undefined' && __DEMO__;
export const DEMO_UPLOAD_OFF = 'Uploading is turned off in the online demo';
