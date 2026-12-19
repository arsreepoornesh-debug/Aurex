import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { PACKAGE_CATEGORIES, getServiceDisplayName, PackageCategoryKey } from '@/lib/packages';

export const dynamic = 'force-dynamic';

const ATTENDED_STATUSES = new Set(['PRESENT', 'LATE_ARRIVAL']);

function isAttendedStatus(status?: string | null): boolean {
  return Boolean(status && ATTENDED_STATUSES.has(status.toUpperCase()));
}

function getDateBounds(fromParam: string | null, toParam: string | null, period: string | null) {
  const now = new Date();
  let start: Date;
  let end: Date;

  if (period === 'weekly') {
    const day = now.getDay();
    const diff = now.getDate() - day + (day === 0 ? -6 : 1);
    start = new Date(now.getFullYear(), now.getMonth(), diff, 0, 0, 0, 0);
    end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6, 23, 59, 59, 999);
  } else if (period === 'monthly') {
    start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
  } else if (fromParam) {
    const f = new Date(fromParam);
    const t = toParam ? new Date(toParam) : new Date(fromParam);
    start = new Date(f.getFullYear(), f.getMonth(), f.getDate(), 0, 0, 0, 0);
    end = new Date(t.getFullYear(), t.getMonth(), t.getDate(), 23, 59, 59, 999);
  } else {
    start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  }

  return { start, end };
}

export async function GET(req: NextRequest) {
  try {
    const sessionAuth = await getServerSession(authOptions);
    if (!sessionAuth?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const fromParam = searchParams.get('from');
    const toParam = searchParams.get('to');
    const period = searchParams.get('period') || 'daily'; // daily | weekly | monthly | custom
    const specialistId = searchParams.get('specialistId') || 'ALL';
    const serviceType = searchParams.get('serviceType') || 'ALL';
    const clientId = searchParams.get('clientId') || 'ALL';

    const { start, end } = getDateBounds(fromParam, toParam, period === 'custom' ? null : period);

    const sessionWhere: any = {
      date: {
        gte: start,
        lte: end,
      },
    };
    if (specialistId && specialistId !== 'ALL') {
      sessionWhere.specialistId = specialistId;
    }
    if (serviceType && serviceType !== 'ALL') {
      sessionWhere.serviceType = serviceType;
    }

    const [sessions, specialists, lowSessionPackages] = await Promise.all([
      prisma.session.findMany({
        where: sessionWhere,
        include: {
          specialist: true,
          bookings: {
            where: {
              status: 'CONFIRMED',
              ...(clientId && clientId !== 'ALL' ? { clientId } : {}),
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
          },
          attendances: {
            where: clientId && clientId !== 'ALL' ? { clientId } : {},
            include: {
              client: {
                include: {
                  packages: {
                    orderBy: { createdAt: 'desc' },
                    take: 1,
                  },
                },
              },
              booking: {
                include: {
                  clientPackage: true,
                },
              },
            },
            orderBy: { markedAt: 'desc' },
          },
        },
        orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
      }),
      prisma.specialist.findMany({
        where: { active: true },
        orderBy: { name: 'asc' },
      }),
      prisma.clientPackage.findMany({
        where: {
          status: 'ACTIVE',
          totalSessions: { gt: 0 },
          sessionsRemaining: { lte: 2 },
          client: { isDeleted: false },
        },
        include: {
          client: {
            select: { id: true, clientId: true, name: true, phone: true },
          },
        },
        orderBy: { sessionsRemaining: 'asc' },
      }),
    ]);

    // Flatten attendance records
    const records: any[] = [];
    let totalPresent = 0;
    let totalLateArrival = 0;
    let totalAbsent = 0;
    let totalCancelled = 0;
    let totalRescheduled = 0;
    let totalNoShow = 0;
    let totalPending = 0;

    // Morning vs Evening counters
    const morning = { sessions: 0, occupied: 0, capacity: 0 };
    const evening = { sessions: 0, occupied: 0, capacity: 0 };

    // Time-slot-wise map
    const slotMap: Record<string, { slot: string; sessions: number; occupied: number; capacity: number; period: string }> = {};

    // Category-wise map
    const categoryKeys: PackageCategoryKey[] = [
      'ANNUAL_MEMBERSHIP',
      'SEMI_PRIVATE',
      'PREMIUM',
      'SENIOR_CITIZENS',
      'WOMENS_GROUP',
    ];
    const catMap: Record<string, { sessions: number; occupied: number; capacity: number }> = {};
    categoryKeys.forEach((k) => {
      catMap[k] = { sessions: 0, occupied: 0, capacity: 0 };
    });

    // Trainer-wise map
    const trainerMap: Record<
      string,
      {
        specialistId: string;
        name: string;
        colorCode: string;
        sessionsCount: number;
        presentCount: number;
        lateCount: number;
        absentCount: number;
        cancelledCount: number;
        rescheduledCount: number;
        noShowCount: number;
        totalClients: number;
      }
    > = {};

    specialists.forEach((sp) => {
      trainerMap[sp.id] = {
        specialistId: sp.id,
        name: sp.name,
        colorCode: sp.colorCode,
        sessionsCount: 0,
        presentCount: 0,
        lateCount: 0,
        absentCount: 0,
        cancelledCount: 0,
        rescheduledCount: 0,
        noShowCount: 0,
        totalClients: 0,
      };
    });

    // Weekly overview (7 days from start if weekly, or last 7 days ending at `end`)
    const weekStart = new Date(end.getFullYear(), end.getMonth(), end.getDate() - 6, 0, 0, 0, 0);
    const weekSessions = await prisma.session.findMany({
      where: {
        date: { gte: weekStart, lte: end },
        ...(specialistId && specialistId !== 'ALL' ? { specialistId } : {}),
        ...(serviceType && serviceType !== 'ALL' ? { serviceType } : {}),
      },
      include: {
        bookings: { where: { status: 'CONFIRMED' } },
        attendances: true,
      },
    });

    const weeklyMatrix: Record<string, { dateLabel: string; counts: number[]; total: number; capacity: number }> = {};
    for (let i = 0; i < 7; i++) {
      const d = new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + i);
      const key = d.toISOString().split('T')[0];
      const dateLabel = d.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        weekday: 'short',
      });
      weeklyMatrix[key] = { dateLabel, counts: new Array(24).fill(0), total: 0, capacity: 0 };
    }

    weekSessions.forEach((ws) => {
      const key = new Date(ws.date).toISOString().split('T')[0];
      const hour = parseInt((ws.startTime || '08:00').split(':')[0], 10);
      if (weeklyMatrix[key] && hour >= 0 && hour < 24) {
        const presentInSlot = ws.attendances.filter((a) => isAttendedStatus(a.status)).length;
        const count = presentInSlot > 0 ? presentInSlot : ws.bookings.length;
        weeklyMatrix[key].counts[hour] += count;
        weeklyMatrix[key].total += count;
        weeklyMatrix[key].capacity += ws.maxCapacity || 4;
      }
    });

    sessions.forEach((s) => {
      const hour = parseInt((s.startTime || '08:00').split(':')[0], 10);
      const occupied = s.bookings.length;
      const cap = s.maxCapacity || 4;
      const slotPeriod = hour < 12 ? 'Morning' : hour < 17 ? 'Afternoon' : 'Evening';

      if (hour < 12) {
        morning.sessions += 1;
        morning.occupied += occupied;
        morning.capacity += cap;
      } else {
        evening.sessions += 1;
        evening.occupied += occupied;
        evening.capacity += cap;
      }

      const slotKey = `${s.startTime} – ${s.endTime}`;
      if (!slotMap[slotKey]) {
        slotMap[slotKey] = { slot: slotKey, sessions: 0, occupied: 0, capacity: 0, period: slotPeriod };
      }
      slotMap[slotKey].sessions += 1;
      slotMap[slotKey].occupied += occupied;
      slotMap[slotKey].capacity += cap;

      if (!catMap[s.serviceType]) {
        catMap[s.serviceType] = { sessions: 0, occupied: 0, capacity: 0 };
      }
      catMap[s.serviceType].sessions += 1;
      catMap[s.serviceType].occupied += occupied;
      catMap[s.serviceType].capacity += cap;

      const tEntry = trainerMap[s.specialistId];
      if (tEntry) {
        tEntry.sessionsCount += 1;
        tEntry.totalClients += occupied;
      }

      s.bookings.forEach((b) => {
        const att = s.attendances.find((a) => a.clientId === b.clientId);
        const st = att?.status || 'PENDING';
        const pkg = b.clientPackage || b.client?.packages?.[0] || null;

        if (st === 'PRESENT') {
          totalPresent++;
          if (tEntry) tEntry.presentCount++;
        } else if (st === 'LATE_ARRIVAL') {
          totalLateArrival++;
          if (tEntry) tEntry.lateCount++;
        } else if (st === 'ABSENT') {
          totalAbsent++;
          if (tEntry) tEntry.absentCount++;
        } else if (st === 'CANCELLED') {
          totalCancelled++;
          if (tEntry) tEntry.cancelledCount++;
        } else if (st === 'RESCHEDULED') {
          totalRescheduled++;
          if (tEntry) tEntry.rescheduledCount++;
        } else if (st === 'NO_SHOW') {
          totalNoShow++;
          if (tEntry) tEntry.noShowCount++;
        } else {
          totalPending++;
        }

        records.push({
          id: att?.id || `pending-${b.id}`,
          bookingId: b.id,
          sessionId: s.id,
          sessionDate: s.date,
          startTime: s.startTime,
          endTime: s.endTime,
          sessionTitle: s.title,
          serviceType: s.serviceType,
          categoryLabel: getServiceDisplayName(s.serviceType),
          specialistId: s.specialistId,
          trainerName: s.specialist?.name || 'Unassigned',
          clientId: b.clientId,
          clientCode: b.client?.clientId || '',
          clientName: b.client?.name || 'Client',
          clientPhone: b.client?.phone || '',
          status: st,
          sessionDeducted: att?.sessionDeducted ?? false,
          markedAt: att?.markedAt || null,
          notes: att?.notes || '',
          packageName: pkg?.name || '—',
          sessionsUsed: pkg?.sessionsUsed ?? 0,
          sessionsRemaining: pkg?.sessionsRemaining ?? 0,
          totalSessions: pkg?.totalSessions ?? 0,
        });
      });
    });

    const totalAttended = totalPresent + totalLateArrival;
    const totalCountedForRate = totalAttended + totalAbsent + totalNoShow;
    const attendancePercentage =
      totalCountedForRate > 0 ? Math.round((totalAttended / totalCountedForRate) * 100) : 0;

    const totalSessionsCompleted = sessions.filter((s) => s.status === 'COMPLETED').length;

    const trainerReports = Object.values(trainerMap).map((t) => {
      const attended = t.presentCount + t.lateCount;
      const denom = attended + t.absentCount + t.noShowCount;
      return {
        ...t,
        attendancePercentage: denom > 0 ? Math.round((attended / denom) * 100) : 0,
      };
    });

    const categoryUtilization = categoryKeys.map((key) => {
      const stats = catMap[key] || { sessions: 0, occupied: 0, capacity: 0 };
      const available = Math.max(0, stats.capacity - stats.occupied);
      return {
        category: key,
        label: PACKAGE_CATEGORIES[key].shortLabel,
        sessions: stats.sessions,
        occupied: stats.occupied,
        capacity: stats.capacity,
        available,
        utilizationRate: stats.capacity > 0 ? Math.round((stats.occupied / stats.capacity) * 100) : 0,
      };
    });

    const slotUtilization = Object.values(slotMap).map((item) => ({
      ...item,
      available: Math.max(0, item.capacity - item.occupied),
      utilizationRate: item.capacity > 0 ? Math.round((item.occupied / item.capacity) * 100) : 0,
    }));

    return NextResponse.json({
      period,
      dateRange: { start: start.toISOString(), end: end.toISOString() },
      summary: {
        totalRecords: records.length,
        totalPresent,
        totalLateArrival,
        totalAttended,
        totalAbsent,
        totalCancelled,
        totalRescheduled,
        totalNoShow,
        totalPending,
        attendancePercentage,
        totalSessionsCompleted,
      },
      morningVsEvening: {
        morning: {
          ...morning,
          available: Math.max(0, morning.capacity - morning.occupied),
          rate: morning.capacity > 0 ? Math.round((morning.occupied / morning.capacity) * 100) : 0,
        },
        evening: {
          ...evening,
          available: Math.max(0, evening.capacity - evening.occupied),
          rate: evening.capacity > 0 ? Math.round((evening.occupied / evening.capacity) * 100) : 0,
        },
      },
      slotUtilization,
      categoryUtilization,
      trainerReports,
      weeklyOverview: Object.values(weeklyMatrix),
      lowSessionAlerts: lowSessionPackages.map((p) => ({
        packageId: p.id,
        clientId: p.clientId,
        clientName: p.client?.name,
        clientCode: p.client?.clientId,
        clientPhone: p.client?.phone,
        packageName: p.name,
        sessionsRemaining: p.sessionsRemaining,
        totalSessions: p.totalSessions,
      })),
      records,
      sessions,
      specialists,
    });
  } catch (err: any) {
    console.error('Error fetching attendance analytics:', err);
    return NextResponse.json({ error: 'Failed to load attendance data' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const sessionAuth = await getServerSession(authOptions);
    if (!sessionAuth?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const { sessionId, clientId, status, notes, specialistId } = body;

    if (!sessionId || !clientId || !status) {
      return NextResponse.json(
        { error: 'Session ID, Client ID, and Attendance Status are required' },
        { status: 400 }
      );
    }

    const normalizedStatus = String(status).toUpperCase();
    const currentUserId = (sessionAuth.user as any).id || null;

    const result = await prisma.$transaction(async (tx) => {
      // Optional trainer reassignment for the session
      if (specialistId) {
        await tx.session.update({
          where: { id: sessionId },
          data: { specialistId },
        });
      }

      const [existingAttendance, booking] = await Promise.all([
        tx.attendance.findFirst({ where: { sessionId, clientId } }),
        tx.booking.findFirst({
          where: { sessionId, clientId },
          include: { clientPackage: true },
        }),
      ]);

      const wasDeducted = existingAttendance?.sessionDeducted ?? false;
      const shouldBeDeducted = isAttendedStatus(normalizedStatus);

      // Find linked package (from booking or latest active/completed package)
      let pkg = booking?.clientPackage || null;
      if (!pkg) {
        pkg = await tx.clientPackage.findFirst({
          where: {
            clientId,
            ...(wasDeducted
              ? {}
              : {
                  OR: [
                    { status: 'ACTIVE', sessionsRemaining: { gt: 0 } },
                    { status: 'ACTIVE', serviceType: 'ANNUAL_MEMBERSHIP' },
                  ],
                }),
          },
          orderBy: { createdAt: 'desc' },
        });
      }

      let nextDeductedState = wasDeducted;
      let updatedPackage: any = pkg;
      let deductionAction: 'DEDUCTED' | 'RESTORED' | 'NONE' = 'NONE';

      if (shouldBeDeducted && !wasDeducted && pkg) {
        const isAnnualUnlimited = pkg.serviceType === 'ANNUAL_MEMBERSHIP' && pkg.totalSessions === 0;
        if (isAnnualUnlimited) {
          updatedPackage = await tx.clientPackage.update({
            where: { id: pkg.id },
            data: { sessionsUsed: (pkg.sessionsUsed || 0) + 1 },
          });
          nextDeductedState = true;
          deductionAction = 'DEDUCTED';
        } else if (pkg.sessionsRemaining > 0) {
          const newRem = pkg.sessionsRemaining - 1;
          const newUsed = (pkg.sessionsUsed || 0) + 1;
          updatedPackage = await tx.clientPackage.update({
            where: { id: pkg.id },
            data: {
              sessionsRemaining: newRem,
              sessionsUsed: newUsed,
              status: newRem <= 0 ? 'COMPLETED' : pkg.status,
            },
          });
          nextDeductedState = true;
          deductionAction = 'DEDUCTED';
        }
      } else if (!shouldBeDeducted && wasDeducted && pkg) {
        // Restore 1 session accurately on correction / cancellation / reschedule
        const isAnnualUnlimited = pkg.serviceType === 'ANNUAL_MEMBERSHIP' && pkg.totalSessions === 0;
        if (isAnnualUnlimited) {
          updatedPackage = await tx.clientPackage.update({
            where: { id: pkg.id },
            data: { sessionsUsed: Math.max(0, (pkg.sessionsUsed || 0) - 1) },
          });
        } else {
          const newRem = Math.min(pkg.totalSessions, (pkg.sessionsRemaining || 0) + 1);
          const newUsed = Math.max(0, (pkg.sessionsUsed || 0) - 1);
          updatedPackage = await tx.clientPackage.update({
            where: { id: pkg.id },
            data: {
              sessionsRemaining: newRem,
              sessionsUsed: newUsed,
              status: pkg.status === 'COMPLETED' && newRem > 0 ? 'ACTIVE' : pkg.status,
            },
          });
        }
        nextDeductedState = false;
        deductionAction = 'RESTORED';
      }

      let updatedAttendance;
      if (existingAttendance) {
        updatedAttendance = await tx.attendance.update({
          where: { id: existingAttendance.id },
          data: {
            status: normalizedStatus,
            sessionDeducted: nextDeductedState,
            notes: notes !== undefined ? notes : existingAttendance.notes,
            markedAt: new Date(),
            markedByUserId: currentUserId,
          },
        });
      } else {
        updatedAttendance = await tx.attendance.create({
          data: {
            sessionId,
            clientId,
            bookingId: booking?.id || null,
            status: normalizedStatus,
            sessionDeducted: nextDeductedState,
            notes: notes || null,
            markedAt: new Date(),
            markedByUserId: currentUserId,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          userId: currentUserId,
          action: 'MARK_ATTENDANCE',
          entity: 'Attendance',
          entityId: updatedAttendance.id,
          details: JSON.stringify({
            sessionId,
            clientId,
            status: normalizedStatus,
            deductionAction,
            sessionsRemaining: updatedPackage?.sessionsRemaining ?? null,
          }),
        },
      });

      const lowSessionAlert =
        updatedPackage &&
        updatedPackage.totalSessions > 0 &&
        updatedPackage.sessionsRemaining <= 2
          ? {
              clientId,
              packageName: updatedPackage.name,
              sessionsRemaining: updatedPackage.sessionsRemaining,
              totalSessions: updatedPackage.totalSessions,
            }
          : null;

      return {
        attendance: updatedAttendance,
        package: updatedPackage,
        deductionAction,
        lowSessionAlert,
      };
    });

    return NextResponse.json(result);
  } catch (err: any) {
    console.error('Error updating attendance:', err);
    return NextResponse.json({ error: err.message || 'Failed to update attendance' }, { status: 500 });
  }
}
