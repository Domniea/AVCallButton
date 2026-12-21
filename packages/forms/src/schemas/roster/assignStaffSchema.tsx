import { z } from "zod";

export const assignStaffSchema = z.object({
    email: z.string().email(),
    eventRank: z.coerce.number(),
    workspaceRoleRank: z.coerce.number().optional(),
});