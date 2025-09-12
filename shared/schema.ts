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
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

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

export type InsertHabit = z.infer<typeof insertHabitSchema>;
export type Habit = typeof habits.$inferSelect;
export type InsertHabitCompletion = z.infer<typeof insertHabitCompletionSchema>;
export type HabitCompletion = typeof habitCompletions.$inferSelect;

// User types for Replit Auth
export type UpsertUser = typeof users.$inferInsert;
export type User = typeof users.$inferSelect;

// Extended types for frontend
export type HabitWithStats = Habit & {
  currentStreak: number;
  completedToday: boolean;
  weeklyProgress: number;
  totalCompletions: number;
};
