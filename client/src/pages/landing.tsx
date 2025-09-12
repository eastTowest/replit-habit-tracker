import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function Landing() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 dark:from-gray-900 dark:to-gray-800 flex items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl font-bold">Habit Tracker</CardTitle>
          <CardDescription>
            Build better habits and track your progress with our simple, effective habit tracking app.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="text-center space-y-4">
            <div className="text-sm text-muted-foreground">
              Sign in to start tracking your habits and building better routines.
            </div>
            <Button 
              asChild
              className="w-full"
              data-testid="button-login"
            >
              <a href="/api/login">
                Sign In
              </a>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}