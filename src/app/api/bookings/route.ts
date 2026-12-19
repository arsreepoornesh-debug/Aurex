import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { sendBookingConfirmationEmail } from '@/lib/notifications';
import { formatDate } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const sessionAuth = await getServerSession(authOptions);
    if (!sessionAuth?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const dateStr = searchParams.get('date');
    const specialistId = searchParams.get('specialistId');

    const where: any = {};
    if (specialistId && specialistId !== 'ALL') {
      where.specialistId = specialistId;
    }

    if (dateStr) {
      const targetDate = new Date(dateStr);
      const startOfDay = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate(), 0, 0, 0, 0);
      const endOfDay = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate(), 23, 59, 59, 999);
      where.date = {
        gte: startOfDay,
        lte: endOfDay,
      };
    }

    const sessions = await prisma.session.findMany({
      where,
      include: {
        specialist: true,
        bookings: {
          where: { status: { in: ['CONFIRMED', 'WAITLISTED'] } },
          include: {
            client: true,
            clientPackage: true,
          },
        },
        attendances: {
          include: {
            client: true,
          },
        },
      },
      orderBy: {
        startTime: 'asc',
      },
    });

    return NextResponse.json(sessions);
  } catch (err: any) {
    console.error('Error fetching bookings:', err);
    return NextResponse.json({ error: 'Failed to fetch bookings' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const sessionAuth = await getServerSession(authOptions);
    if (!sessionAuth?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const { sessionId, clientId, clientPackageId, allowWaitlist } = body;

    if (!sessionId || !clientId) {
      return NextResponse.json(
        { error: 'Session ID and Client ID are required' },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const targetSession = await tx.session.findUnique({
        where: { id: sessionId },
        include: {
          specialist: true,
          bookings: {
            where: { status: 'CONFIRMED' },
          },
        },
      });

      if (!targetSession) {
        throw new Error('NOT_FOUND: Session not found');
      }

      // Check existing booking (confirmed or waitlisted)
      const existingBooking = await tx.booking.findFirst({
        where: {
          sessionId,
          clientId,
          status: { in: ['CONFIRMED', 'WAITLISTED'] },
        },
      });

      if (existingBooking) {
        throw new Error(
          existingBooking.status === 'WAITLISTED'
            ? 'ALREADY_BOOKED: Client is already on the waitlist for this slot'
            : 'ALREADY_BOOKED: Client is already booked in this session slot'
        );
      }

      // Resolve and strictly validate client's package (prevent booking if expired or sessions exhausted)
      let selectedPkg = clientPackageId
        ? await tx.clientPackage.findUnique({ where: { id: clientPackageId } })
        : await tx.clientPackage.findFirst({
            where: { clientId },
            orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
          });

      if (!selectedPkg) {
        throw new Error('PACKAGE_INVALID: Client has no active package. Please enroll the client before booking.');
      }

      const now = new Date();
      const expiry = new Date(selectedPkg.expiryDate);
      const isExpired = expiry < now || selectedPkg.status === 'EXPIRED';
      if (isExpired) {
        throw new Error(
          `PACKAGE_EXPIRED: Client package "${selectedPkg.name}" expired on ${formatDate(selectedPkg.expiryDate)}. Please renew before booking.`
        );
      }

      const isAnnualUnlimited =
        selectedPkg.serviceType === 'ANNUAL_MEMBERSHIP' && selectedPkg.totalSessions === 0;
      if (!isAnnualUnlimited && (selectedPkg.sessionsRemaining <= 0 || selectedPkg.status === 'COMPLETED')) {
        throw new Error(
          `SESSIONS_EXHAUSTED: Client has 0 sessions remaining in "${selectedPkg.name}". Please renew package before booking.`
        );
      }

      const currentConfirmedCount = targetSession.bookings.length;
      const isFull = currentConfirmedCount >= targetSession.maxCapacity;

      if (isFull && !allowWaitlist) {
        throw new Error(
          `CAPACITY_FULL: This slot is full (${targetSession.maxCapacity}/${targetSession.maxCapacity}). You can add the client to the waitlist instead.`
        );
      }

      const bookingStatus = isFull && allowWaitlist ? 'WAITLISTED' : 'CONFIRMED';

      // Upsert in case a previously CANCELLED booking exists for unique([sessionId, clientId])
      const priorCancelled = await tx.booking.findUnique({
        where: { sessionId_clientId: { sessionId, clientId } },
      });

      const bookingData = {
        clientPackageId: selectedPkg.id,
        status: bookingStatus,
        bookedAt: new Date(),
        bookedByUserId: (sessionAuth.user as any).id || null,
      };

      const savedBooking = priorCancelled
        ? await tx.booking.update({
            where: { id: priorCancelled.id },
            data: bookingData,
            include: {
              client: true,
              clientPackage: true,
              session: { include: { specialist: true } },
            },
          })
        : await tx.booking.create({
            data: {
              sessionId,
              clientId,
              ...bookingData,
            },
            include: {
              client: true,
              clientPackage: true,
              session: { include: { specialist: true } },
            },
          });

      let newAttendance = null;
      if (bookingStatus === 'CONFIRMED') {
        const existingAtt = await tx.attendance.findFirst({
          where: { sessionId, clientId },
        });
        if (existingAtt) {
          newAttendance = await tx.attendance.update({
            where: { id: existingAtt.id },
            data: { bookingId: savedBooking.id, status: 'PENDING' },
          });
        } else {
          newAttendance = await tx.attendance.create({
            data: {
              bookingId: savedBooking.id,
              sessionId,
              clientId,
              status: 'PENDING',
              markedByUserId: (sessionAuth.user as any).id || null,
            },
          });
        }

        await tx.session.update({
          where: { id: sessionId },
          data: { currentCapacity: currentConfirmedCount + 1 },
        });
      }

      return { booking: savedBooking, attendance: newAttendance, waitlisted: bookingStatus === 'WAITLISTED' };
    });

    if (!result.waitlisted && result.booking.client.email) {
      sendBookingConfirmationEmail({
        toEmail: result.booking.client.email,
        clientName: result.booking.client.name,
        serviceType: result.booking.session.serviceType.replace(/_/g, ' '),
        specialistName: result.booking.session.specialist.name,
        sessionDate: formatDate(result.booking.session.date),
        sessionTime: `${result.booking.session.startTime} - ${result.booking.session.endTime}`,
      }).catch((err) => console.error('Email send failure:', err));
    }

    return NextResponse.json(result, { status: 201 });
  } catch (err: any) {
    console.error('Error creating booking:', err.message);

    if (err.message.startsWith('CAPACITY_FULL')) {
      return NextResponse.json({ error: err.message.replace('CAPACITY_FULL: ', ''), canWaitlist: true }, { status: 409 });
    }
    if (
      err.message.startsWith('ALREADY_BOOKED') ||
      err.message.startsWith('PACKAGE_INVALID') ||
      err.message.startsWith('PACKAGE_EXPIRED') ||
      err.message.startsWith('SESSIONS_EXHAUSTED')
    ) {
      return NextResponse.json({ error: err.message.split(': ').slice(1).join(': ') }, { status: 400 });
    }
    if (err.message.startsWith('NOT_FOUND')) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 });
    }

    return NextResponse.json({ error: 'Failed to complete booking' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const sessionAuth = await getServerSession(authOptions);
    if (!sessionAuth?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const { bookingId, targetSessionId } = body;

    if (!bookingId || !targetSessionId) {
      return NextResponse.json({ error: 'bookingId and targetSessionId are required' }, { status: 400 });
    }

    const result = await prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({ where: { id: bookingId } });
      if (!booking) throw new Error('NOT_FOUND: Booking not found');
      if (booking.sessionId === targetSessionId) {
        throw new Error('BAD_REQUEST: Client is already booked in this slot');
      }

      const targetSession = await tx.session.findUnique({
        where: { id: targetSessionId },
        include: { bookings: { where: { status: 'CONFIRMED' } } },
      });
      if (!targetSession) throw new Error('NOT_FOUND: Target session not found');
      if (targetSession.bookings.length >= targetSession.maxCapacity) {
        throw new Error('CAPACITY_FULL: Target slot is already full');
      }

      const oldSessionId = booking.sessionId;

      // Mark old attendance as RESCHEDULED
      await tx.attendance.updateMany({
        where: { sessionId: oldSessionId, clientId: booking.clientId },
        data: { status: 'RESCHEDULED' },
      });

      // Move booking to targetSessionId
      const updatedBooking = await tx.booking.update({
        where: { id: bookingId },
        data: { sessionId: targetSessionId, status: 'CONFIRMED', bookedAt: new Date() },
        include: { client: true, session: { include: { specialist: true } } },
      });

      // Create pending attendance on target session
      await tx.attendance.create({
        data: {
          bookingId: updatedBooking.id,
          sessionId: targetSessionId,
          clientId: booking.clientId,
          status: 'PENDING',
          markedByUserId: (sessionAuth.user as any).id || null,
        },
      });

      // Recalculate both sessions' capacities
      const [oldCount, newCount] = await Promise.all([
        tx.booking.count({ where: { sessionId: oldSessionId, status: 'CONFIRMED' } }),
        tx.booking.count({ where: { sessionId: targetSessionId, status: 'CONFIRMED' } }),
      ]);

      await Promise.all([
        tx.session.update({ where: { id: oldSessionId }, data: { currentCapacity: oldCount } }),
        tx.session.update({ where: { id: targetSessionId }, data: { currentCapacity: newCount } }),
      ]);

      return updatedBooking;
    });

    return NextResponse.json({ success: true, booking: result });
  } catch (err: any) {
    console.error('Error rescheduling booking:', err.message);
    if (err.message.startsWith('CAPACITY_FULL')) {
      return NextResponse.json({ error: err.message.replace('CAPACITY_FULL: ', '') }, { status: 409 });
    }
    if (err.message.startsWith('NOT_FOUND')) {
      return NextResponse.json({ error: err.message.replace('NOT_FOUND: ', '') }, { status: 404 });
    }
    if (err.message.startsWith('BAD_REQUEST')) {
      return NextResponse.json({ error: err.message.replace('BAD_REQUEST: ', '') }, { status: 400 });
    }
    return NextResponse.json({ error: 'Failed to reschedule booking' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const sessionAuth = await getServerSession(authOptions);
    if (!sessionAuth?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const bookingId = searchParams.get('bookingId');

    if (!bookingId) {
      return NextResponse.json({ error: 'Booking ID is required' }, { status: 400 });
    }

    const result = await prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({ where: { id: bookingId } });
      if (!booking) throw new Error('Booking not found');

      const wasConfirmed = booking.status === 'CONFIRMED';

      await tx.booking.update({
        where: { id: bookingId },
        data: { status: 'CANCELLED' },
      });

      await tx.attendance.updateMany({
        where: { bookingId },
        data: { status: 'CANCELLED' },
      });

      let promotedClient: string | null = null;
      if (wasConfirmed) {
        // Auto-promote earliest waitlisted client if one exists
        const nextWaitlisted = await tx.booking.findFirst({
          where: { sessionId: booking.sessionId, status: 'WAITLISTED' },
          orderBy: { bookedAt: 'asc' },
          include: { client: true },
        });
        if (nextWaitlisted) {
          await tx.booking.update({
            where: { id: nextWaitlisted.id },
            data: { status: 'CONFIRMED' },
          });
          await tx.attendance.create({
            data: {
              bookingId: nextWaitlisted.id,
              sessionId: booking.sessionId,
              clientId: nextWaitlisted.clientId,
              status: 'PENDING',
              markedByUserId: (sessionAuth.user as any).id || null,
            },
          });
          promotedClient = nextWaitlisted.client?.name || null;
        }
      }

      const activeCount = await tx.booking.count({
        where: { sessionId: booking.sessionId, status: 'CONFIRMED' },
      });

      await tx.session.update({
        where: { id: booking.sessionId },
        data: { currentCapacity: activeCount },
      });

      return { promotedClient };
    });

    return NextResponse.json({
      success: true,
      message: result.promotedClient
        ? `Booking cancelled. ${result.promotedClient} promoted from waitlist!`
        : 'Booking cancelled',
      promotedClient: result.promotedClient,
    });
  } catch (err: any) {
    console.error('Error cancelling booking:', err);
    return NextResponse.json({ error: 'Failed to cancel booking' }, { status: 500 });
  }
}
