import type { HabitWithStats } from "@shared/schema";

interface MotivationalMessage {
  title: string;
  description: string;
}

export function getMotivationalMessage(habits: HabitWithStats[]): MotivationalMessage | null {
  if (!habits || habits.length === 0) {
    return null;
  }

  const completedToday = habits.filter(h => h.completedToday).length;
  const totalHabits = habits.length;
  const longestStreak = Math.max(...habits.map(h => h.currentStreak), 0);
  const averageStreak = habits.reduce((sum, h) => sum + h.currentStreak, 0) / habits.length;

  // Perfect day achievement
  if (completedToday === totalHabits && totalHabits > 0) {
    return {
      title: "Perfect Day! 🎉",
      description: `Amazing! You've completed all ${totalHabits} habits today. You're on fire!`,
    };
  }

  // Milestone streaks
  if (longestStreak >= 100) {
    return {
      title: "Century Champion! 💯",
      description: `Incredible! You've reached a ${longestStreak}-day streak. You're a true habit master!`,
    };
  }

  if (longestStreak >= 50) {
    return {
      title: "Streak Legend! 🏆",
      description: `Outstanding! Your ${longestStreak}-day streak shows incredible dedication. Keep going!`,
    };
  }

  if (longestStreak >= 30) {
    return {
      title: "Monthly Master! 🌟",
      description: `Fantastic! You've maintained a habit for ${longestStreak} days straight. That's a whole month!`,
    };
  }

  if (longestStreak >= 21) {
    return {
      title: "Habit Builder! ⭐",
      description: `Great work! ${longestStreak} days of consistency. You're officially building lasting habits!`,
    };
  }

  if (longestStreak >= 7) {
    return {
      title: "Weekly Warrior! 🔥",
      description: `Nice! You've kept up a habit for ${longestStreak} days. A whole week of progress!`,
    };
  }

  // Strong completion rate
  const completionRate = (completedToday / totalHabits) * 100;
  if (completionRate >= 80) {
    return {
      title: "Strong Start! 💪",
      description: `You've completed ${completedToday} out of ${totalHabits} habits today. Keep up the momentum!`,
    };
  }

  // Encouragement for beginners
  if (averageStreak >= 3) {
    return {
      title: "Building Momentum! 🚀",
      description: "Great job staying consistent! Every day you complete your habits, you're getting stronger.",
    };
  }

  // Default encouragement
  if (completedToday > 0) {
    return {
      title: "Keep Going! 🎯",
      description: `You've completed ${completedToday} habit${completedToday === 1 ? '' : 's'} today. Progress is progress!`,
    };
  }

  // Fresh start encouragement
  return {
    title: "Ready for Success! ✨",
    description: "Today is a fresh start! Check off your first habit and begin building amazing routines.",
  };
}
