export interface CircleUser {
  id: string;
  full_name: string;
  avatar_url: string | null;
}

export interface CircleInvitation {
  id: string;
  status: "PENDING";
  created_at: string;
  user: CircleUser;
}

export interface CircleConnection {
  id: string;
  status: "ACCEPTED";
  created_at: string;
  user: CircleUser;
  online: boolean;
}

export interface CircleSnapshot {
  friends: CircleConnection[];
  incoming: CircleInvitation[];
  outgoing: CircleInvitation[];
}

export interface CircleProfile extends CircleUser {
  online: boolean;
  member_since?: string;
  connected_since?: string;
}

export interface CirclePresenceEvent {
  user_id: string;
  online: boolean;
}

