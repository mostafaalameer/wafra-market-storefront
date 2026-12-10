import { NextResponse } from 'next/server';
import { getAdminSessionFromCookies } from '@/lib/server/adminAuth';

export const dynamic = 'force-dynamic';

export async function GET() {
  const session = getAdminSessionFromCookies();
  if (!session) {
    return NextResponse.json(
      { success: false, message: 'غير مصرح' },
      { status: 401 }
    );
  }
  return NextResponse.json({
    success: true,
    data: {
      id: session.userId,
      username: session.username,
      name: session.name,
      role: session.role,
    },
  });
}
