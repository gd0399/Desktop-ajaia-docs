export type Role = "owner" | "editor" | "viewer";
export type ShareRole = Exclude<Role, "owner">;

export interface User {
  id: string;
  name: string;
  email: string;
}

export interface DocSummary {
  id: string;
  title: string;
  role: Role;
  ownerName: string;
  updatedAt: string;
  updatedByName: string;
  sharedWithCount: number;
}

export interface Doc extends DocSummary {
  content: object;
  version: number;
}

export interface Share {
  user: User;
  role: ShareRole;
}
