import { useState, useEffect } from "react";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Mail, Phone, Clock, RefreshCw, CheckCircle, AlertCircle } from "lucide-react";

interface CodeVerificationProps {
  type: "email" | "sms";
  purpose: "mfa_setup" | "login_verification" | "profile_update";
  onVerificationSuccess?: () => void;
  onCancel?: () => void;
  title?: string;
  description?: string;
}

export default function CodeVerification({
  type,
  purpose,
  onVerificationSuccess,
  onCancel,
  title,
  description
}: CodeVerificationProps) {
  const { toast } = useToast();
  const [code, setCode] = useState("");
  const [timeLeft, setTimeLeft] = useState(0);
  const [isResendAllowed, setIsResendAllowed] = useState(false);
  const [remainingAttempts, setRemainingAttempts] = useState(5);

  // Send code mutation
  const sendCodeMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest("POST", "/api/mfa/send-code", { type, purpose });
      return response.json();
    },
    onSuccess: (data) => {
      if (data.success) {
        toast({
          title: "Code sent",
          description: data.message,
        });
        setTimeLeft(600); // 10 minutes
        setIsResendAllowed(false);
        setCode("");
      } else {
        toast({
          title: "Failed to send",
          description: data.message,
          variant: "destructive",
        });
      }
    },
    onError: (error: any) => {
      toast({
        title: "Send failed",
        description: error.message || "Failed to send verification code",
        variant: "destructive",
      });
    },
  });

  // Verify code mutation
  const verifyCodeMutation = useMutation({
    mutationFn: async (verificationCode: string) => {
      const response = await apiRequest("POST", "/api/mfa/verify-code", { code: verificationCode, type, purpose });
      return response.json();
    },
    onSuccess: (data) => {
      if (data.valid) {
        toast({
          title: "Code verified",
          description: "Verification successful!",
        });
        onVerificationSuccess?.();
      } else {
        toast({
          title: "Invalid code",
          description: data.message,
          variant: "destructive",
        });
        setCode("");
      }
    },
    onError: (error: any) => {
      toast({
        title: "Verification failed",
        description: error.message || "Failed to verify code",
        variant: "destructive",
      });
      setCode("");
    },
  });

  // Check remaining attempts
  const checkRemainingAttempts = async () => {
    try {
      const response = await apiRequest("GET", `/api/mfa/remaining-attempts/${type}/${purpose}`);
      const data = await response.json();
      setRemainingAttempts(data.remainingAttempts);
    } catch (error) {
      console.error("Failed to check remaining attempts:", error);
    }
  };

  // Timer effect
  useEffect(() => {
    let interval: NodeJS.Timeout;
    
    if (timeLeft > 0) {
      interval = setInterval(() => {
        setTimeLeft((prev) => {
          if (prev <= 1) {
            setIsResendAllowed(true);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }

    return () => {
      if (interval) clearInterval(interval);
    };
  }, [timeLeft]);

  // Initial setup
  useEffect(() => {
    checkRemainingAttempts();
    // Auto-send initial code
    if (!sendCodeMutation.isSuccess) {
      sendCodeMutation.mutate();
    }
  }, []);

  const handleVerifyCode = () => {
    if (code.length === 6) {
      verifyCodeMutation.mutate(code);
    }
  };

  const handleResendCode = () => {
    if (isResendAllowed && remainingAttempts > 0) {
      sendCodeMutation.mutate();
      checkRemainingAttempts();
    }
  };

  const formatTime = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
  };

  const getIcon = () => {
    switch (type) {
      case "email":
        return <Mail className="h-5 w-5" />;
      case "sms":
        return <Phone className="h-5 w-5" />;
      default:
        return <CheckCircle className="h-5 w-5" />;
    }
  };

  const getDefaultTitle = () => {
    switch (type) {
      case "email":
        return "Email Verification";
      case "sms":
        return "SMS Verification";
      default:
        return "Code Verification";
    }
  };

  const getDefaultDescription = () => {
    const actionMap = {
      mfa_setup: "setting up MFA",
      login_verification: "logging in",
      profile_update: "updating your profile"
    };

    return `We've sent a 6-digit verification code to your ${type === "email" ? "email address" : "phone number"} for ${actionMap[purpose]}.`;
  };

  return (
    <Card className="w-full max-w-md mx-auto">
      <CardHeader className="text-center">
        <CardTitle className="flex items-center justify-center space-x-2">
          {getIcon()}
          <span>{title || getDefaultTitle()}</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="text-sm text-muted-foreground text-center">
          {description || getDefaultDescription()}
        </div>

        {/* Code Input */}
        <div className="space-y-2">
          <Label htmlFor="verification-code">Verification Code</Label>
          <Input
            id="verification-code"
            type="text"
            value={code}
            onChange={(e) => {
              const value = e.target.value.replace(/\D/g, "").slice(0, 6);
              setCode(value);
              if (value.length === 6) {
                // Auto-verify when 6 digits are entered
                setTimeout(() => handleVerifyCode(), 100);
              }
            }}
            placeholder="000000"
            maxLength={6}
            className="text-center text-2xl tracking-widest"
            data-testid="input-verification-code"
          />
          <div className="text-xs text-muted-foreground text-center">
            Enter the 6-digit code sent to your {type === "email" ? "email" : "phone"}
          </div>
        </div>

        {/* Timer and Resend */}
        <div className="flex items-center justify-between text-sm">
          <div className="flex items-center space-x-1 text-muted-foreground">
            <Clock className="h-4 w-4" />
            <span>
              {timeLeft > 0 ? `Expires in ${formatTime(timeLeft)}` : "Code expired"}
            </span>
          </div>
          
          <Button
            variant="ghost"
            size="sm"
            onClick={handleResendCode}
            disabled={!isResendAllowed || remainingAttempts <= 0 || sendCodeMutation.isPending}
            className="p-0 h-auto"
            data-testid="button-resend-code"
          >
            <RefreshCw className={`h-4 w-4 mr-1 ${sendCodeMutation.isPending ? "animate-spin" : ""}`} />
            {sendCodeMutation.isPending ? "Sending..." : "Resend"}
          </Button>
        </div>

        {/* Remaining Attempts Warning */}
        {remainingAttempts <= 2 && remainingAttempts > 0 && (
          <Alert>
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              {remainingAttempts} attempt{remainingAttempts === 1 ? "" : "s"} remaining this hour
            </AlertDescription>
          </Alert>
        )}

        {/* No Attempts Left */}
        {remainingAttempts <= 0 && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              Too many attempts. Please try again in an hour.
            </AlertDescription>
          </Alert>
        )}

        {/* Action Buttons */}
        <div className="flex space-x-2">
          <Button
            onClick={handleVerifyCode}
            disabled={code.length !== 6 || verifyCodeMutation.isPending || remainingAttempts <= 0}
            className="flex-1"
            data-testid="button-verify-code"
          >
            {verifyCodeMutation.isPending ? "Verifying..." : "Verify Code"}
          </Button>
          
          {onCancel && (
            <Button
              variant="outline"
              onClick={onCancel}
              data-testid="button-cancel-verification"
            >
              Cancel
            </Button>
          )}
        </div>

        {/* Help Text */}
        <div className="text-xs text-muted-foreground text-center space-y-1">
          <p>Didn't receive the code? Check your spam folder.</p>
          <p>
            Having trouble? Contact support for assistance.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}