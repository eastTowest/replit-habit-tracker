import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertHabitSchema, insertHabitCompletionSchema } from "@shared/schema";
import { format, startOfWeek, endOfWeek } from "date-fns";
import { setupAuth, isAuthenticated } from "./replitAuth";

export async function registerRoutes(app: Express): Promise<Server> {
  // Auth middleware - referenced from javascript_log_in_with_replit blueprint
  await setupAuth(app);

  // Auth routes - referenced from javascript_log_in_with_replit blueprint
  app.get('/api/auth/user', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      res.json(user);
    } catch (error) {
      console.error("Error fetching user:", error);
      res.status(500).json({ message: "Failed to fetch user" });
    }
  });
  // Get all habits with stats - protected route
  app.get("/api/habits", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const habits = await storage.getHabitsWithStats(userId);
      res.json(habits);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch habits" });
    }
  });

  // Create a new habit - protected route
  app.post("/api/habits", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const validatedData = insertHabitSchema.parse(req.body);
      const habit = await storage.createHabit(validatedData, userId);
      res.status(201).json(habit);
    } catch (error) {
      res.status(400).json({ message: "Invalid habit data", error: error });
    }
  });

  // Update a habit - protected route
  app.patch("/api/habits/:id", isAuthenticated, async (req: any, res) => {
    try {
      const { id } = req.params;
      const userId = req.user.claims.sub;
      const validatedData = insertHabitSchema.parse(req.body);
      const habit = await storage.updateHabit(id, validatedData, userId);
      
      if (!habit) {
        return res.status(404).json({ message: "Habit not found" });
      }
      
      res.json(habit);
    } catch (error) {
      res.status(400).json({ message: "Invalid habit data", error: error });
    }
  });

  // Delete a habit - protected route
  app.delete("/api/habits/:id", isAuthenticated, async (req: any, res) => {
    try {
      const { id } = req.params;
      const userId = req.user.claims.sub;
      const deleted = await storage.deleteHabit(id, userId);
      
      if (!deleted) {
        return res.status(404).json({ message: "Habit not found" });
      }
      
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ message: "Failed to delete habit" });
    }
  });

  // Toggle habit completion for today - protected route
  app.post("/api/habits/:id/toggle", isAuthenticated, async (req: any, res) => {
    try {
      const { id } = req.params;
      const userId = req.user.claims.sub;
      const today = format(new Date(), 'yyyy-MM-dd');
      
      // Get the habit to check if today is scheduled
      const habit = await storage.getHabit(id, userId);
      if (!habit) {
        return res.status(404).json({ message: "Habit not found" });
      }
      
      // Check if today is scheduled for this habit
      const todayDate = new Date();
      const isScheduled = storage.isScheduledDate(habit, todayDate);
      
      if (!isScheduled) {
        return res.status(400).json({ 
          message: "Cannot complete habit on unscheduled day",
          scheduled: false,
          date: today 
        });
      }
      
      // Handle weekly habits differently - check for any completion this week
      if (habit.frequency === "weekly") {
        const weeklyCompletion = await storage.hasWeeklyCompletion(id, todayDate, userId);
        
        if (weeklyCompletion.hasCompletion) {
          // Remove existing completion from this week
          await storage.deleteHabitCompletion(id, weeklyCompletion.existingCompletion!.date, userId);
          res.json({ 
            completed: false, 
            date: today, 
            scheduled: true, 
            removedDate: weeklyCompletion.existingCompletion!.date 
          });
        } else {
          // Add new completion for today
          const completion = await storage.createHabitCompletion({
            habitId: id,
            userId: userId,
            completedAt: new Date(),
            date: today,
          });
          res.json({ completed: true, date: today, completion, scheduled: true });
        }
      } else {
        // Handle daily and custom habits as before
        const existingCompletion = await storage.getHabitCompletions(id, today, today, userId);
        
        if (existingCompletion.length > 0) {
          // Remove completion
          await storage.deleteHabitCompletion(id, today, userId);
          res.json({ completed: false, date: today, scheduled: true });
        } else {
          // Add completion
          const completion = await storage.createHabitCompletion({
            habitId: id,
            userId: userId,
            completedAt: new Date(),
            date: today,
          });
          res.json({ completed: true, date: today, completion, scheduled: true });
        }
      }
    } catch (error) {
      res.status(500).json({ message: "Failed to toggle habit completion" });
    }
  });

  // Get calendar data - protected route
  app.get("/api/calendar/:year/:month", isAuthenticated, async (req: any, res) => {
    try {
      const year = parseInt(req.params.year);
      const month = parseInt(req.params.month);
      const userId = req.user.claims.sub;
      
      if (isNaN(year) || isNaN(month) || month < 1 || month > 12) {
        return res.status(400).json({ message: "Invalid year or month" });
      }
      
      const calendarData = await storage.getCalendarData(year, month, userId);
      res.json(calendarData);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch calendar data" });
    }
  });

  // Get habit completions - protected route
  app.get("/api/habits/:id/completions", isAuthenticated, async (req: any, res) => {
    try {
      const { id } = req.params;
      const { startDate, endDate } = req.query;
      const userId = req.user.claims.sub;
      
      const completions = await storage.getHabitCompletions(
        id,
        startDate as string,
        endDate as string,
        userId
      );
      
      res.json(completions);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch habit completions" });
    }
  });

  // Get overall stats - protected route
  app.get("/api/stats", isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const habits = await storage.getHabitsWithStats(userId);
      const today = format(new Date(), 'yyyy-MM-dd');
      
      const completedToday = habits.filter(h => h.completedToday).length;
      const activeHabits = habits.length;
      const weeklyProgress = habits.length > 0 
        ? Math.round(habits.reduce((sum, h) => sum + h.weeklyProgress, 0) / habits.length)
        : 0;
      
      const longestStreak = Math.max(...habits.map(h => h.currentStreak), 0);
      const totalCompletions = habits.reduce((sum, h) => sum + h.totalCompletions, 0);

      res.json({
        completedToday,
        activeHabits,
        weeklyProgress,
        longestStreak,
        totalCompletions,
      });
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch stats" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
