export const AUTHORIZATION_CHANGED_EVENT = 'auth.authorization.changed';

export interface AuthorizationChangedEvent {
  userIds: string[];
}
