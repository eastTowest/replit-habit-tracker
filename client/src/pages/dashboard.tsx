import { useQuery } from "@tanstack/react-query";
import { Plus, TrendingUp, Calendar, Award, User, Settings, Shield, LogOut } from "lucide-react";
import { useState } from "react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import HabitCard from "@/components/habit-card";
import CalendarView from "@/components/calendar-view";
import NewHabitModal from "@/components/new-habit-modal";
import { getMotivationalMessage } from "@/lib/motivational-messages";
import type { HabitWithStats, User as UserType } from "@shared/schema";

interface Stats {
  completedToday: number;
  activeHabits: number;
  weeklyProgress: number;
  longestStreak: number;
  totalCompletions: number;
}

export default function Dashboard() {
  const [isNewHabitModalOpen, setIsNewHabitModalOpen] = useState(false);

  const { data: habits = [], isLoading: habitsLoading } = useQuery<HabitWithStats[]>({
    queryKey: ["/api/habits"],
  });

  const { data: stats } = useQuery<Stats>({
    queryKey: ["/api/stats"],
  });

  const { data: user } = useQuery<UserType>({
    queryKey: ["/api/auth/user"],
  });

  const motivationalMessage = getMotivationalMessage(habits);

  if (habitsLoading) {
    return (
      <div className="min-h-screen bg-background">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="animate-pulse space-y-4">
            <div className="h-8 bg-muted rounded w-1/3"></div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[...Array(6)].map((_, i) => (
                <div key={i} className="h-24 bg-muted rounded"></div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="bg-card border-b border-border sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 bg-primary rounded-lg flex items-center justify-center">
                <TrendingUp className="h-5 w-5 text-primary-foreground" />
              </div>
              <div>
                <h1 className="text-xl font-semibold text-foreground">HabitFlow</h1>
                <p className="text-xs text-muted-foreground">Your personal growth companion</p>
              </div>
            </div>
            
            <div className="flex items-center space-x-4">
              {stats && stats.longestStreak > 0 && (
                <div className="hidden sm:flex items-center space-x-2 bg-secondary px-3 py-1.5 rounded-md">
                  <span className="text-sm font-medium" data-testid="text-total-streak">{stats.longestStreak}</span>
                  <span className="text-xs text-muted-foreground">day streak</span>
                </div>
              )}
              
              <Button 
                onClick={() => setIsNewHabitModalOpen(true)}
                className="text-sm font-medium"
                data-testid="button-new-habit"
              >
                <Plus className="h-4 w-4 mr-2" />
                New Habit
              </Button>

              {/* User Menu */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="sm" className="relative h-8 w-8 rounded-full" data-testid="button-user-menu">
                    <Avatar className="h-8 w-8">
                      <AvatarImage src={user?.profileImageUrl || undefined} alt={user?.firstName || "User"} />
                      <AvatarFallback>
                        {user?.firstName?.charAt(0)?.toUpperCase() || user?.email?.charAt(0)?.toUpperCase() || "U"}
                      </AvatarFallback>
                    </Avatar>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-56" align="end" forceMount>
                  <DropdownMenuLabel className="font-normal">
                    <div className="flex flex-col space-y-1">
                      <p className="text-sm font-medium leading-none">
                        {user?.firstName && user?.lastName 
                          ? `${user.firstName} ${user.lastName}` 
                          : user?.firstName || "User"}
                      </p>
                      <p className="text-xs leading-none text-muted-foreground">
                        {user?.email}
                      </p>
                      {user?.mfaEnabled && (
                        <div className="flex items-center space-x-1 text-xs text-green-600 dark:text-green-400">
                          <Shield className="h-3 w-3" />
                          <span>MFA Enabled</span>
                        </div>
                      )}
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                    <Link href="/profile" className="flex items-center space-x-2 w-full" data-testid="link-profile">
                      <User className="h-4 w-4" />
                      <span>Profile & Security</span>
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="text-red-600 dark:text-red-400 cursor-pointer"
                    onClick={() => {
                      // Handle logout
                      window.location.href = "/api/auth/logout";
                    }}
                    data-testid="button-logout"
                  >
                    <LogOut className="h-4 w-4 mr-2" />
                    <span>Log out</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Welcome Section */}
        <div className="mb-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-3xl font-bold text-foreground mb-2">Good morning! 👋</h2>
              <p className="text-muted-foreground">Ready to build some amazing habits today?</p>
            </div>
            
            {stats && (
              <div className="mt-4 sm:mt-0 flex items-center space-x-6">
                <div className="text-center">
                  <div className="text-2xl font-bold text-primary" data-testid="text-completed-today">
                    {stats.completedToday}
                  </div>
                  <div className="text-xs text-muted-foreground">completed today</div>
                </div>
                <div className="text-center">
                  <div className="text-2xl font-bold text-accent" data-testid="text-active-habits">
                    {stats.activeHabits}
                  </div>
                  <div className="text-xs text-muted-foreground">active habits</div>
                </div>
                <div className="text-center">
                  <div className="text-2xl font-bold text-green-600" data-testid="text-weekly-progress">
                    {stats.weeklyProgress}%
                  </div>
                  <div className="text-xs text-muted-foreground">week progress</div>
                </div>
              </div>
            )}
          </div>

          {/* Motivational Message */}
          {motivationalMessage && (
            <div className="mt-6 bg-gradient-to-r from-primary/10 to-accent/10 border border-primary/20 rounded-lg p-4">
              <div className="flex items-center space-x-3">
                <div className="w-8 h-8 bg-accent rounded-full flex items-center justify-center">
                  <Award className="h-4 w-4 text-accent-foreground" />
                </div>
                <div>
                  <p className="font-medium text-foreground" data-testid="text-motivational-title">
                    {motivationalMessage.title}
                  </p>
                  <p className="text-sm text-muted-foreground" data-testid="text-motivational-description">
                    {motivationalMessage.description}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Habits Overview */}
          <div className="lg:col-span-2">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-xl font-semibold text-foreground">Today's Habits</h3>
            </div>

            {habits.length === 0 ? (
              <Card>
                <CardContent className="pt-6">
                  <div className="text-center py-12">
                    <TrendingUp className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                    <h3 className="text-lg font-medium text-foreground mb-2">No habits yet</h3>
                    <p className="text-muted-foreground mb-6">
                      Create your first habit to start building positive routines
                    </p>
                    <Button 
                      onClick={() => setIsNewHabitModalOpen(true)}
                      data-testid="button-create-first-habit"
                    >
                      <Plus className="h-4 w-4 mr-2" />
                      Create Your First Habit
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-4" data-testid="habits-list">
                {habits.map((habit) => (
                  <HabitCard key={habit.id} habit={habit} />
                ))}
              </div>
            )}

            {/* Weekly Progress Overview */}
            {habits.length > 0 && stats && (
              <Card className="mt-8">
                <CardHeader>
                  <CardTitle>This Week's Progress</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                    <div className="text-center">
                      <div className="text-3xl font-bold text-green-600 mb-2">
                        {stats.weeklyProgress}%
                      </div>
                      <p className="text-sm font-medium text-foreground">Overall Completion</p>
                      <p className="text-xs text-muted-foreground">
                        {stats.completedToday} of {stats.activeHabits} habits
                      </p>
                    </div>
                    
                    <div className="text-center">
                      <div className="text-3xl font-bold text-primary mb-2">
                        {stats.activeHabits}
                      </div>
                      <p className="text-sm font-medium text-foreground">Active Habits</p>
                      <p className="text-xs text-muted-foreground">Currently tracking</p>
                    </div>
                    
                    <div className="text-center">
                      <div className="text-3xl font-bold text-accent mb-2">
                        {stats.longestStreak}
                      </div>
                      <p className="text-sm font-medium text-foreground">Best Streak</p>
                      <p className="text-xs text-muted-foreground">Days in a row</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            {/* Calendar Widget */}
            <CalendarView />

            {/* Quick Stats */}
            {stats && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center space-x-2">
                    <Calendar className="h-5 w-5" />
                    <span>Quick Stats</span>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div className="flex justify-between items-center">
                      <span className="text-sm text-muted-foreground">Total habits created</span>
                      <span className="font-semibold text-foreground" data-testid="text-total-habits">
                        {stats.activeHabits}
                      </span>
                    </div>
                    
                    <div className="flex justify-between items-center">
                      <span className="text-sm text-muted-foreground">Longest streak</span>
                      <span className="font-semibold text-foreground" data-testid="text-longest-streak">
                        {stats.longestStreak} days
                      </span>
                    </div>
                    
                    <div className="flex justify-between items-center">
                      <span className="text-sm text-muted-foreground">Total completions</span>
                      <span className="font-semibold text-foreground" data-testid="text-total-completions">
                        {stats.totalCompletions}
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </div>

      {/* Floating Action Button */}
      <Button
        onClick={() => setIsNewHabitModalOpen(true)}
        className="fixed bottom-6 right-6 w-14 h-14 rounded-full shadow-lg hover:shadow-xl z-40"
        size="icon"
        data-testid="button-floating-new-habit"
      >
        <Plus className="h-6 w-6" />
      </Button>

      {/* New Habit Modal */}
      <NewHabitModal 
        open={isNewHabitModalOpen} 
        onOpenChange={setIsNewHabitModalOpen} 
      />
    </div>
  );
}
