import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Flame, MoreHorizontal, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import ProgressRing from "@/components/progress-ring";
import type { HabitWithStats } from "@shared/schema";

interface HabitCardProps {
  habit: HabitWithStats;
}

export default function HabitCard({ habit }: HabitCardProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const toggleMutation = useMutation({
    mutationFn: async () => {
      return apiRequest("POST", `/api/habits/${habit.id}/toggle`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/habits"] });
      queryClient.invalidateQueries({ queryKey: ["/api/stats"] });
      queryClient.invalidateQueries({ queryKey: ["/api/calendar"] });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update habit completion",
        variant: "destructive",
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      return apiRequest("DELETE", `/api/habits/${habit.id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/habits"] });
      queryClient.invalidateQueries({ queryKey: ["/api/stats"] });
      toast({
        title: "Success",
        description: "Habit deleted successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to delete habit",
        variant: "destructive",
      });
    },
  });

  const handleToggle = () => {
    toggleMutation.mutate();
  };

  const handleDelete = () => {
    if (window.confirm("Are you sure you want to delete this habit? This action cannot be undone.")) {
      deleteMutation.mutate();
    }
  };

  return (
    <Card className="transition-all duration-200 hover:shadow-md hover:scale-[1.02]">
      <CardContent className="p-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <Button
              variant="ghost"
              size="sm"
              onClick={handleToggle}
              disabled={toggleMutation.isPending}
              className={`w-6 h-6 rounded-full p-0 ${
                habit.completedToday
                  ? "bg-green-500 hover:bg-green-600 text-white"
                  : "border-2 border-muted hover:border-primary"
              }`}
              data-testid={`button-toggle-${habit.id}`}
            >
              <Check className={`h-3 w-3 ${habit.completedToday ? "" : "text-transparent"}`} />
            </Button>
            
            <div>
              <h4 
                className={`font-medium text-foreground ${
                  habit.completedToday ? "line-through text-muted-foreground" : ""
                }`}
                data-testid={`text-habit-name-${habit.id}`}
              >
                {habit.name}
              </h4>
              {habit.description && (
                <p className="text-sm text-muted-foreground" data-testid={`text-habit-description-${habit.id}`}>
                  {habit.description}
                </p>
              )}
              <p className="text-xs text-muted-foreground mt-1">
                {habit.frequency === "custom" && habit.frequencyDays
                  ? habit.frequencyDays.map(day => day.charAt(0).toUpperCase() + day.slice(1)).join(", ")
                  : habit.frequency.charAt(0).toUpperCase() + habit.frequency.slice(1)}
              </p>
            </div>
          </div>
          
          <div className="flex items-center space-x-4">
            <div className="flex items-center space-x-2">
              <Flame className={`h-4 w-4 ${habit.currentStreak > 0 ? "text-accent" : "text-muted-foreground"}`} />
              <span 
                className={`font-semibold ${habit.currentStreak > 0 ? "text-accent" : "text-muted-foreground"}`}
                data-testid={`text-streak-${habit.id}`}
              >
                {habit.currentStreak}
              </span>
              <span className="text-xs text-muted-foreground">days</span>
            </div>
            
            <ProgressRing 
              progress={habit.weeklyProgress} 
              size={48}
              strokeWidth={2}
              className="text-xs"
            />

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" className="h-8 w-8 p-0" data-testid={`button-menu-${habit.id}`}>
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem 
                  onClick={handleDelete}
                  className="text-destructive focus:text-destructive"
                  data-testid={`button-delete-${habit.id}`}
                >
                  <Trash2 className="h-4 w-4 mr-2" />
                  Delete habit
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
