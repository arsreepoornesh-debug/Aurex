import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { generateInvoiceId } from '@/lib/invoiceId';
import { getDefaultPackagePrice } from '@/lib/packages';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const {
      clientId,
      packageId,
      name,
      serviceType,
      totalSessions,
      packageAmount,
      pricePaid,
      amountPaid,
      balanceRemaining,
      startDate,
      validityDays,
      expiryDate,
      paymentMethod,
    } = body;

    if (!clientId) {
      return NextResponse.json({ error: 'Client ID is required' }, { status: 400 });
    }

    const masterPkg = packageId
      ? await prisma.package.findUnique({ where: { id: packageId } })
      : null;

    const resolvedType = serviceType || masterPkg?.serviceType || 'SEMI_PRIVATE';
    const resolvedName = name || masterPkg?.name || 'Clinical Package';
    const resolvedValidity =
      Number(validityDays) ||
      masterPkg?.validityDays ||
      (resolvedType === 'ANNUAL_MEMBERSHIP' ? 365 : resolvedType === 'SENIOR_CITIZENS' || resolvedType === 'WOMENS_GROUP' ? 30 : 60);

    const start = startDate ? new Date(startDate) : new Date();
    let calculatedExpiry = expiryDate ? new Date(expiryDate) : null;
    if (!calculatedExpiry) {
      calculatedExpiry = new Date(start.getTime() + resolvedValidity * 24 * 60 * 60 * 1000);
    }

    const sessions =
      totalSessions !== undefined && totalSessions !== null && totalSessions !== ''
        ? Number(totalSessions)
        : masterPkg
        ? masterPkg.sessionCount
        : resolvedType === 'ANNUAL_MEMBERSHIP'
        ? 0
        : 12;

    const totalPkgAmount =
      packageAmount !== undefined && packageAmount !== null && packageAmount !== ''
        ? Number(packageAmount)
        : masterPkg?.price ?? getDefaultPackagePrice(resolvedType);

    const paid =
      amountPaid !== undefined && amountPaid !== null && amountPaid !== ''
        ? Number(amountPaid)
        : pricePaid !== undefined && pricePaid !== null && pricePaid !== ''
        ? Number(pricePaid)
        : totalPkgAmount;

    const balance =
      balanceRemaining !== undefined && balanceRemaining !== null && balanceRemaining !== ''
        ? Math.max(0, Number(balanceRemaining))
        : Math.max(0, totalPkgAmount - paid);

    const invoiceNum = paid > 0 ? await generateInvoiceId() : null;
    const currentUserId = (session.user as any).id || null;

    const result = await prisma.$transaction(async (tx) => {
      // 1. Create client package
      const clientPkg = await tx.clientPackage.create({
        data: {
          clientId,
          packageId: packageId || null,
          name: resolvedName,
          serviceType: resolvedType,
          totalSessions: sessions,
          sessionsUsed: 0,
          sessionsRemaining: sessions,
          packageAmount: totalPkgAmount,
          amountPaid: paid,
          pricePaid: paid,
          balanceRemaining: balance,
          startDate: start,
          expiryDate: calculatedExpiry!,
          status: 'ACTIVE',
        },
        include: {
          client: true,
          package: true,
        },
      });

      // 2. If client has an initial payment recorded, create payment record
      if (paid > 0 && invoiceNum) {
        await tx.payment.create({
          data: {
            clientId,
            clientPackageId: clientPkg.id,
            packageAmount: totalPkgAmount,
            amountPaid: paid,
            amount: paid,
            balanceRemaining: balance,
            paymentDate: new Date(),
            paymentMethod: paymentMethod || 'UPI',
            invoiceNumber: invoiceNum,
            status: balance <= 0 ? 'PAID' : 'PARTIAL',
            notes: `Enrollment payment (GST Inclusive) for ${resolvedName}`,
            isRefund: false,
            createdByUserId: currentUserId,
          },
        });
      }

      // 3. Set client status to ACTIVE and sync category
      await tx.client.update({
        where: { id: clientId },
        data: {
          status: 'ACTIVE',
          category: resolvedType,
        },
      });

      return clientPkg;
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err: any) {
    console.error('Error assigning client package:', err);
    return NextResponse.json({ error: err.message || 'Failed to assign package' }, { status: 500 });
  }
}
