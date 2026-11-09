import { JwtPayload } from '../auth/interfaces/jwt-payload.interface';

export interface BookingActor {
  userId: string;
  roles: readonly string[];
}

// Only use a payload already verified by JwtAuthGuard, never client body fields.
export const bookingActor = (user: JwtPayload): BookingActor => ({
  userId: user.sub,
  roles: user.roles,
});
