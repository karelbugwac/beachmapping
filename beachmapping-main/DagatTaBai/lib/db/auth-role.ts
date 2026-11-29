export type AuthRole = 'user' | 'beach_owner' | 'beach_manager' | 'admin';

export function resolveProfileRole(role: unknown): AuthRole {
  switch (role) {
    case 'user':
    case 'beach_owner':
    case 'beach_manager':
    case 'admin':
      return role;
    default:
      return 'user';
  }
}
