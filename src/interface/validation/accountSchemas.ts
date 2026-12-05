/**
 * LAYER    interface/validation
 * ROLE     Strict HTTP request schemas for account operations in account.yaml.
 */
import { z } from 'zod';
import { WATER_SPORTS } from '../../domain/constants/waterSports';

const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
const locale = z.enum(['fr', 'en']);
const displayName = z.string().min(1).max(50);
const newPassword = z.string().min(10).max(128);
const token = z.string().length(43).regex(/^[A-Za-z0-9_-]+$/);

export const registerBodySchema = z.strictObject({ email, password: newPassword, displayName, locale, ageConfirmed: z.literal(true) });
export const emailRequestBodySchema = z.strictObject({ email, locale });
export const tokenBodySchema = z.strictObject({ token });
export const confirmPasswordResetBodySchema = z.strictObject({ token, newPassword });
export const updateProfileBodySchema = z.strictObject({
  displayName: displayName.optional(),
  preferredSport: z.enum(WATER_SPORTS).nullable().optional(),
  homeRegion: z.string().max(100).nullable().optional(),
}).refine((body) => Object.values(body).some((value) => value !== undefined), 'At least one profile field is required');
export const accountDeletionBodySchema = z.strictObject({ password: z.string().min(1).max(128) });
export const changePasswordBodySchema = z.strictObject({ currentPassword: z.string().min(1).max(128), newPassword });

export type RegisterBody = z.infer<typeof registerBodySchema>;
export type EmailRequestBody = z.infer<typeof emailRequestBodySchema>;
export type TokenBody = z.infer<typeof tokenBodySchema>;
export type ConfirmPasswordResetBody = z.infer<typeof confirmPasswordResetBodySchema>;
export type UpdateProfileBody = z.infer<typeof updateProfileBodySchema>;
export type ChangePasswordBody = z.infer<typeof changePasswordBodySchema>;
export type AccountDeletionBody = z.infer<typeof accountDeletionBodySchema>;
