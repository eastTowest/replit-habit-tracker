import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { format, startOfMonth, endOfMonth, eachDayOfInterval, getDay, isSameMonth, isSameDay } from "date-fns";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface CalendarData {
  date: string;
  completionCount: number;
  totalHabits: number;
}

export default function CalendarView() {
  const [currentDate, setCurrentDate] = useState(new Date());

  const { data: calendarData = [] } = useQuery<CalendarData[]>({
    queryKey: ["/api/calendar", currentDate.getFullYear(), currentDate.getMonth() + 1],
  });

  const monthStart = startOfMonth(currentDate);
  const monthEnd = endOfMonth(currentDate);
  const daysInMonth = eachDayOfInterval({ start: monthStart, end: monthEnd });
  
  // Calculate the starting day of the week (0 = Sunday)
  const startingDayOfWeek = getDay(monthStart);
  
  // Create array of empty cells for the days before the month starts
  const emptyCells = Array.from({ length: startingDayOfWeek }, (_, i) => i);

  const goToPreviousMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1));
  };

  const goToNextMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1));
  };

  const getCompletionStatus = (date: Date) => {
    const dateStr = format(date, 'yyyy-MM-dd');
    const dayData = calendarData.find(d => d.date === dateStr);
    
    if (!dayData || dayData.totalHabits === 0) {
      return 'empty';
    }
    
    const percentage = (dayData.completionCount / dayData.totalHabits) * 100;
    
    if (percentage === 100) return 'complete';
    if (percentage >= 50) return 'partial';
    if (percentage > 0) return 'minimal';
    return 'missed';
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'complete': return 'bg-green-500 text-white';
      case 'partial': return 'bg-accent text-white';
      case 'minimal': return 'bg-yellow-400 text-white';
      case 'missed': return 'bg-muted/50 text-muted-foreground';
      default: return 'bg-muted/30';
    }
  };

  return (
    <Card>
      <CardHeader className="pb-4">
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg">Calendar View</CardTitle>
          <div className="flex items-center space-x-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={goToPreviousMonth}
              data-testid="button-previous-month"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="text-sm font-medium min-w-[120px] text-center" data-testid="text-current-month">
              {format(currentDate, 'MMMM yyyy')}
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={goToNextMonth}
              data-testid="button-next-month"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {/* Days of week header */}
        <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground mb-2">
          {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((day) => (
            <div key={day} className="p-2">{day}</div>
          ))}
        </div>
        
        {/* Calendar grid */}
        <div className="grid grid-cols-7 gap-1">
          {/* Empty cells for days before month starts */}
          {emptyCells.map((_, index) => (
            <div key={`empty-${index}`} className="h-8 w-8" />
          ))}
          
          {/* Days of the month */}
          {daysInMonth.map((date) => {
            const status = getCompletionStatus(date);
            const isToday = isSameDay(date, new Date());
            
            return (
              <div
                key={date.toISOString()}
                className={`h-8 w-8 rounded flex items-center justify-center text-xs cursor-pointer transition-transform hover:scale-110 ${
                  getStatusColor(status)
                } ${isToday ? 'ring-2 ring-primary ring-offset-1' : ''}`}
                title={`${format(date, 'MMM d, yyyy')} - ${status}`}
                data-testid={`calendar-day-${format(date, 'yyyy-MM-dd')}`}
              >
                {format(date, 'd')}
              </div>
            );
          })}
        </div>

        {/* Legend */}
        <div className="mt-4 flex items-center justify-between text-xs">
          <div className="flex items-center space-x-2">
            <div className="w-3 h-3 bg-green-500 rounded"></div>
            <span className="text-muted-foreground">Complete</span>
          </div>
          <div className="flex items-center space-x-2">
            <div className="w-3 h-3 bg-accent rounded"></div>
            <span className="text-muted-foreground">Partial</span>
          </div>
          <div className="flex items-center space-x-2">
            <div className="w-3 h-3 bg-muted rounded"></div>
            <span className="text-muted-foreground">Missed</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
