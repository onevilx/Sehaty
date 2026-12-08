import { JwtPayload } from '../auth/interfaces/jwt-payload.interface';

export interface BookingActor {
  userId: string;
  roles: readonly string[];
}

export const bookingActor = (user: JwtPayload): BookingActor => ({
  userId: user.sub,
  roles: user.roles,
});
