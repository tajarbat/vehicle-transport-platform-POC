export const dynamic = 'force-dynamic';

/** Container health probe for the frontend. */
export function GET() {
  return Response.json({ status: 'ok', service: 'web', timestamp: new Date().toISOString() });
}
