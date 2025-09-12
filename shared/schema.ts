import { sql } from "drizzle-orm";
import { pgTable, text, varchar, boolean, timestamp, integer } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const habits = pgTable("habits", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  description: text("description"),
  frequency: varchar("frequency", { enum: ["daily", "weekly", "custom"] }).notNull().default("daily"),
  frequencyDays: text("frequency_days").array(), // For custom frequency: ["monday", "tuesday", etc.]
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const habitCompletions = pgTable("habit_completions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  habitId: varchar("habit_id").notNull(),
  completedAt: timestamp("completed_at").notNull(),
  date: varchar("date").notNull(), // YYYY-MM-DD format for easy querying
});

export const insertHabitSchema = createInsertSchema(habits).omit({
  id: true,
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

// Extended types for frontend
export type HabitWithStats = Habit & {
  currentStreak: number;
  completedToday: boolean;
  weeklyProgress: number;
  totalCompletions: number;
};
