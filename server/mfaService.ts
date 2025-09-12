import { randomInt } from "crypto";
import { format, addMinutes } from "date-fns";
import { db } from "./db";
import { verificationCodes, users } from "@shared/schema";
import { eq, and, lt, gte } from "drizzle-orm";
import sgMail from "@sendgrid/mail";
import { Client as PlivoClient } from "plivo";

export interface MFAService {
  generateCode(): string;
  sendEmailCode(userId: string, email: string, purpose: "mfa_setup" | "login_verification" | "profile_update"): Promise<{ success: boolean; message: string; codeId?: string }>;
  sendSMSCode(userId: string, phoneNumber: string, purpose: "mfa_setup" | "login_verification" | "profile_update"): Promise<{ success: boolean; message: string; codeId?: string }>;
  verifyCode(userId: string, code: string, type: "email" | "sms", purpose: "mfa_setup" | "login_verification" | "profile_update"): Promise<{ success: boolean; message: string; valid: boolean }>;
  cleanupExpiredCodes(): Promise<number>;
  getRemainingAttempts(userId: string, type: "email" | "sms", purpose: "mfa_setup" | "login_verification" | "profile_update"): Promise<number>;
}

class MFAServiceImpl implements MFAService {
  private plivoClient: PlivoClient | null = null;
  private maxAttempts = 3;
  private codeValidityMinutes = 10;

  constructor() {
    // Initialize SendGrid
    if (process.env.SENDGRID_API_KEY) {
      sgMail.setApiKey(process.env.SENDGRID_API_KEY);
    }

    // Initialize Plivo
    if (process.env.PLIVO_AUTH_ID && process.env.PLIVO_AUTH_TOKEN) {
      this.plivoClient = new PlivoClient(
        process.env.PLIVO_AUTH_ID,
        process.env.PLIVO_AUTH_TOKEN
      );
    }
  }

  generateCode(): string {
    // Generate a secure 6-digit code
    return randomInt(100000, 999999).toString();
  }

  async sendEmailCode(
    userId: string, 
    email: string, 
    purpose: "mfa_setup" | "login_verification" | "profile_update"
  ): Promise<{ success: boolean; message: string; codeId?: string }> {
    try {
      if (!process.env.SENDGRID_API_KEY) {
        return { success: false, message: "Email service not configured" };
      }

      // Check rate limiting
      const remainingAttempts = await this.getRemainingAttempts(userId, "email", purpose);
      if (remainingAttempts <= 0) {
        return { success: false, message: "Too many attempts. Please try again later." };
      }

      // Generate and store code
      const code = this.generateCode();
      const expiresAt = addMinutes(new Date(), this.codeValidityMinutes);

      const [storedCode] = await db
        .insert(verificationCodes)
        .values({
          userId,
          code,
          type: "email",
          purpose,
          expiresAt,
        })
        .returning();

      // Prepare email content based on purpose
      let subject: string;
      let htmlContent: string;

      switch (purpose) {
        case "mfa_setup":
          subject = "Setup Your Multi-Factor Authentication";
          htmlContent = `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
              <h2 style="color: #333;">Setup Your MFA</h2>
              <p>Your verification code for setting up Multi-Factor Authentication is:</p>
              <div style="background: #f8f9fa; padding: 20px; text-align: center; margin: 20px 0; border-radius: 8px;">
                <h1 style="color: #007bff; margin: 0; font-size: 32px; letter-spacing: 8px;">${code}</h1>
              </div>
              <p>This code will expire in ${this.codeValidityMinutes} minutes.</p>
              <p style="color: #666; font-size: 14px;">If you didn't request this code, please ignore this email.</p>
            </div>
          `;
          break;
        case "login_verification":
          subject = "Your Login Verification Code";
          htmlContent = `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
              <h2 style="color: #333;">Login Verification Required</h2>
              <p>Your verification code for login is:</p>
              <div style="background: #f8f9fa; padding: 20px; text-align: center; margin: 20px 0; border-radius: 8px;">
                <h1 style="color: #28a745; margin: 0; font-size: 32px; letter-spacing: 8px;">${code}</h1>
              </div>
              <p>This code will expire in ${this.codeValidityMinutes} minutes.</p>
              <p style="color: #666; font-size: 14px;">If this wasn't you, please contact support immediately.</p>
            </div>
          `;
          break;
        case "profile_update":
          subject = "Verify Your Profile Changes";
          htmlContent = `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
              <h2 style="color: #333;">Verify Profile Changes</h2>
              <p>Your verification code for updating your profile is:</p>
              <div style="background: #f8f9fa; padding: 20px; text-align: center; margin: 20px 0; border-radius: 8px;">
                <h1 style="color: #ffc107; margin: 0; font-size: 32px; letter-spacing: 8px;">${code}</h1>
              </div>
              <p>This code will expire in ${this.codeValidityMinutes} minutes.</p>
              <p style="color: #666; font-size: 14px;">If you didn't make these changes, please secure your account.</p>
            </div>
          `;
          break;
      }

      // Send email
      await sgMail.send({
        to: email,
        from: process.env.SENDGRID_FROM_EMAIL || "noreply@habitflow.app",
        subject,
        html: htmlContent,
      });

      return { 
        success: true, 
        message: "Verification code sent to your email", 
        codeId: storedCode.id 
      };

    } catch (error) {
      console.error("Error sending email code:", error);
      return { success: false, message: "Failed to send verification code" };
    }
  }

  async sendSMSCode(
    userId: string, 
    phoneNumber: string, 
    purpose: "mfa_setup" | "login_verification" | "profile_update"
  ): Promise<{ success: boolean; message: string; codeId?: string }> {
    try {
      if (!this.plivoClient) {
        return { success: false, message: "SMS service not configured" };
      }

      // Check rate limiting
      const remainingAttempts = await this.getRemainingAttempts(userId, "sms", purpose);
      if (remainingAttempts <= 0) {
        return { success: false, message: "Too many attempts. Please try again later." };
      }

      // Generate and store code
      const code = this.generateCode();
      const expiresAt = addMinutes(new Date(), this.codeValidityMinutes);

      const [storedCode] = await db
        .insert(verificationCodes)
        .values({
          userId,
          code,
          type: "sms",
          purpose,
          expiresAt,
        })
        .returning();

      // Prepare SMS content based on purpose
      let message: string;

      switch (purpose) {
        case "mfa_setup":
          message = `HabitFlow: Your MFA setup code is ${code}. Valid for ${this.codeValidityMinutes} minutes.`;
          break;
        case "login_verification":
          message = `HabitFlow: Your login verification code is ${code}. Valid for ${this.codeValidityMinutes} minutes.`;
          break;
        case "profile_update":
          message = `HabitFlow: Your profile update verification code is ${code}. Valid for ${this.codeValidityMinutes} minutes.`;
          break;
      }

      // Send SMS using Plivo
      await this.plivoClient.messages.create({
        src: process.env.PLIVO_SENDER_NUMBER || "HabitFlow",
        dst: phoneNumber,
        text: message,
      });

      return { 
        success: true, 
        message: "Verification code sent to your phone", 
        codeId: storedCode.id 
      };

    } catch (error) {
      console.error("Error sending SMS code:", error);
      return { success: false, message: "Failed to send SMS verification code" };
    }
  }

  async verifyCode(
    userId: string, 
    code: string, 
    type: "email" | "sms", 
    purpose: "mfa_setup" | "login_verification" | "profile_update"
  ): Promise<{ success: boolean; message: string; valid: boolean }> {
    try {
      // Find the most recent unused code for this user, type, and purpose
      const [storedCode] = await db
        .select()
        .from(verificationCodes)
        .where(
          and(
            eq(verificationCodes.userId, userId),
            eq(verificationCodes.type, type),
            eq(verificationCodes.purpose, purpose),
            eq(verificationCodes.used, false),
            gte(verificationCodes.expiresAt, new Date())
          )
        )
        .orderBy(verificationCodes.createdAt)
        .limit(1);

      if (!storedCode) {
        return { 
          success: false, 
          message: "No valid verification code found. Please request a new one.", 
          valid: false 
        };
      }

      // Check if too many attempts
      if (storedCode.attempts >= this.maxAttempts) {
        return { 
          success: false, 
          message: "Too many verification attempts. Please request a new code.", 
          valid: false 
        };
      }

      // Increment attempts
      await db
        .update(verificationCodes)
        .set({ attempts: storedCode.attempts + 1 })
        .where(eq(verificationCodes.id, storedCode.id));

      // Check if code matches
      if (storedCode.code !== code) {
        const remainingAttempts = this.maxAttempts - (storedCode.attempts + 1);
        return { 
          success: false, 
          message: `Invalid code. ${remainingAttempts} attempts remaining.`, 
          valid: false 
        };
      }

      // Mark code as used
      await db
        .update(verificationCodes)
        .set({ used: true })
        .where(eq(verificationCodes.id, storedCode.id));

      return { 
        success: true, 
        message: "Code verified successfully", 
        valid: true 
      };

    } catch (error) {
      console.error("Error verifying code:", error);
      return { 
        success: false, 
        message: "Failed to verify code", 
        valid: false 
      };
    }
  }

  async cleanupExpiredCodes(): Promise<number> {
    try {
      const result = await db
        .delete(verificationCodes)
        .where(lt(verificationCodes.expiresAt, new Date()));

      return result.rowCount || 0;
    } catch (error) {
      console.error("Error cleaning up expired codes:", error);
      return 0;
    }
  }

  async getRemainingAttempts(
    userId: string, 
    type: "email" | "sms", 
    purpose: "mfa_setup" | "login_verification" | "profile_update"
  ): Promise<number> {
    try {
      // Count recent codes sent in the last hour
      const oneHourAgo = addMinutes(new Date(), -60);
      
      const recentCodes = await db
        .select()
        .from(verificationCodes)
        .where(
          and(
            eq(verificationCodes.userId, userId),
            eq(verificationCodes.type, type),
            eq(verificationCodes.purpose, purpose),
            gte(verificationCodes.createdAt, oneHourAgo)
          )
        );

      // Allow max 5 codes per hour
      const maxCodesPerHour = 5;
      return Math.max(0, maxCodesPerHour - recentCodes.length);
    } catch (error) {
      console.error("Error checking rate limits:", error);
      return 0;
    }
  }
}

export const mfaService = new MFAServiceImpl();