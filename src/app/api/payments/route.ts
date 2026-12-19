import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { generateInvoiceId } from '@/lib/invoiceId';
import { canViewRevenue } from '@/lib/rbac';
import { PACKAGE_CATEGORIES, PackageCategoryKey } from '@/lib/packages';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const userRole = (session.user as any)?.role || 'RECEPTIONIST';
    const allowRevenue = canViewRevenue(userRole);

    const { searchParams } = new URL(req.url);
    const clientId = searchParams.get('clientId');

    const where: any = {};
    if (clientId) {
      where.clientId = clientId;
    }

    const [payments, clientPackages, allClients, renewalNotifications] = await Promise.all([
      prisma.payment.findMany({
        where,
        include: {
          client: {
            select: { id: true, clientId: true, name: true, phone: true, email: true, status: true, photo: true },
          },
          clientPackage: {
            select: {
              id: true,
              name: true,
              serviceType: true,
              totalSessions: true,
              sessionsUsed: true,
              sessionsRemaining: true,
              packageAmount: true,
              amountPaid: true,
              balanceRemaining: true,
              startDate: true,
              expiryDate: true,
              status: true,
            },
          },
        },
        orderBy: { paymentDate: 'desc' },
      }),
      prisma.clientPackage.findMany({
        where: {
          client: { isDeleted: false },
          ...(clientId ? { clientId } : {}),
        },
        include: {
          client: {
            select: { id: true, clientId: true, name: true, phone: true, email: true, status: true, photo: true },
          },
          package: true,
          payments: {
            orderBy: { paymentDate: 'desc' },
          },
        },
        orderBy: { startDate: 'desc' },
      }),
      prisma.client.findMany({
        where: { isDeleted: false },
        select: {
          id: true,
          clientId: true,
          name: true,
          phone: true,
          email: true,
          status: true,
          packages: {
            orderBy: { startDate: 'desc' },
            select: {
              id: true,
              name: true,
              serviceType: true,
              totalSessions: true,
              sessionsUsed: true,
              sessionsRemaining: true,
              packageAmount: true,
              amountPaid: true,
              balanceRemaining: true,
              startDate: true,
              expiryDate: true,
              status: true,
            },
          },
        },
        orderBy: { name: 'asc' },
      }),
      prisma.notification.findMany({
        where: { type: { in: ['RENEWAL_REMINDER', 'EXPIRY_ALERT'] } },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    ]);

    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);

    const totalRevenueCollected = payments.reduce((acc, p) => acc + (p.isRefund ? -p.amount : p.amount), 0);
    const monthlyRevenue = payments
      .filter((p) => {
        const d = new Date(p.paymentDate);
        return d >= monthStart && d <= monthEnd;
      })
      .reduce((acc, p) => acc + (p.isRefund ? -p.amount : p.amount), 0);

    const outstandingAmount = clientPackages.reduce((acc, cp) => acc + Math.max(0, cp.balanceRemaining || 0), 0);
    const pendingPackages = clientPackages.filter((cp) => (cp.balanceRemaining || 0) > 0);
    const partialPackages = pendingPackages.filter((cp) => (cp.amountPaid || 0) > 0);
    const unpaidPendingPackages = pendingPackages.filter((cp) => (cp.amountPaid || 0) <= 0);
    const paidPackages = clientPackages.filter((cp) => (cp.balanceRemaining || 0) <= 0);

    const renewalDuePackages = clientPackages.filter((cp) => {
      const exp = new Date(cp.expiryDate);
      const diffDays = Math.ceil((exp.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
      const lowSessions = cp.totalSessions > 0 && cp.sessionsRemaining <= 2;
      return diffDays <= 15 || lowSessions || cp.status === 'EXPIRED';
    });

    const categoryKeys: PackageCategoryKey[] = [
      'ANNUAL_MEMBERSHIP',
      'SEMI_PRIVATE',
      'PREMIUM',
      'SENIOR_CITIZENS',
      'WOMENS_GROUP',
    ];

    const packageWiseRevenue = categoryKeys.map((key) => {
      const meta = PACKAGE_CATEGORIES[key];
      const catPkgs = clientPackages.filter((cp) => cp.serviceType === key);
      const collected = payments
        .filter((p) => p.clientPackage?.serviceType === key)
        .reduce((acc, p) => acc + (p.isRefund ? -p.amount : p.amount), 0);
      const due = catPkgs.reduce((acc, cp) => acc + Math.max(0, cp.balanceRemaining || 0), 0);

      return {
        category: key,
        label: meta.label,
        shortLabel: meta.shortLabel,
        priceDisplay: meta.priceDisplay,
        clientCount: catPkgs.length,
        collected: allowRevenue ? collected : null,
        outstanding: due,
      };
    });

    return NextResponse.json({
      allowRevenue,
      payments,
      clientPackages,
      clients: allClients,
      renewalNotifications,
      summary: {
        totalRevenueCollected: allowRevenue ? totalRevenueCollected : null,
        monthlyRevenue: allowRevenue ? monthlyRevenue : null,
        outstandingAmount,
        pendingPaymentsCount: pendingPackages.length,
        partiallyPaidCount: partialPackages.length,
        pendingOnlyCount: unpaidPendingPackages.length,
        paidCount: paidPackages.length,
        renewalDueCount: renewalDuePackages.length,
        packageWiseRevenue,
      },
    });
  } catch (err: any) {
    console.error('Error fetching payments:', err);
    return NextResponse.json({ error: 'Failed to fetch payments' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const { clientId, clientPackageId, amount, paymentMethod, notes, isRefund, refundReason, markAsPending } = body;

    if (!clientId || amount === undefined || amount === null || amount === '') {
      return NextResponse.json(
        { error: 'Client ID and Amount are required' },
        { status: 400 }
      );
    }

    const paymentAmount = Number(amount);
    if (isNaN(paymentAmount) || paymentAmount < 0) {
      return NextResponse.json({ error: 'Amount must be a valid non-negative number' }, { status: 400 });
    }

    // Ensure payment is linked to a client package
    let targetPackageId = clientPackageId;
    if (!targetPackageId) {
      const fallbackPkg = await prisma.clientPackage.findFirst({
        where: { clientId },
        orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      });
      targetPackageId = fallbackPkg?.id || null;
    }

    if (!targetPackageId) {
      return NextResponse.json(
        { error: 'Client has no enrolled package. Please assign a package first so this payment is linked.' },
        { status: 400 }
      );
    }

    const invoiceNumber = await generateInvoiceId();
    const currentUserId = (session.user as any).id;

    const result = await prisma.$transaction(async (tx) => {
      const pkg = await tx.clientPackage.findUnique({
        where: { id: targetPackageId },
      });

      if (!pkg) {
        throw new Error('Linked client package not found');
      }

      const totalPackageAmount = pkg.packageAmount || pkg.pricePaid || paymentAmount;
      let newAmountPaid = pkg.amountPaid || 0;
      let newBalance = pkg.balanceRemaining ?? Math.max(0, totalPackageAmount - newAmountPaid);

      if (isRefund) {
        newAmountPaid = Math.max(0, newAmountPaid - paymentAmount);
        newBalance = Math.max(0, totalPackageAmount - newAmountPaid);
      } else {
        newAmountPaid = newAmountPaid + paymentAmount;
        newBalance = Math.max(0, totalPackageAmount - newAmountPaid);
      }

      await tx.clientPackage.update({
        where: { id: pkg.id },
        data: {
          packageAmount: totalPackageAmount,
          amountPaid: newAmountPaid,
          pricePaid: newAmountPaid,
          balanceRemaining: newBalance,
        },
      });

      let paymentStatus: 'PAID' | 'PARTIAL' | 'PENDING' | 'REFUNDED' = 'PAID';
      if (isRefund) {
        paymentStatus = 'REFUNDED';
      } else if (newBalance <= 0) {
        paymentStatus = 'PAID';
      } else if (markAsPending || newAmountPaid <= 0) {
        paymentStatus = 'PENDING';
      } else {
        paymentStatus = 'PARTIAL';
      }

      const payment = await tx.payment.create({
        data: {
          clientId,
          clientPackageId: pkg.id,
          packageAmount: totalPackageAmount,
          amountPaid: paymentAmount,
          amount: paymentAmount,
          balanceRemaining: newBalance,
          paymentDate: new Date(),
          paymentMethod: paymentMethod || 'UPI',
          invoiceNumber,
          status: paymentStatus,
          notes: notes || `Installment payment (GST Inclusive) for ${pkg.name}`,
          isRefund: Boolean(isRefund),
          refundReason: refundReason || null,
          createdByUserId: currentUserId || null,
        },
        include: {
          client: true,
          clientPackage: true,
        },
      });

      await tx.auditLog.create({
        data: {
          userId: currentUserId || null,
          action: isRefund ? 'REFUND_PAYMENT' : 'RECORD_PAYMENT',
          entity: 'Payment',
          entityId: payment.id,
          details: JSON.stringify({
            invoiceNumber,
            amount: paymentAmount,
            balanceRemaining: newBalance,
            status: paymentStatus,
            method: paymentMethod,
            package: pkg.name,
            client: payment.client.name,
          }),
        },
      });

      return payment;
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err: any) {
    console.error('Error creating payment record:', err);
    return NextResponse.json({ error: err.message || 'Failed to record payment' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const { clientId, clientPackageId, channel, message, type } = body;

    if (!clientId) {
      return NextResponse.json({ error: 'Client ID is required' }, { status: 400 });
    }

    const currentUserId = (session.user as any).id || null;

    const notif = await prisma.notification.create({
      data: {
        clientId,
        type: type || 'RENEWAL_REMINDER',
        message: message || 'Package expiry / renewal reminder sent from AUREX Billing Desk.',
        channel: channel || 'WHATSAPP',
        status: 'SENT',
        sentAt: new Date(),
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: currentUserId,
        action: 'SEND_RENEWAL_REMINDER',
        entity: 'ClientPackage',
        entityId: clientPackageId || clientId,
        details: JSON.stringify({ clientId, clientPackageId, channel: channel || 'WHATSAPP', message }),
      },
    });

    return NextResponse.json({ success: true, notification: notif });
  } catch (err: any) {
    console.error('Error sending renewal reminder:', err);
    return NextResponse.json({ error: 'Failed to send reminder' }, { status: 500 });
  }
}
