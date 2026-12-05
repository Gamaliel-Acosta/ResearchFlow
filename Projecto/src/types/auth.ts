export type RoleCode =
  | 'researcher'
  | 'student'
  | 'evaluator'
  | 'coordinator'
  | 'admin';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  roles: RoleCode[];
}
