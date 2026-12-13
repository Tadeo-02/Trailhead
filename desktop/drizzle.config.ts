// Used by `npm run update`: the same config as ../drizzle.config.ts, minus the
// "confirm every statement" prompt, so schema changes apply without a terminal.
// Changes that could lose data still stop and ask; the update then fails safely.
import config from '../drizzle.config';

export default { ...config, strict: false, verbose: false };
