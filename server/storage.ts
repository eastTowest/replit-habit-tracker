import { type Habit, type InsertHabit, type HabitCompletion, type InsertHabitCompletion, type HabitWithStats } from "@shared/schema";
import { randomUUID } from "crypto";
import { format, isToday, startOfWeek, endOfWeek, differenceInDays, parseISO } from "date-fns";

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

  async createHabit(insertHabit: InsertHabit): Promise<Habit> {
    const id = randomUUID();
    const habit: Habit = {
      ...insertHabit,
      id,
      createdAt: new Date(),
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
    const completions = Array.from(this.habitCompletions.values())
      .filter(c => c.habitId === habitId)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    if (completions.length === 0) return 0;

    let streak = 0;
    let currentDate = new Date();
    
    // Check if completed today, if not start from yesterday
    const todayStr = format(currentDate, 'yyyy-MM-dd');
    if (completions[0].date !== todayStr) {
      currentDate.setDate(currentDate.getDate() - 1);
    }

    // Count consecutive days
    while (currentDate >= new Date('2020-01-01')) {
      const dateStr = format(currentDate, 'yyyy-MM-dd');
      const hasCompletion = completions.some(c => c.date === dateStr);
      
      if (hasCompletion) {
        streak++;
        currentDate.setDate(currentDate.getDate() - 1);
      } else {
        break;
      }
    }

    return streak;
  }

  private calculateWeeklyProgress(habitId: string): number {
    const weekStart = startOfWeek(new Date());
    const weekEnd = endOfWeek(new Date());
    
    const weekCompletions = Array.from(this.habitCompletions.values())
      .filter(c => c.habitId === habitId)
      .filter(c => {
        const date = parseISO(c.date);
        return date >= weekStart && date <= weekEnd;
      });

    const daysInWeek = 7;
    return Math.round((weekCompletions.length / daysInWeek) * 100);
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
