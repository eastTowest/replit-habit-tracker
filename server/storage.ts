import { 
  type Habit, 
  type InsertHabit, 
  type HabitCompletion, 
  type InsertHabitCompletion, 
  type HabitWithStats,
  type User,
  type UpsertUser,
  type UpdateUserProfile,
  type VerificationCode,
  type InsertVerificationCode,
  habits,
  habitCompletions,
  users,
  verificationCodes
} from "@shared/schema";
import { db } from "./db";
import { eq, and, desc, gte, lte } from "drizzle-orm";
import { format, startOfWeek, endOfWeek, getDay, eachDayOfInterval } from "date-fns";

export interface IStorage {
  // User operations - referenced from javascript_log_in_with_replit blueprint
  getUser(id: string): Promise<User | undefined>;
  upsertUser(user: UpsertUser): Promise<User>;
  updateUserProfile(id: string, profileData: UpdateUserProfile): Promise<User | undefined>;
  
  // MFA operations
  createVerificationCode(codeData: InsertVerificationCode): Promise<VerificationCode>;
  getVerificationCode(userId: string, type: "email" | "sms", purpose: "mfa_setup" | "login_verification" | "profile_update"): Promise<VerificationCode | undefined>;
  updateVerificationCode(id: string, updates: Partial<VerificationCode>): Promise<VerificationCode | undefined>;
  deleteExpiredVerificationCodes(): Promise<number>;
  
  // Habits
  createHabit(habit: InsertHabit, userId: string): Promise<Habit>;
  getHabits(userId: string): Promise<Habit[]>;
  getHabit(id: string, userId: string): Promise<Habit | undefined>;
  updateHabit(id: string, habit: Partial<InsertHabit>, userId: string): Promise<Habit | undefined>;
  deleteHabit(id: string, userId: string): Promise<boolean>;
  
  // Habit Completions
  createHabitCompletion(completion: InsertHabitCompletion): Promise<HabitCompletion>;
  getHabitCompletions(habitId?: string, startDate?: string, endDate?: string, userId?: string): Promise<HabitCompletion[]>;
  deleteHabitCompletion(habitId: string, date: string, userId: string): Promise<boolean>;
  
  // Stats and Analytics
  getHabitsWithStats(userId: string): Promise<HabitWithStats[]>;
  getCalendarData(year: number, month: number, userId: string): Promise<{ date: string; completionCount: number; totalHabits: number }[]>;
  
  // Helper methods that need to be accessible
  isScheduledDate(habit: Habit, date: Date): boolean;
  hasWeeklyCompletion(habitId: string, targetDate: Date, userId: string): Promise<{ hasCompletion: boolean; existingCompletion?: HabitCompletion }>;
}

// Referenced from javascript_database blueprint
export class DatabaseStorage implements IStorage {
  // User operations - referenced from javascript_log_in_with_replit blueprint
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async upsertUser(userData: UpsertUser): Promise<User> {
    const [user] = await db
      .insert(users)
      .values(userData)
      .onConflictDoUpdate({
        target: users.id,
        set: {
          ...userData,
          updatedAt: new Date(),
        },
      })
      .returning();
    return user;
  }

  async updateUserProfile(id: string, profileData: UpdateUserProfile): Promise<User | undefined> {
    const [user] = await db
      .update(users)
      .set({
        ...profileData,
        updatedAt: new Date(),
      })
      .where(eq(users.id, id))
      .returning();
    return user;
  }

  // MFA operations
  async createVerificationCode(codeData: InsertVerificationCode): Promise<VerificationCode> {
    const [code] = await db
      .insert(verificationCodes)
      .values(codeData)
      .returning();
    return code;
  }

  async getVerificationCode(
    userId: string, 
    type: "email" | "sms", 
    purpose: "mfa_setup" | "login_verification" | "profile_update"
  ): Promise<VerificationCode | undefined> {
    const [code] = await db
      .select()
      .from(verificationCodes)
      .where(
        and(
          eq(verificationCodes.userId, userId),
          eq(verificationCodes.type, type),
          eq(verificationCodes.purpose, purpose),
          eq(verificationCodes.used, false),
          gte(verificationCodes.expiresAt, new Date())
        )
      )
      .orderBy(desc(verificationCodes.createdAt))
      .limit(1);
    return code;
  }

  async updateVerificationCode(id: string, updates: Partial<VerificationCode>): Promise<VerificationCode | undefined> {
    const [code] = await db
      .update(verificationCodes)
      .set(updates)
      .where(eq(verificationCodes.id, id))
      .returning();
    return code;
  }

  async deleteExpiredVerificationCodes(): Promise<number> {
    const result = await db
      .delete(verificationCodes)
      .where(lte(verificationCodes.expiresAt, new Date()));
    return result.rowCount || 0;
  }

  // Helper function to check if a date is scheduled for a habit
  isScheduledDate(habit: Habit, date: Date): boolean {
    const dayOfWeek = getDay(date); // 0 = Sunday, 1 = Monday, etc.
    const dayNames = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
    const currentDayName = dayNames[dayOfWeek];

    switch (habit.frequency) {
      case "daily":
        return true;
      case "weekly":
        // Weekly habits can be completed on any day of the week
        return true;
      case "custom":
        return habit.frequencyDays?.includes(currentDayName) ?? false;
      default:
        return true;
    }
  }

  // Helper function to check if a weekly habit has been completed this week
  async hasWeeklyCompletion(habitId: string, targetDate: Date, userId: string): Promise<{ hasCompletion: boolean; existingCompletion?: HabitCompletion }> {
    const weekStart = startOfWeek(targetDate);
    const weekEnd = endOfWeek(targetDate);
    
    const weekStartStr = format(weekStart, 'yyyy-MM-dd');
    const weekEndStr = format(weekEnd, 'yyyy-MM-dd');
    
    const [weeklyCompletion] = await db
      .select()
      .from(habitCompletions)
      .where(
        and(
          eq(habitCompletions.habitId, habitId),
          eq(habitCompletions.userId, userId),
          gte(habitCompletions.date, weekStartStr),
          lte(habitCompletions.date, weekEndStr)
        )
      )
      .limit(1);
    
    return {
      hasCompletion: !!weeklyCompletion,
      existingCompletion: weeklyCompletion
    };
  }

  // Helper function to count scheduled days in a week
  private scheduledDaysInWeek(habit: Habit, weekStart: Date, weekEnd: Date): number {
    const daysInWeek = eachDayOfInterval({ start: weekStart, end: weekEnd });
    
    switch (habit.frequency) {
      case "daily":
        return 7;
      case "weekly":
        return 7; // Weekly habits can be completed any day
      case "custom":
        return daysInWeek.filter(date => this.isScheduledDate(habit, date)).length;
      default:
        return 7;
    }
  }

  async createHabit(insertHabit: InsertHabit, userId: string): Promise<Habit> {
    const [habit] = await db
      .insert(habits)
      .values({
        ...insertHabit,
        userId, // Link habit to user
      })
      .returning();
    return habit;
  }

  async getHabits(userId: string): Promise<Habit[]> {
    return await db
      .select()
      .from(habits)
      .where(eq(habits.userId, userId))
      .orderBy(desc(habits.createdAt));
  }

  async getHabit(id: string, userId: string): Promise<Habit | undefined> {
    const [habit] = await db
      .select()
      .from(habits)
      .where(and(eq(habits.id, id), eq(habits.userId, userId)));
    return habit;
  }

  async updateHabit(id: string, updateData: Partial<InsertHabit>, userId: string): Promise<Habit | undefined> {
    const [habit] = await db
      .update(habits)
      .set(updateData)
      .where(and(eq(habits.id, id), eq(habits.userId, userId)))
      .returning();
    return habit;
  }

  async deleteHabit(id: string, userId: string): Promise<boolean> {
    // Delete all completions for this habit first
    await db
      .delete(habitCompletions)
      .where(and(eq(habitCompletions.habitId, id), eq(habitCompletions.userId, userId)));

    const result = await db
      .delete(habits)
      .where(and(eq(habits.id, id), eq(habits.userId, userId)));
    
    return (result.rowCount ?? 0) > 0;
  }

  async createHabitCompletion(insertCompletion: InsertHabitCompletion): Promise<HabitCompletion> {
    const [completion] = await db
      .insert(habitCompletions)
      .values(insertCompletion)
      .returning();
    return completion;
  }

  async getHabitCompletions(habitId?: string, startDate?: string, endDate?: string, userId?: string): Promise<HabitCompletion[]> {
    const conditions = [];
    if (habitId) conditions.push(eq(habitCompletions.habitId, habitId));
    if (userId) conditions.push(eq(habitCompletions.userId, userId));
    if (startDate) conditions.push(gte(habitCompletions.date, startDate));
    if (endDate) conditions.push(lte(habitCompletions.date, endDate));

    let query = db.select().from(habitCompletions);
    
    if (conditions.length > 0) {
      query = query.where(and(...conditions));
    }

    return await query.orderBy(desc(habitCompletions.date));
  }

  async deleteHabitCompletion(habitId: string, date: string, userId: string): Promise<boolean> {
    const result = await db
      .delete(habitCompletions)
      .where(
        and(
          eq(habitCompletions.habitId, habitId),
          eq(habitCompletions.date, date),
          eq(habitCompletions.userId, userId)
        )
      );
    
    return (result.rowCount ?? 0) > 0;
  }

  private async calculateStreak(habitId: string, userId: string): Promise<number> {
    const habit = await this.getHabit(habitId, userId);
    if (!habit) return 0;

    const completions = await this.getHabitCompletions(habitId, undefined, undefined, userId);
    if (completions.length === 0) return 0;

    // Handle weekly habits differently - count consecutive weeks
    if (habit.frequency === "weekly") {
      let streak = 0;
      let currentWeekStart = startOfWeek(new Date());
      
      // Check if current week has a completion
      const currentWeekCompletion = await this.hasWeeklyCompletion(habitId, new Date(), userId);
      if (!currentWeekCompletion.hasCompletion) {
        return 0; // No completion this week breaks the streak
      }
      
      // Count consecutive weeks with completions
      while (currentWeekStart >= new Date('2020-01-01')) {
        const weekCompletion = await this.hasWeeklyCompletion(habitId, currentWeekStart, userId);
        
        if (weekCompletion.hasCompletion) {
          streak++;
        } else {
          break; // Break streak on first missing week
        }
        
        // Move to previous week
        currentWeekStart = new Date(currentWeekStart);
        currentWeekStart.setDate(currentWeekStart.getDate() - 7);
      }
      
      return streak;
    } else {
      // Handle daily and custom habits as before
      let streak = 0;
      let currentDate = new Date();
      
      // Check if completed today, if not and today is scheduled, return 0
      // Otherwise start from the most recent scheduled day
      const todayStr = format(currentDate, 'yyyy-MM-dd');
      const isTodayScheduled = this.isScheduledDate(habit, currentDate);
      const hasCompletionToday = completions.some(c => c.date === todayStr);
      
      if (isTodayScheduled && !hasCompletionToday) {
        return 0; // Break streak if today is scheduled but not completed
      }
      
      // If today is not scheduled, start from most recent scheduled day
      if (!isTodayScheduled) {
        // Find the most recent scheduled day
        while (currentDate >= new Date('2020-01-01')) {
          if (this.isScheduledDate(habit, currentDate)) {
            break;
          }
          currentDate.setDate(currentDate.getDate() - 1);
        }
      }

      // Count consecutive scheduled days with completions
      while (currentDate >= new Date('2020-01-01')) {
        // Only check if this date is scheduled for this habit
        if (this.isScheduledDate(habit, currentDate)) {
          const dateStr = format(currentDate, 'yyyy-MM-dd');
          const hasCompletion = completions.some(c => c.date === dateStr);
          
          if (hasCompletion) {
            streak++;
          } else {
            break; // Break streak on first missing scheduled day
          }
        }
        
        currentDate.setDate(currentDate.getDate() - 1);
      }

      return streak;
    }
  }

  private async calculateWeeklyProgress(habitId: string, userId: string): Promise<number> {
    const habit = await this.getHabit(habitId, userId);
    if (!habit) return 0;

    const weekStart = startOfWeek(new Date());
    const weekEnd = endOfWeek(new Date());
    
    const weekCompletions = await this.getHabitCompletions(
      habitId, 
      format(weekStart, 'yyyy-MM-dd'), 
      format(weekEnd, 'yyyy-MM-dd'),
      userId
    );

    // Handle weekly habits differently - max 1 completion per week
    if (habit.frequency === "weekly") {
      // For weekly habits: min(1, completions this week) / 1
      const progress = Math.min(1, weekCompletions.length);
      return Math.round(progress * 100);
    } else {
      // Get the number of scheduled days for this week
      const scheduledDaysThisWeek = this.scheduledDaysInWeek(habit, weekStart, weekEnd);
      
      if (scheduledDaysThisWeek === 0) return 0;
      
      return Math.round((weekCompletions.length / scheduledDaysThisWeek) * 100);
    }
  }

  async getHabitsWithStats(userId: string): Promise<HabitWithStats[]> {
    const userHabits = await this.getHabits(userId);
    const today = format(new Date(), 'yyyy-MM-dd');

    return Promise.all(userHabits.map(async (habit) => {
      const currentStreak = await this.calculateStreak(habit.id, userId);
      const weeklyProgress = await this.calculateWeeklyProgress(habit.id, userId);
      
      const todayCompletions = await this.getHabitCompletions(habit.id, today, today, userId);
      const totalCompletions = await this.getHabitCompletions(habit.id, undefined, undefined, userId);

      return {
        ...habit,
        currentStreak,
        completedToday: todayCompletions.length > 0,
        weeklyProgress,
        totalCompletions: totalCompletions.length,
      };
    }));
  }

  async getCalendarData(year: number, month: number, userId: string): Promise<{ date: string; completionCount: number; totalHabits: number }[]> {
    const startDate = new Date(year, month - 1, 1);
    const endDate = new Date(year, month, 0);
    const userHabits = await this.getHabits(userId);
    const totalHabits = userHabits.length;

    const calendarData: { date: string; completionCount: number; totalHabits: number }[] = [];

    for (let date = new Date(startDate); date <= endDate; date.setDate(date.getDate() + 1)) {
      const dateStr = format(date, 'yyyy-MM-dd');
      const dayCompletions = await this.getHabitCompletions(undefined, dateStr, dateStr, userId);

      calendarData.push({
        date: dateStr,
        completionCount: dayCompletions.length,
        totalHabits,
      });
    }

    return calendarData;
  }
}

// Referenced from javascript_database blueprint
export const storage = new DatabaseStorage();