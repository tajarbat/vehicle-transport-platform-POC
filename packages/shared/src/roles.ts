export const ROLES = ['ADMIN', 'WAREHOUSE_MANAGER', 'DISPATCHER', 'FINANCE_MANAGER'] as const;
export type RoleName = (typeof ROLES)[number];

export const ROLE_LABELS: Record<RoleName, string> = {
  ADMIN: 'Administrator',
  WAREHOUSE_MANAGER: 'Warehouse Manager',
  DISPATCHER: 'Dispatcher',
  FINANCE_MANAGER: 'Finance Manager',
};

/** Landing route for each role after sign-in. */
export const ROLE_HOME: Record<RoleName, string> = {
  ADMIN: '/admin',
  WAREHOUSE_MANAGER: '/warehouse',
  DISPATCHER: '/dispatch',
  FINANCE_MANAGER: '/finance',
};
