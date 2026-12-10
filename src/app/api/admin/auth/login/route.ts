import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/server/prisma';
import {
  createAdminSessionToken,
  setAdminSessionCookie,
} from '@/lib/server/adminAuth';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const username = String(body?.username || '').trim();
    const password = String(body?.password || '');

    if (!username || !password) {
      return NextResponse.json(
        { success: false, message: 'يرجى إدخال اسم المستخدم وكلمة المرور' },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({ where: { username } });
    if (!user || user.role !== 'ADMIN') {
      return NextResponse.json(
        { success: false, message: 'بيانات الدخول غير صحيحة أو الحساب ليس له صلاحية مدير' },
        { status: 401 }
      );
    }

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      return NextResponse.json(
        { success: false, message: 'كلمة المرور غير صحيحة' },
        { status: 401 }
      );
    }

    const token = createAdminSessionToken({
      id: user.id,
      username: user.username,
      name: user.name,
    });
    setAdminSessionCookie(token);

    return NextResponse.json({
      success: true,
      data: {
        id: user.id,
        username: user.username,
        name: user.name,
        role: user.role,
      },
    });
  } catch {
    return NextResponse.json(
      { success: false, message: 'تعذر تسجيل الدخول حالياً' },
      { status: 500 }
    );
  }
}
