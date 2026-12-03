/**
 * RBAC. As permissões são verificadas no backend (middleware requirePermission),
 * nunca só na interface.
 */
export type Role = 'ADMIN' | 'SUPERVISOR' | 'ANALYST' | 'OPERATOR';
export const ROLES: Role[] = ['ADMIN', 'SUPERVISOR', 'ANALYST', 'OPERATOR'];

export const PERMISSIONS = [
  'reports.read', 'productivity.read', 'export', 'import', 'import.revert', 'history.read',
  'audit.read', 'users.manage', 'settings.manage', 'backups.manage', 'data.purge',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

/** Só o administrador pode ter estas, nunca por concessão individual. */
const ADMIN_ONLY: Permission[] = ['audit.read', 'users.manage', 'settings.manage', 'backups.manage', 'data.purge'];
/** Concessões individuais permitidas (ex.: supervisor com permissão de importar). */
const GRANTABLE: Permission[] = ['export', 'import', 'import.revert', 'productivity.read', 'history.read'];

const BASE: Record<Role, Permission[]> = {
  ADMIN: [...PERMISSIONS],
  SUPERVISOR: ['reports.read', 'productivity.read', 'export', 'history.read'],
  ANALYST: ['reports.read', 'productivity.read', 'history.read'],
  OPERATOR: ['reports.read'],
};

export function can(role: Role, perm: Permission, extras: readonly string[] = []): boolean {
  if (BASE[role]?.includes(perm)) return true;
  if (role === 'ADMIN') return true;
  return GRANTABLE.includes(perm) && extras.includes(perm);
}

export function validExtras(extras: readonly string[]): Permission[] {
  return extras.filter((e): e is Permission => (GRANTABLE as string[]).includes(e));
}
export { ADMIN_ONLY, GRANTABLE };
