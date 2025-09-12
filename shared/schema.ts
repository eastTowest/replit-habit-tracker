import { sql } from "drizzle-orm";
import { pgTable, text, varchar, boolean, timestamp, integer, index, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Session storage table.
// (IMPORTANT) This table is mandatory for Replit Auth, don't drop it.
export const sessions = pgTable(
  "sessions",
  {
    sid: varchar("sid").primaryKey(),
    sess: jsonb("sess").notNull(),
    expire: timestamp("expire").notNull(),
  },
  (table) => [index("IDX_session_expire").on(table.expire)],
);

// User storage table.
// (IMPORTANT) This table is mandatory for Replit Auth, don't drop it.
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: varchar("email").unique(),
  firstName: varchar("first_name"),
  lastName: varchar("last_name"),
  profileImageUrl: varchar("profile_image_url"),
  phoneNumber: varchar("phone_number"), // E.164 format
  address: text("address"),
  city: varchar("city"),
  state: varchar("state"),
  zipCode: varchar("zip_code"),
  country: varchar("country"),
  dateOfBirth: varchar("date_of_birth"), // YYYY-MM-DD format
  mfaEnabled: boolean("mfa_enabled").default(false),
  mfaMethod: varchar("mfa_method", { enum: ["email", "sms", "both"] }).default("email"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Verification codes table for MFA
export const verificationCodes = pgTable("verification_codes", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull(),
  code: varchar("code", { length: 6 }).notNull(),
  type: varchar("type", { enum: ["email", "sms"] }).notNull(),
  purpose: varchar("purpose", { enum: ["mfa_setup", "login_verification", "profile_update"] }).notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  used: boolean("used").default(false),
  attempts: integer("attempts").default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("IDX_verification_codes_user_id").on(table.userId),
  index("IDX_verification_codes_expires_at").on(table.expiresAt),
]);

export const habits = pgTable("habits", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull(), // Link habits to users
  name: text("name").notNull(),
  description: text("description"),
  frequency: varchar("frequency", { enum: ["daily", "weekly", "custom"] }).notNull().default("daily"),
  frequencyDays: text("frequency_days").array(), // For custom frequency: ["monday", "tuesday", etc.]
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const habitCompletions = pgTable("habit_completions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  habitId: varchar("habit_id").notNull(),
  userId: varchar("user_id").notNull(), // Link completions to users
  completedAt: timestamp("completed_at").notNull(),
  date: varchar("date").notNull(), // YYYY-MM-DD format for easy querying
});

export const insertHabitSchema = createInsertSchema(habits).omit({
  id: true,
  userId: true,
  createdAt: true,
}).extend({
  frequencyDays: z.array(z.enum(["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"])).optional(),
}).refine((data) => {
  if (data.frequency === "custom") {
    return data.frequencyDays && data.frequencyDays.length > 0;
  }
  return true;
}, {
  message: "frequencyDays is required and cannot be empty when frequency is 'custom'",
  path: ["frequencyDays"]
});

export const insertHabitCompletionSchema = createInsertSchema(habitCompletions).omit({
  id: true,
});

// MFA-related schemas
export const insertVerificationCodeSchema = createInsertSchema(verificationCodes).omit({
  id: true,
  createdAt: true,
});

export const updateUserProfileSchema = createInsertSchema(users).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  phoneNumber: z.string().regex(/^\+[1-9]\d{1,14}$/, "Phone number must be in E.164 format (+1234567890)").optional(),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format").optional(),
  mfaMethod: z.enum(["email", "sms", "both"]).optional(),
}).partial();

export const sendCodeSchema = z.object({
  type: z.enum(["email", "sms"]),
  purpose: z.enum(["mfa_setup", "login_verification", "profile_update"]),
});

export const verifyCodeSchema = z.object({
  code: z.string().length(6, "Code must be 6 digits"),
  type: z.enum(["email", "sms"]),
  purpose: z.enum(["mfa_setup", "login_verification", "profile_update"]),
});

export type InsertHabit = z.infer<typeof insertHabitSchema>;
export type Habit = typeof habits.$inferSelect;
export type InsertHabitCompletion = z.infer<typeof insertHabitCompletionSchema>;
export type HabitCompletion = typeof habitCompletions.$inferSelect;

// User types for Replit Auth
export type UpsertUser = typeof users.$inferInsert;
export type User = typeof users.$inferSelect;

// MFA types
export type InsertVerificationCode = z.infer<typeof insertVerificationCodeSchema>;
export type VerificationCode = typeof verificationCodes.$inferSelect;
export type UpdateUserProfile = z.infer<typeof updateUserProfileSchema>;
export type SendCodeRequest = z.infer<typeof sendCodeSchema>;
export type VerifyCodeRequest = z.infer<typeof verifyCodeSchema>;

// Extended types for frontend
export type HabitWithStats = Habit & {
  currentStreak: number;
  completedToday: boolean;
  weeklyProgress: number;
  totalCompletions: number;
};
