import { type Habit, type InsertHabit, type HabitCompletion, type InsertHabitCompletion, type HabitWithStats } from "@shared/schema";
import { randomUUID } from "crypto";
import { format, isToday, startOfWeek, endOfWeek, differenceInDays, parseISO, getDay, eachDayOfInterval } from "date-fns";

export interface IStorage {
  // Habits
  createHabit(habit: InsertHabit): Promise<Habit>;
  getHabits(): Promise<Habit[]>;
  getHabit(id: string): Promise<Habit | undefined>;
  updateHabit(id: string, habit: Partial<InsertHabit>): Promise<Habit | undefined>;
  deleteHabit(id: string): Promise<boolean>;
  
  // Habit Completions
  createHabitCompletion(completion: InsertHabitCompletion): Promise<HabitCompletion>;
  getHabitCompletions(habitId?: string, startDate?: string, endDate?: string): Promise<HabitCompletion[]>;
  deleteHabitCompletion(habitId: string, date: string): Promise<boolean>;
  
  // Stats and Analytics
  getHabitsWithStats(): Promise<HabitWithStats[]>;
  getCalendarData(year: number, month: number): Promise<{ date: string; completionCount: number; totalHabits: number }[]>;
}

export class MemStorage implements IStorage {
  private habits: Map<string, Habit>;
  private habitCompletions: Map<string, HabitCompletion>;

  constructor() {
    this.habits = new Map();
    this.habitCompletions = new Map();
  }

  // Helper function to check if a date is scheduled for a habit
  public isScheduledDate(habit: Habit, date: Date): boolean {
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
  public hasWeeklyCompletion(habitId: string, targetDate: Date): { hasCompletion: boolean; existingCompletion?: HabitCompletion } {
    const weekStart = startOfWeek(targetDate);
    const weekEnd = endOfWeek(targetDate);
    
    const weekStartStr = format(weekStart, 'yyyy-MM-dd');
    const weekEndStr = format(weekEnd, 'yyyy-MM-dd');
    
    const weeklyCompletion = Array.from(this.habitCompletions.values())
      .find(c => c.habitId === habitId && c.date >= weekStartStr && c.date <= weekEndStr);
    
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

  async createHabit(insertHabit: InsertHabit): Promise<Habit> {
    const id = randomUUID();
    const habit: Habit = {
      ...insertHabit,
      id,
      createdAt: new Date(),
      description: insertHabit.description ?? null,
      frequencyDays: insertHabit.frequencyDays ?? null,
    };
    this.habits.set(id, habit);
    return habit;
  }

  async getHabits(): Promise<Habit[]> {
    return Array.from(this.habits.values());
  }

  async getHabit(id: string): Promise<Habit | undefined> {
    return this.habits.get(id);
  }

  async updateHabit(id: string, updateData: Partial<InsertHabit>): Promise<Habit | undefined> {
    const habit = this.habits.get(id);
    if (!habit) return undefined;

    const updatedHabit: Habit = { ...habit, ...updateData };
    this.habits.set(id, updatedHabit);
    return updatedHabit;
  }

  async deleteHabit(id: string): Promise<boolean> {
    const deleted = this.habits.delete(id);
    // Also delete all completions for this habit
    Array.from(this.habitCompletions.entries())
      .filter(([_, completion]) => completion.habitId === id)
      .forEach(([completionId]) => this.habitCompletions.delete(completionId));
    return deleted;
  }

  async createHabitCompletion(insertCompletion: InsertHabitCompletion): Promise<HabitCompletion> {
    const id = randomUUID();
    const completion: HabitCompletion = {
      ...insertCompletion,
      id,
    };
    this.habitCompletions.set(id, completion);
    return completion;
  }

  async getHabitCompletions(habitId?: string, startDate?: string, endDate?: string): Promise<HabitCompletion[]> {
    let completions = Array.from(this.habitCompletions.values());

    if (habitId) {
      completions = completions.filter(c => c.habitId === habitId);
    }

    if (startDate) {
      completions = completions.filter(c => c.date >= startDate);
    }

    if (endDate) {
      completions = completions.filter(c => c.date <= endDate);
    }

    return completions.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }

  async deleteHabitCompletion(habitId: string, date: string): Promise<boolean> {
    const completionToDelete = Array.from(this.habitCompletions.entries())
      .find(([_, completion]) => completion.habitId === habitId && completion.date === date);
    
    if (completionToDelete) {
      return this.habitCompletions.delete(completionToDelete[0]);
    }
    return false;
  }

  private calculateStreak(habitId: string): number {
    const habit = this.habits.get(habitId);
    if (!habit) return 0;

    const completions = Array.from(this.habitCompletions.values())
      .filter(c => c.habitId === habitId)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    if (completions.length === 0) return 0;

    // Handle weekly habits differently - count consecutive weeks
    if (habit.frequency === "weekly") {
      let streak = 0;
      let currentWeekStart = startOfWeek(new Date());
      
      // Check if current week has a completion
      const currentWeekCompletion = this.hasWeeklyCompletion(habitId, new Date());
      if (!currentWeekCompletion.hasCompletion) {
        return 0; // No completion this week breaks the streak
      }
      
      // Count consecutive weeks with completions
      while (currentWeekStart >= new Date('2020-01-01')) {
        const weekCompletion = this.hasWeeklyCompletion(habitId, currentWeekStart);
        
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

  private calculateWeeklyProgress(habitId: string): number {
    const habit = this.habits.get(habitId);
    if (!habit) return 0;

    const weekStart = startOfWeek(new Date());
    const weekEnd = endOfWeek(new Date());
    
    const weekCompletions = Array.from(this.habitCompletions.values())
      .filter(c => c.habitId === habitId)
      .filter(c => {
        const date = parseISO(c.date);
        return date >= weekStart && date <= weekEnd;
      });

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

  async getHabitsWithStats(): Promise<HabitWithStats[]> {
    const habits = await this.getHabits();
    const today = format(new Date(), 'yyyy-MM-dd');

    return Promise.all(habits.map(async (habit) => {
      const currentStreak = this.calculateStreak(habit.id);
      const weeklyProgress = this.calculateWeeklyProgress(habit.id);
      
      const todayCompletion = Array.from(this.habitCompletions.values())
        .find(c => c.habitId === habit.id && c.date === today);
      
      const totalCompletions = Array.from(this.habitCompletions.values())
        .filter(c => c.habitId === habit.id).length;

      return {
        ...habit,
        currentStreak,
        completedToday: !!todayCompletion,
        weeklyProgress,
        totalCompletions,
      };
    }));
  }

  async getCalendarData(year: number, month: number): Promise<{ date: string; completionCount: number; totalHabits: number }[]> {
    const startDate = new Date(year, month - 1, 1);
    const endDate = new Date(year, month, 0);
    const totalHabits = this.habits.size;

    const calendarData: { date: string; completionCount: number; totalHabits: number }[] = [];

    for (let date = new Date(startDate); date <= endDate; date.setDate(date.getDate() + 1)) {
      const dateStr = format(date, 'yyyy-MM-dd');
      const dayCompletions = Array.from(this.habitCompletions.values())
        .filter(c => c.date === dateStr);

      calendarData.push({
        date: dateStr,
        completionCount: dayCompletions.length,
        totalHabits,
      });
    }

    return calendarData;
  }
}

export const storage = new MemStorage();
