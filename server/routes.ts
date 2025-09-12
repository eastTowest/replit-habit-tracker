import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { 
  insertHabitSchema, 
  insertHabitCompletionSchema,
  updateUserProfileSchema,
  sendCodeSchema,
  verifyCodeSchema
} from "@shared/schema";
import { format, startOfWeek, endOfWeek } from "date-fns";
import { setupAuth, isAuthenticated } from "./replitAuth";
import { mfaService } from "./mfaService";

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

  // User Profile routes - protected
  app.get('/api/profile', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }
      
      res.json(user);
    } catch (error) {
      console.error("Error fetching profile:", error);
      res.status(500).json({ message: "Failed to fetch profile" });
    }
  });

  app.put('/api/profile', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const validatedData = updateUserProfileSchema.parse(req.body);
      
      const updatedUser = await storage.updateUserProfile(userId, validatedData);
      
      if (!updatedUser) {
        return res.status(404).json({ message: "User not found" });
      }
      
      res.json(updatedUser);
    } catch (error) {
      console.error("Error updating profile:", error);
      res.status(400).json({ message: "Invalid profile data", error: error });
    }
  });

  // MFA routes - protected
  app.post('/api/mfa/setup', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { mfaEnabled, mfaMethod } = req.body;
      
      // Validate the MFA method
      if (mfaEnabled && !["email", "sms", "both"].includes(mfaMethod)) {
        return res.status(400).json({ message: "Invalid MFA method" });
      }
      
      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }
      
      // For SMS or both, user must have a phone number
      if (mfaEnabled && (mfaMethod === "sms" || mfaMethod === "both") && !user.phoneNumber) {
        return res.status(400).json({ 
          message: "Phone number is required for SMS-based MFA",
          requiresPhoneNumber: true 
        });
      }
      
      // Update MFA settings
      const updatedUser = await storage.updateUserProfile(userId, {
        mfaEnabled,
        mfaMethod: mfaEnabled ? mfaMethod : "email",
      });
      
      res.json({ 
        success: true, 
        message: mfaEnabled ? "MFA enabled successfully" : "MFA disabled successfully",
        user: updatedUser 
      });
    } catch (error) {
      console.error("Error setting up MFA:", error);
      res.status(500).json({ message: "Failed to setup MFA" });
    }
  });

  app.post('/api/mfa/send-code', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const validatedData = sendCodeSchema.parse(req.body);
      
      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }
      
      let result;
      
      if (validatedData.type === "email") {
        if (!user.email) {
          return res.status(400).json({ message: "Email address not found" });
        }
        result = await mfaService.sendEmailCode(userId, user.email, validatedData.purpose);
      } else if (validatedData.type === "sms") {
        if (!user.phoneNumber) {
          return res.status(400).json({ message: "Phone number not found. Please update your profile." });
        }
        result = await mfaService.sendSMSCode(userId, user.phoneNumber, validatedData.purpose);
      } else {
        return res.status(400).json({ message: "Invalid verification type" });
      }
      
      res.json(result);
    } catch (error) {
      console.error("Error sending verification code:", error);
      res.status(500).json({ message: "Failed to send verification code" });
    }
  });

  app.post('/api/mfa/verify-code', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const validatedData = verifyCodeSchema.parse(req.body);
      
      const result = await mfaService.verifyCode(
        userId, 
        validatedData.code, 
        validatedData.type, 
        validatedData.purpose
      );
      
      res.json(result);
    } catch (error) {
      console.error("Error verifying code:", error);
      res.status(500).json({ message: "Failed to verify code" });
    }
  });

  app.get('/api/mfa/remaining-attempts/:type/:purpose', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const { type, purpose } = req.params;
      
      if (!["email", "sms"].includes(type)) {
        return res.status(400).json({ message: "Invalid type" });
      }
      
      if (!["mfa_setup", "login_verification", "profile_update"].includes(purpose)) {
        return res.status(400).json({ message: "Invalid purpose" });
      }
      
      const remainingAttempts = await mfaService.getRemainingAttempts(
        userId, 
        type as "email" | "sms", 
        purpose as "mfa_setup" | "login_verification" | "profile_update"
      );
      
      res.json({ remainingAttempts });
    } catch (error) {
      console.error("Error checking remaining attempts:", error);
      res.status(500).json({ message: "Failed to check remaining attempts" });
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
