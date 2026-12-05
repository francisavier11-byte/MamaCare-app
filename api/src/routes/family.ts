import { Hono } from 'hono';
import { z } from 'zod';
import type { AppHonoEnv } from '../types.js';
import { requireRole } from '../lib/security.js';

export const familyRoutes = new Hono<AppHonoEnv>();

familyRoutes.use('*', requireRole('family'));

familyRoutes.get('/profile', async (c) => {
  const user = c.get('user')!;
  const profile = await c.env.DB.prepare(
    `SELECT user_id, district, service_area, private_address, number_of_children,
            youngest_child_age_months, care_needs, preferred_language,
            budget_min_ugx, budget_max_ugx, preferred_schedule, special_requirements, updated_at
     FROM family_profiles WHERE user_id = ?`
  )
    .bind(user.id)
    .first();

  return c.json({ profile });
});

const familyProfileSchema = z.object({
  district: z.enum(['Kampala', 'Wakiso', 'Mukono']),
  serviceArea: z.string().trim().max(120).optional().default(''),
  privateAddress: z.string().trim().min(3, 'Private address helps providers plan travel (hidden until confirmed)').max(250),
  numberOfChildren: z.coerce.number().int().min(1).max(15),
  youngestChildAgeMonths: z.coerce.number().int().min(0).max(216),
  careNeeds: z.string().trim().max(500).optional().default(''),
  preferredLanguage: z.string().trim().min(2).max(60),
  budgetMinUgx: z.coerce.number().int().min(0).max(50000000),
  budgetMaxUgx: z.coerce.number().int().min(0).max(50000000),
  preferredSchedule: z.string().trim().max(200).optional().default(''),
  specialRequirements: z.string().trim().max(500).optional().default(''),
});

familyRoutes.put('/profile', async (c) => {
  const user = c.get('user')!;
  const raw = await c.req.json().catch(() => null);
  const parsed = familyProfileSchema.safeParse(raw);
  if (!parsed.success) {
    return c.json({ error: parsed.error.issues[0]?.message || 'Invalid family profile details' }, 400);
  }

  const d = parsed.data;
  if (d.budgetMaxUgx > 0 && d.budgetMinUgx > d.budgetMaxUgx) {
    return c.json({ error: 'Minimum budget cannot exceed maximum budget.' }, 400);
  }

  const now = new Date().toISOString();
  await c.env.DB.prepare(
    `INSERT INTO family_profiles (
       user_id, district, service_area, private_address, number_of_children,
       youngest_child_age_months, care_needs, preferred_language,
       budget_min_ugx, budget_max_ugx, preferred_schedule, special_requirements, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET
       district = excluded.district,
       service_area = excluded.service_area,
       private_address = excluded.private_address,
       number_of_children = excluded.number_of_children,
       youngest_child_age_months = excluded.youngest_child_age_months,
       care_needs = excluded.care_needs,
       preferred_language = excluded.preferred_language,
       budget_min_ugx = excluded.budget_min_ugx,
       budget_max_ugx = excluded.budget_max_ugx,
       preferred_schedule = excluded.preferred_schedule,
       special_requirements = excluded.special_requirements,
       updated_at = excluded.updated_at`
  )
    .bind(
      user.id,
      d.district,
      d.serviceArea,
      d.privateAddress,
      d.numberOfChildren,
      d.youngestChildAgeMonths,
      d.careNeeds,
      d.preferredLanguage,
      d.budgetMinUgx,
      d.budgetMaxUgx,
      d.preferredSchedule,
      d.specialRequirements,
      now
    )
    .run();

  const updated = await c.env.DB.prepare(`SELECT * FROM family_profiles WHERE user_id = ?`)
    .bind(user.id)
    .first();

  return c.json({ profile: updated, message: 'Family care profile saved.' });
});
