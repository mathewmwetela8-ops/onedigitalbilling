/** What kind of session the app is running: a signed-in business, a demo preview, or this device only. */
export type Role = 'owner' | 'staff' | 'admin';

export interface Mode {
  kind: 'cloud' | 'demo' | 'local';
  tenantId: string;
  role: Role;
  /** Signed-in person is a One Digital platform admin */
  platformAdmin: boolean;
}

export const mode: Mode = { kind: 'local', tenantId: 'local', role: 'owner', platformAdmin: false };

export function setMode(m: Mode) {
  Object.assign(mode, m);
}

export const canEditSettings = () => mode.role === 'owner' || mode.role === 'admin';

/** Demo previews run from a link like /demo/<token>; the router keeps that prefix on every page. */
const m = typeof location !== 'undefined' ? location.pathname.match(/^\/demo\/([A-Za-z0-9]{24,80})/) : null;
export const demoToken: string | null = m ? m[1] : null;
export const routerBase: string | undefined = m ? m[0] : undefined;
