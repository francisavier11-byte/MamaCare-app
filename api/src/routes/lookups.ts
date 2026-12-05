import { Hono } from 'hono';
import type { AppHonoEnv } from '../types.js';

export const lookupsRoutes = new Hono<AppHonoEnv>();

lookupsRoutes.get('/', async (c) => {
  const districtsRes = await c.env.DB.prepare(
    `SELECT code, name, areas_json FROM districts ORDER BY name ASC`
  ).all<{ code: string; name: string; areas_json: string }>();

  const categoriesRes = await c.env.DB.prepare(
    `SELECT code, name, description, scope_of_practice, requires_cpr, requires_license, sort_order
     FROM service_categories ORDER BY sort_order ASC`
  ).all<{
    code: string;
    name: string;
    description: string;
    scope_of_practice: string;
    requires_cpr: number;
    requires_license: number;
    sort_order: number;
  }>();

  const badgesRes = await c.env.DB.prepare(
    `SELECT code, name, description FROM badge_types`
  ).all<{ code: string; name: string; description: string }>();

  const settingsRes = await c.env.DB.prepare(
    `SELECT key, value FROM platform_settings`
  ).all<{ key: string; value: string }>();

  const settingsMap: Record<string, string> = {};
  for (const row of settingsRes.results) {
    settingsMap[row.key] = row.value;
  }

  return c.json({
    districts: districtsRes.results.map((d) => ({
      code: d.code,
      name: d.name,
      areas: JSON.parse(d.areas_json) as string[],
    })),
    serviceCategories: categoriesRes.results.map((cat) => ({
      ...cat,
      requires_cpr: Boolean(cat.requires_cpr),
      requires_license: Boolean(cat.requires_license),
    })),
    badgeTypes: badgesRes.results,
    platform: {
      commissionRatePercent: Number(settingsMap.commission_rate_percent || '15'),
      verificationFeeUgx: Number(settingsMap.verification_fee_ugx || '30000'),
      verificationFeeEnabled: settingsMap.verification_fee_enabled === '1',
      whatsappSupportNumber: c.env.WHATSAPP_SUPPORT_NUMBER || '',
    },
  });
});
