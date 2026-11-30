export type MemberIdentity = {
  createdAt: string;
  fullName: string;
  ieeeId: string;
  id: string;
  updatedAt: string;
};

export type MemberRosterRow = MemberIdentity & {
  registeredAt: string;
  registrationId: string;
};

export type MemberActionState = {
  message: string;
  status: "idle" | "error" | "success";
};

export const initialMemberActionState: MemberActionState = {
  message: "",
  status: "idle",
};
