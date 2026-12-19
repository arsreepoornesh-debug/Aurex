import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { getServiceMaxCapacity } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const dateParam = searchParams.get('date');
    const fromParam = searchParams.get('from');
    const toParam = searchParams.get('to');
    const specialistId = searchParams.get('specialistId');
    const serviceType = searchParams.get('serviceType');

    let startOfRange: Date;
    let endOfRange: Date;

    if (fromParam && toParam) {
      const f = new Date(fromParam);
      const t = new Date(toParam);
      startOfRange = new Date(f.getFullYear(), f.getMonth(), f.getDate(), 0, 0, 0, 0);
      endOfRange = new Date(t.getFullYear(), t.getMonth(), t.getDate(), 23, 59, 59, 999);
    } else {
      const targetDate = dateParam ? new Date(dateParam) : new Date();
      startOfRange = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate(), 0, 0, 0, 0);
      endOfRange = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate(), 23, 59, 59, 999);
    }

    const where: any = {
      date: {
        gte: startOfRange,
        lte: endOfRange,
      },
    };

    if (specialistId && specialistId !== 'ALL') {
      where.specialistId = specialistId;
    }
    if (serviceType && serviceType !== 'ALL') {
      where.serviceType = serviceType;
    }

    const sessions = await prisma.session.findMany({
      where,
      include: {
        specialist: true,
        bookings: {
          where: {
            status: { in: ['CONFIRMED', 'WAITLISTED'] },
          },
          include: {
            client: {
              include: {
                packages: {
                  orderBy: { createdAt: 'desc' },
                  take: 1,
                },
              },
            },
            clientPackage: true,
            attendances: {
              take: 1,
              orderBy: { markedAt: 'desc' },
            },
          },
          orderBy: { bookedAt: 'asc' },
        },
        attendances: {
          include: {
            client: true,
          },
        },
      },
      orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
    });

    const formatted = sessions.map((s) => {
      const confirmedBookings = s.bookings.filter((b) => b.status === 'CONFIRMED');
      const waitlistBookings = s.bookings.filter((b) => b.status === 'WAITLISTED');
      return {
        ...s,
        currentCapacity: confirmedBookings.length,
        confirmedBookings,
        waitlistBookings,
        bookings: confirmedBookings,
      };
    });

    return NextResponse.json(formatted);
  } catch (err: any) {
    console.error('Error fetching sessions:', err);
    return NextResponse.json({ error: 'Failed to fetch sessions' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const { title, date, startTime, endTime, serviceType, specialistId, notes, maxCapacity } = body;

    if (!startTime || !endTime || !serviceType || !specialistId) {
      return NextResponse.json(
        { error: 'Start time, End time, Service type, and Specialist are required' },
        { status: 400 }
      );
    }

    if (serviceType === 'ANNUAL_MEMBERSHIP') {
      return NextResponse.json(
        { error: 'Annual Membership is a membership category, not a training slot.' },
        { status: 400 }
      );
    }

    const maxCap = Number(maxCapacity) > 0 ? Number(maxCapacity) : getServiceMaxCapacity(serviceType);
    const sessionDate = date ? new Date(date) : new Date();

    const newSession = await prisma.session.create({
      data: {
        title: title || `${serviceType.replace(/_/g, ' ')} Session (${startTime}-${endTime})`,
        date: sessionDate,
        startTime,
        endTime,
        serviceType,
        specialistId,
        maxCapacity: maxCap,
        currentCapacity: 0,
        status: 'CONFIRMED',
        notes: notes || null,
      },
      include: {
        specialist: true,
      },
    });

    return NextResponse.json(newSession, { status: 201 });
  } catch (err: any) {
    console.error('Error creating session:', err);
    return NextResponse.json({ error: 'Failed to create session' }, { status: 500 });
  }
}
