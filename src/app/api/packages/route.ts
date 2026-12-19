import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { canManageMasterPackages } from '@/lib/rbac';

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const [packages, clientPackages] = await Promise.all([
      prisma.package.findMany({
        orderBy: { createdAt: 'asc' },
        include: {
          _count: {
            select: { clientPackages: true },
          },
        },
      }),
      prisma.clientPackage.findMany({
        orderBy: { startDate: 'desc' },
        include: {
          client: {
            select: {
              id: true,
              clientId: true,
              name: true,
              phone: true,
              email: true,
              status: true,
            },
          },
          package: true,
        },
      }),
    ]);

    return NextResponse.json({
      packages,
      clientPackages,
    });
  } catch (err: any) {
    console.error('Error fetching master packages:', err);
    return NextResponse.json({ error: 'Failed to fetch packages' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const userRole = (session?.user as any)?.role;

    if (!canManageMasterPackages(userRole)) {
      return NextResponse.json(
        { error: 'Forbidden: Receptionist cannot create or edit master package pricing' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { name, serviceType, sessionCount, price, validityDays, active } = body;

    if (!name || sessionCount === undefined || sessionCount === null || sessionCount === '') {
      return NextResponse.json(
        { error: 'Package name and session count are required' },
        { status: 400 }
      );
    }

    const parsedSessions = Number(sessionCount);
    const resolvedValidity = Number(validityDays) || (serviceType === 'ANNUAL_MEMBERSHIP' ? 365 : 60);

    const newPackage = await prisma.package.create({
      data: {
        name,
        serviceType: serviceType || 'SEMI_PRIVATE',
        sessionCount: isNaN(parsedSessions) ? 12 : parsedSessions,
        price: Number(price) || 0,
        validityDays: resolvedValidity,
        active: active !== undefined ? active : true,
      },
    });

    return NextResponse.json(newPackage, { status: 201 });
  } catch (err: any) {
    console.error('Error creating package:', err);
    return NextResponse.json({ error: 'Failed to create package' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const userRole = (session?.user as any)?.role;

    if (!canManageMasterPackages(userRole)) {
      return NextResponse.json(
        { error: 'Forbidden: Receptionist cannot edit master package pricing' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { id, name, serviceType, sessionCount, price, validityDays, active } = body;

    if (!id) {
      return NextResponse.json({ error: 'Package ID is required' }, { status: 400 });
    }

    const updated = await prisma.package.update({
      where: { id },
      data: {
        ...(name !== undefined && { name }),
        ...(serviceType !== undefined && { serviceType }),
        ...(sessionCount !== undefined && { sessionCount: Number(sessionCount) }),
        ...(price !== undefined && { price: Number(price) }),
        ...(validityDays !== undefined && { validityDays: Number(validityDays) }),
        ...(active !== undefined && { active: Boolean(active) }),
      },
    });

    return NextResponse.json(updated);
  } catch (err: any) {
    console.error('Error updating package:', err);
    return NextResponse.json({ error: 'Failed to update package' }, { status: 500 });
  }
}
